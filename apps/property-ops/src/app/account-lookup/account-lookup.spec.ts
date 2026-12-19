import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatInputHarness } from '@angular/material/input/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsCustomerAccount, OpsLease, OpsStay } from '../ops-api.service';
import { AccountLookup } from './account-lookup';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

const stay = (id: string, overrides: Partial<OpsStay> = {}): OpsStay => ({
  id,
  property: { id: 'pp-1', name: 'Emerald Dune Villa' },
  checkIn: '2026-07-01',
  checkOut: '2026-07-04',
  nights: 3,
  guestCount: 2,
  totalCents: 112500,
  status: 'UPCOMING',
  ...overrides,
});

const lease = (id: string, overrides: Partial<OpsLease> = {}): OpsLease => ({
  id,
  property: { id: 'hw-2', name: '118 Maple Hollow Ct' },
  startDate: '2026-01-01',
  endDate: '2026-12-31',
  rentCents: 215000,
  depositCents: 430000,
  status: 'ACTIVE',
  ...overrides,
});

const ramond: OpsCustomerAccount = {
  sub: 'c1',
  username: 'ramond.stokes',
  name: 'Ramond Stokes',
  email: 'ramond@mail.test',
  roles: ['RESIDENT'],
  stays: [],
  leases: [lease('l1')],
};
const greta: OpsCustomerAccount = {
  sub: 'c2',
  username: 'greta.v',
  name: 'Greta Valle',
  email: null,
  roles: ['GUEST'],
  stays: [stay('s1'), stay('s2', { checkIn: '2026-08-01', checkOut: '2026-08-02', nights: 1, guestCount: 1, totalCents: 47500 })],
  leases: [],
};
const owner: OpsCustomerAccount = {
  sub: 'c3',
  username: 'demo.owner',
  name: 'Demo Owner',
  email: 'owner@mail.test',
  roles: ['OWNER', 'GUEST'],
  stays: [],
  leases: [],
};
const ALL = [ramond, greta, owner];
const ALL_DELETE = ['reservation:delete', 'lease:delete', 'user:delete'];

type Reply<T> = T | Observable<T>;
const asObs = <T,>(r: Reply<T>) => (r instanceof Observable ? r : of(r));

describe('AccountLookup', () => {
  let fixture: ComponentFixture<AccountLookup>;
  let el: HTMLElement;
  let activeOrg: WritableSignal<string | null>;
  let api: {
    getOrgAccounts: ReturnType<typeof vi.fn>;
    deleteStay: ReturnType<typeof vi.fn>;
    deleteLease: ReturnType<typeof vi.fn>;
    deleteCustomerAccount: ReturnType<typeof vi.fn>;
  };
  let auth: { hasEntitlement: ReturnType<typeof vi.fn> };

  async function render(
    opts: { org?: string | null; accounts?: Reply<OpsCustomerAccount[]>; entitlements?: string[] } = {},
  ) {
    activeOrg = signal(opts.org === undefined ? 'havenwood' : opts.org);
    const accounts = opts.accounts ?? ALL;
    const entitlements = new Set(opts.entitlements ?? ALL_DELETE);
    api = {
      getOrgAccounts: vi.fn(() => asObs(accounts)),
      deleteStay: vi.fn(() => of(true)),
      deleteLease: vi.fn(() => of(true)),
      deleteCustomerAccount: vi.fn(() => of(true)),
    };
    auth = { hasEntitlement: vi.fn((e: string) => entitlements.has(e)) };

    TestBed.configureTestingModule({
      imports: [AccountLookup],
      providers: [
        { provide: OrgThemeService, useValue: { activeOrg, setOrg: vi.fn() } },
        { provide: OpsApiService, useValue: api },
        { provide: AuthService, useValue: auth },
      ],
    });
    fixture = TestBed.createComponent(AccountLookup);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  }

  const stable = () => fixture.whenStable();
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const listCard = () => el.querySelectorAll('mat-card')[0];
  const detail = () => el.querySelectorAll('mat-card')[1] ?? null;
  const accountRows = () => Array.from(listCard().querySelectorAll<HTMLElement>('tr[mat-row]'));
  /** [name, username · email, roles, records] per account row. */
  const accounts = () =>
    accountRows().map((tr) => {
      const [account, ...rest] = Array.from(tr.querySelectorAll('td'));
      return [...Array.from(account.querySelectorAll('div')).map(text), ...rest.map(text)];
    });
  const accountNames = () => accountRows().map((tr) => text(tr.querySelector('td div')));
  const section = (heading: string) =>
    Array.from(detail()?.querySelectorAll('h3') ?? []).find((h) => text(h) === heading)?.parentElement ?? null;
  const rows = (heading: string) =>
    Array.from(section(heading)?.querySelectorAll('tr[mat-row]') ?? []).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map(text),
    );
  const headers = (heading: string) => Array.from(section(heading)?.querySelectorAll('th') ?? []).map(text);
  const buttons = (root: Element | null) => Array.from(root?.querySelectorAll('button') ?? []);
  const button = (root: Element | null, label: string) => buttons(root).find((b) => text(b) === label);
  const error = () => el.querySelector('section > p');
  const search = () => TestbedHarnessEnvironment.loader(fixture).getHarness(MatInputHarness);

  /** MatSelectHarness.getOptions() throws "Invalid selector" under jsdom, so pick options via the DOM. */
  async function chooseRole(label: string) {
    (el.querySelector('mat-select .mat-mdc-select-trigger') as HTMLElement).click();
    await stable();
    const options = Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container mat-option'));
    options.find((o) => text(o) === label)!.click();
    await stable();
  }

  async function select(name: string) {
    accountRows().find((tr) => text(tr).includes(name))!.click();
    await stable();
  }

  async function click(btn: HTMLButtonElement | undefined) {
    expect(btn).toBeDefined();
    btn!.click();
    await stable();
  }

  it('should render the heading and active org', async () => {
    await render({ org: 'palmetto-pearl' });
    expect(text(el.querySelector('h1'))).toBe('Customer Accounts');
    expect(text(el)).toContain('Active org: palmetto-pearl');
  });

  it('should default to havenwood when no org is active', async () => {
    await render({ org: null });
    expect(text(el)).toContain('Active org: havenwood');
    expect(api.getOrgAccounts).toHaveBeenCalledWith('havenwood');
  });

  describe('loading', () => {
    it('should load accounts for the active org', async () => {
      await render({ org: 'palmetto-pearl' });
      expect(api.getOrgAccounts).toHaveBeenCalledTimes(1);
      expect(api.getOrgAccounts).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should show a loading message until accounts arrive', async () => {
      const pending = new Subject<OpsCustomerAccount[]>();
      await render({ accounts: pending });
      expect(text(listCard())).toContain('Loading accounts...');
      expect(listCard().querySelector('table')).toBeNull();

      pending.next(ALL);
      await stable();
      expect(text(listCard())).not.toContain('Loading accounts...');
      expect(accountNames()).toEqual(['Ramond Stokes', 'Greta Valle', 'Demo Owner']);
    });

    it('should show the error message and no accounts when loading fails', async () => {
      await render({ accounts: throwError(() => new Error('Not authorized to view accounts for this organization.')) });
      expect(text(error())).toBe('Not authorized to view accounts for this organization.');
      expect(text(listCard())).toContain('No accounts match your search.');
    });

    it('should fall back to a generic message for non-Error failures', async () => {
      await render({ accounts: throwError(() => 'nope') });
      expect(text(error())).toBe('Could not load accounts.');
    });

    it('should reload, and clear selection and pending confirmation, when the org changes', async () => {
      await render();
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      api.getOrgAccounts.mockReturnValue(of([greta]));

      activeOrg.set('palmetto-pearl');
      await stable();

      expect(api.getOrgAccounts).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(detail()).toBeNull();
      expect(accountNames()).toEqual(['Greta Valle']);
    });

    it('should clear a previous load error when the org changes', async () => {
      await render({ accounts: throwError(() => new Error('boom')) });
      api.getOrgAccounts.mockReturnValue(of(ALL));
      activeOrg.set('palmetto-pearl');
      await stable();
      expect(error()).toBeNull();
      expect(accountNames()).toHaveLength(3);
    });

    // Likely race: each org change subscribes to a new request without cancelling the
    // previous one, so a slow response for the old org can land after the new org's and
    // overwrite it. Flip to `it` once the load is cancelled on org change (e.g. switchMap).
    it.fails('should ignore a late response for the previous org', async () => {
      const slowHavenwood = new Subject<OpsCustomerAccount[]>();
      await render({ accounts: slowHavenwood });
      api.getOrgAccounts.mockReturnValue(of([greta]));
      activeOrg.set('palmetto-pearl');
      await stable();

      slowHavenwood.next([ramond]);
      await stable();
      expect(accountNames()).toEqual(['Greta Valle']);
    });
  });

  describe('results', () => {
    it('should list each account with contact, roles and record counts', async () => {
      await render();
      expect(accounts()).toEqual([
        ['Ramond Stokes', 'ramond.stokes · ramond@mail.test', 'RESIDENT', '0 stays · 1 lease'],
        ['Greta Valle', 'greta.v', 'GUEST', '2 stays · 0 leases'],
        // Chips sit side by side with no whitespace between them, so the cell text runs together.
        ['Demo Owner', 'demo.owner · owner@mail.test', 'OWNERGUEST', '0 stays · 0 leases'],
      ]);
    });

    it('should render a chip per role', async () => {
      await render();
      expect(Array.from(accountRows()[2].querySelectorAll('mat-chip')).map(text)).toEqual(['OWNER', 'GUEST']);
    });

    it('should use singular labels for one stay and one lease', async () => {
      await render({ accounts: [{ ...ramond, stays: [stay('s1')] }] });
      expect(accounts()[0][3]).toBe('1 stay · 1 lease');
    });

    it('should render the column headers', async () => {
      await render();
      expect(Array.from(listCard().querySelectorAll('th')).map(text)).toEqual(['Account', 'Roles', 'Records']);
    });

    it('should search name, username and email, case-insensitively and trimmed', async () => {
      await render();
      await (await search()).setValue('  RAMOND ');
      await stable();
      expect(accountNames()).toEqual(['Ramond Stokes']);

      await (await search()).setValue('greta.v');
      await stable();
      expect(accountNames()).toEqual(['Greta Valle']);

      await (await search()).setValue('OWNER@MAIL');
      await stable();
      expect(accountNames()).toEqual(['Demo Owner']);
    });

    it('should not match the text "null" for accounts without email', async () => {
      await render();
      await (await search()).setValue('null');
      await stable();
      expect(accountNames()).toEqual([]);
    });

    it('should filter by role, including accounts with several roles', async () => {
      await render();
      await chooseRole('Guest');
      expect(accountNames()).toEqual(['Greta Valle', 'Demo Owner']);
      await chooseRole('Owner');
      expect(accountNames()).toEqual(['Demo Owner']);
      await chooseRole('All roles');
      expect(accountNames()).toEqual(['Ramond Stokes', 'Greta Valle', 'Demo Owner']);
    });

    it('should combine search and role filter', async () => {
      await render();
      await chooseRole('Guest');
      await (await search()).setValue('greta');
      await stable();
      expect(accountNames()).toEqual(['Greta Valle']);
    });

    it('should show a message when nothing matches', async () => {
      await render();
      await chooseRole('Resident');
      await (await search()).setValue('greta');
      await stable();
      expect(text(listCard())).toContain('No accounts match your search.');
      expect(listCard().querySelector('table')).toBeNull();
    });

    it('should show the empty message for an org with no customers', async () => {
      await render({ accounts: [] });
      expect(text(listCard())).toContain('No accounts match your search.');
    });
  });

  describe('selected account', () => {
    it('should show no detail card until an account is selected', async () => {
      await render();
      expect(detail()).toBeNull();
    });

    it('should show the account name, username and email', async () => {
      await render();
      await select('Ramond Stokes');
      expect(text(detail()?.querySelector('h2'))).toBe('Ramond Stokes');
      expect(text(detail()?.querySelector('h2 + p'))).toBe('ramond.stokes · ramond@mail.test');
    });

    it('should omit the email separator when there is no email', async () => {
      await render();
      await select('Greta Valle');
      expect(text(detail()?.querySelector('h2 + p'))).toBe('greta.v');
    });

    it("should list the account's stays", async () => {
      await render();
      await select('Greta Valle');
      expect(headers('Stays')).toEqual(['Property', 'Dates', 'Guests', 'Total', 'Status', '']);
      expect(rows('Stays')).toEqual([
        ['Emerald Dune Villa', '2026-07-01 → 2026-07-04 (3n)', '2', '$1,125.00', 'UPCOMING', 'Delete'],
        ['Emerald Dune Villa', '2026-08-01 → 2026-08-02 (1n)', '1', '$475.00', 'UPCOMING', 'Delete'],
      ]);
      expect(section('Leases')).toBeNull();
    });

    it("should list the account's leases", async () => {
      await render();
      await select('Ramond Stokes');
      expect(headers('Leases')).toEqual(['Property', 'Term', 'Rent', 'Status', '']);
      expect(rows('Leases')).toEqual([
        ['118 Maple Hollow Ct', '2026-01-01 → 2026-12-31', '$2,150.00 / mo', 'ACTIVE', 'Delete'],
      ]);
      expect(section('Stays')).toBeNull();
    });

    it('should explain when the account has no stays or leases in the org', async () => {
      await render();
      await select('Demo Owner');
      expect(text(detail())).toContain('No stays or leases for this account in havenwood.');
    });

    it('should shade the selected row', async () => {
      await render();
      await select('Greta Valle');
      expect(accountRows().map((tr) => tr.style.background !== '')).toEqual([false, true, false]);
    });

    it('should keep the selection when it is filtered out of the results', async () => {
      await render();
      await select('Greta Valle');
      await chooseRole('Resident');
      expect(accountNames()).toEqual(['Ramond Stokes']);
      expect(text(detail()?.querySelector('h2'))).toBe('Greta Valle');
    });

    it('should let keyboard users select an account', async () => {
      await render();
      const row = accountRows()[0];
      expect(row.tabIndex).toBe(0);
      row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await stable();
      expect(text(detail()?.querySelector('h2'))).toBe('Ramond Stokes');
    });

    it('should cancel a pending confirmation when another account is selected', async () => {
      await render();
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await select('Greta Valle');
      await select('Ramond Stokes');
      expect(button(detail(), 'Delete Account')).toBeDefined();
      expect(button(detail(), 'Confirm')).toBeUndefined();
    });
  });

  describe('permissions', () => {
    it('should check the delete entitlements once records are shown', async () => {
      await render();
      await select('Greta Valle');
      await select('Ramond Stokes');
      expect(auth.hasEntitlement).toHaveBeenCalledWith('reservation:delete');
      expect(auth.hasEntitlement).toHaveBeenCalledWith('lease:delete');
      expect(auth.hasEntitlement).toHaveBeenCalledWith('user:delete');
    });

    it('should hide every delete control for read-only staff', async () => {
      await render({ entitlements: [] });
      await select('Greta Valle');
      expect(headers('Stays')).toEqual(['Property', 'Dates', 'Guests', 'Total', 'Status']);
      expect(buttons(detail())).toEqual([]);

      await select('Ramond Stokes');
      expect(headers('Leases')).toEqual(['Property', 'Term', 'Rent', 'Status']);
      expect(buttons(detail())).toEqual([]);
    });

    it.each([
      ['reservation:delete', 'Greta Valle', 'Stays', ['Delete']],
      ['lease:delete', 'Ramond Stokes', 'Leases', ['Delete']],
    ])('should show row Delete only with %s', async (ent, name, heading, expected) => {
      await render({ entitlements: [ent] });
      await select(name);
      expect(buttons(section(heading)).map(text)).toEqual(Array(rows(heading).length).fill(expected[0]));
      expect(button(detail(), 'Delete Account')).toBeUndefined();
    });

    it('should show Delete Account only with user:delete', async () => {
      await render({ entitlements: ['user:delete'] });
      await select('Greta Valle');
      expect(buttons(detail()).map(text)).toEqual(['Delete Account']);
    });
  });

  describe('deleting a stay', () => {
    async function openGreta() {
      await render();
      await select('Greta Valle');
      return section('Stays')!;
    }

    it('should ask for confirmation before deleting', async () => {
      const stays = await openGreta();
      await click(buttons(stays)[0]);
      expect(api.deleteStay).not.toHaveBeenCalled();
      expect(buttons(section('Stays')).map(text)).toEqual(['Confirm', 'Cancel', 'Delete']);
    });

    it('should cancel the confirmation', async () => {
      const stays = await openGreta();
      await click(buttons(stays)[0]);
      await click(button(section('Stays'), 'Cancel'));
      expect(buttons(section('Stays')).map(text)).toEqual(['Delete', 'Delete']);
      expect(api.deleteStay).not.toHaveBeenCalled();
    });

    it('should delete the stay, drop it from the table and record count', async () => {
      const stays = await openGreta();
      await click(buttons(stays)[0]);
      await click(button(section('Stays'), 'Confirm'));

      expect(api.deleteStay).toHaveBeenCalledWith('s1');
      expect(rows('Stays').map((r) => r[1])).toEqual(['2026-08-01 → 2026-08-02 (1n)']);
      expect(accounts()[1][3]).toBe('1 stay · 0 leases');
      expect(buttons(section('Stays')).map(text)).toEqual(['Delete']);
    });

    it('should show the no-records message after deleting the last record', async () => {
      await render({ accounts: [{ ...greta, stays: [stay('s1')] }] });
      await select('Greta Valle');
      await click(button(section('Stays'), 'Delete'));
      await click(button(section('Stays'), 'Confirm'));
      expect(section('Stays')).toBeNull();
      expect(text(detail())).toContain('No stays or leases for this account in havenwood.');
    });

    it('should disable Confirm while the delete is in flight', async () => {
      const pending = new Subject<boolean>();
      const stays = await openGreta();
      api.deleteStay.mockReturnValue(pending);
      await click(buttons(stays)[0]);
      await click(button(section('Stays'), 'Confirm'));
      expect(button(section('Stays'), 'Confirm')?.disabled).toBe(true);

      pending.next(true);
      await stable();
      expect(rows('Stays')).toHaveLength(1);
    });

    it('should show the error and keep the stay when the delete fails', async () => {
      const stays = await openGreta();
      api.deleteStay.mockReturnValue(throwError(() => new Error('Stay not found.')));
      await click(buttons(stays)[0]);
      await click(button(section('Stays'), 'Confirm'));

      expect(text(error())).toBe('Stay not found.');
      expect(rows('Stays')).toHaveLength(2);
      expect(button(section('Stays'), 'Confirm')?.disabled).toBe(false);
    });

    it('should fall back to a generic message for non-Error failures', async () => {
      const stays = await openGreta();
      api.deleteStay.mockReturnValue(throwError(() => 'nope'));
      await click(buttons(stays)[0]);
      await click(button(section('Stays'), 'Confirm'));
      expect(text(error())).toBe('Could not delete stay.');
    });
  });

  describe('deleting a lease', () => {
    async function openRamond() {
      await render();
      await select('Ramond Stokes');
    }

    it('should confirm, delete the lease and update the record count', async () => {
      await openRamond();
      await click(button(section('Leases'), 'Delete'));
      expect(api.deleteLease).not.toHaveBeenCalled();
      await click(button(section('Leases'), 'Confirm'));

      expect(api.deleteLease).toHaveBeenCalledWith('l1');
      expect(section('Leases')).toBeNull();
      expect(accounts()[0][3]).toBe('0 stays · 0 leases');
    });

    it('should cancel the confirmation', async () => {
      await openRamond();
      await click(button(section('Leases'), 'Delete'));
      await click(button(section('Leases'), 'Cancel'));
      expect(buttons(section('Leases')).map(text)).toEqual(['Delete']);
    });

    it('should show the error and keep the lease when the delete fails', async () => {
      await openRamond();
      api.deleteLease.mockReturnValue(throwError(() => new Error('Not authorized to delete leases for this organization.')));
      await click(button(section('Leases'), 'Delete'));
      await click(button(section('Leases'), 'Confirm'));
      expect(text(error())).toBe('Not authorized to delete leases for this organization.');
      expect(rows('Leases')).toHaveLength(1);
    });

    it('should fall back to a generic message for non-Error failures', async () => {
      await openRamond();
      api.deleteLease.mockReturnValue(throwError(() => ({})));
      await click(button(section('Leases'), 'Delete'));
      await click(button(section('Leases'), 'Confirm'));
      expect(text(error())).toBe('Could not delete lease.');
    });
  });

  describe('deleting an account', () => {
    it('should warn that stays and leases go too, before deleting', async () => {
      await render();
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      expect(text(detail())).toContain('Delete user & all stays/leases?');
      expect(api.deleteCustomerAccount).not.toHaveBeenCalled();
    });

    it('should cancel the confirmation', async () => {
      await render();
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Cancel'));
      expect(button(detail(), 'Delete Account')).toBeDefined();
      expect(text(detail())).not.toContain('Delete user & all stays/leases?');
    });

    it('should delete for the active org, remove the account and close the detail card', async () => {
      await render({ org: 'palmetto-pearl' });
      await select('Greta Valle');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Confirm'));

      expect(api.deleteCustomerAccount).toHaveBeenCalledWith('palmetto-pearl', 'c2');
      expect(accountNames()).toEqual(['Ramond Stokes', 'Demo Owner']);
      expect(detail()).toBeNull();
    });

    it('should disable Confirm while the delete is in flight', async () => {
      await render();
      api.deleteCustomerAccount.mockReturnValue(new Subject<boolean>());
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Confirm'));
      expect(button(detail(), 'Confirm')?.disabled).toBe(true);
    });

    it('should show the error and keep the account when the delete fails', async () => {
      await render();
      api.deleteCustomerAccount.mockReturnValue(throwError(() => new Error('You cannot delete your own account.')));
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Confirm'));

      expect(text(error())).toBe('You cannot delete your own account.');
      expect(accountNames()).toContain('Ramond Stokes');
      expect(text(detail()?.querySelector('h2'))).toBe('Ramond Stokes');
      expect(button(detail(), 'Confirm')?.disabled).toBe(false);
    });

    it('should fall back to a generic message for non-Error failures', async () => {
      await render();
      api.deleteCustomerAccount.mockReturnValue(throwError(() => 'nope'));
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Confirm'));
      expect(text(error())).toBe('Could not delete account.');
    });

    it('should clear a previous error when a new delete starts', async () => {
      await render();
      api.deleteCustomerAccount.mockReturnValueOnce(throwError(() => new Error('first failure')));
      await select('Ramond Stokes');
      await click(button(detail(), 'Delete Account'));
      await click(button(detail(), 'Confirm'));
      expect(text(error())).toBe('first failure');

      await click(button(detail(), 'Confirm'));
      expect(error()).toBeNull();
      expect(accountNames()).not.toContain('Ramond Stokes');
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with results listed', async () => {
      await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with an account and its stays shown', async () => {
      await render();
      await select('Greta Valle');
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations while confirming a delete', async () => {
      await render();
      await select('Ramond Stokes');
      await click(button(section('Leases'), 'Delete'));
      await click(button(detail(), 'Delete Account'));
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with a load error and no results', async () => {
      await render({ accounts: throwError(() => new Error('boom')) });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
