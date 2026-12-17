import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatInputHarness } from '@angular/material/input/testing';
import axe from 'axe-core';
import { OrgThemeService } from '@tpma/ui';
import { AccountLookup } from './account-lookup';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

describe('AccountLookup', () => {
  let fixture: ComponentFixture<AccountLookup>;
  let el: HTMLElement;
  let activeOrg: WritableSignal<string | null>;

  async function render(org: string | null = 'havenwood') {
    activeOrg = signal(org);
    TestBed.configureTestingModule({
      imports: [AccountLookup],
      providers: [{ provide: OrgThemeService, useValue: { activeOrg, setOrg: vi.fn() } }],
    });
    fixture = TestBed.createComponent(AccountLookup);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  }

  const stable = () => fixture.whenStable();
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const accountRows = () => Array.from(el.querySelectorAll<HTMLElement>('mat-card:first-of-type tr[mat-row]'));
  /** [name, username, role, orgs] per account row. */
  const accounts = () =>
    accountRows().map((tr) => {
      const [account, ...rest] = Array.from(tr.querySelectorAll('td'));
      return [...Array.from(account.querySelectorAll('div')).map(text), ...rest.map(text)];
    });
  const accountNames = () => accountRows().map((tr) => text(tr.querySelector('td div')));
  const detail = () => el.querySelectorAll('mat-card')[1] ?? null;
  const documents = () =>
    Array.from(detail()?.querySelectorAll('tr[mat-row]') ?? []).map((tr) => Array.from(tr.querySelectorAll('td')).map(text));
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

  it('should render the heading and active org', async () => {
    await render('palmetto-pearl');
    expect(text(el.querySelector('h1'))).toBe('Account / Document Lookup');
    expect(text(el)).toContain('Active org: palmetto-pearl');
  });

  it('should default to havenwood when no org is active', async () => {
    await render(null);
    expect(text(el)).toContain('Active org: havenwood');
  });

  describe('results', () => {
    it('should list only accounts in the active org', async () => {
      await render('havenwood');
      expect(accounts()).toEqual([
        ['Ramond Stokes', 'ramond.stokes', 'RESIDENT', 'havenwood'],
        ['Demo Owner', 'demo.owner', 'OWNER', 'havenwood, palmetto-pearl'],
      ]);
    });

    it('should list palmetto-pearl accounts', async () => {
      await render('palmetto-pearl');
      expect(accountNames()).toEqual(['Greta Valle', 'Demo Owner']);
    });

    it('should render the column headers', async () => {
      await render();
      expect(Array.from(el.querySelectorAll('mat-card:first-of-type th')).map(text)).toEqual(['Account', 'Role', 'Orgs']);
    });

    it('should search by name or username, case-insensitively', async () => {
      await render();
      await (await search()).setValue('RAMOND');
      await stable();
      expect(accountNames()).toEqual(['Ramond Stokes']);
      await (await search()).setValue('demo.owner');
      await stable();
      expect(accountNames()).toEqual(['Demo Owner']);
    });

    it('should filter by role', async () => {
      await render();
      await chooseRole('Owner');
      expect(accountNames()).toEqual(['Demo Owner']);
      await chooseRole('All roles');
      expect(accountNames()).toEqual(['Ramond Stokes', 'Demo Owner']);
    });

    it('should show a message when nothing matches', async () => {
      await render();
      await chooseRole('Guest');
      expect(text(el)).toContain('No accounts match your search.');
      expect(el.querySelector('table')).toBeNull();
    });
  });

  describe('selected account', () => {
    it('should show no detail card until an account is selected', async () => {
      await render();
      expect(detail()).toBeNull();
    });

    it('should show the account name, role and username', async () => {
      await render();
      await select('Ramond Stokes');
      expect(text(detail()?.querySelector('mat-card-title'))).toBe('Ramond Stokes');
      expect(text(detail()?.querySelector('mat-card-subtitle'))).toBe('RESIDENT · ramond.stokes');
    });

    it('should list the account’s documents for the active org', async () => {
      await render();
      await select('Ramond Stokes');
      expect(Array.from(detail()!.querySelectorAll('th')).map(text)).toEqual(['Document', 'Property', 'Period', 'Amount', 'Status']);
      expect(documents()).toEqual([
        ['Lease', 'hw-2', 'Jan 2026 – Dec 2026', '$2,150 / mo', 'Active'],
        ['Rent Payment', 'hw-2', 'December 2026', '$2,150', 'Paid'],
        ['Rent Payment', 'hw-2', 'November 2026', '$2,150', 'Paid'],
      ]);
    });

    it('should hide documents from the owner’s other org', async () => {
      await render('palmetto-pearl');
      await select('Demo Owner');
      expect(documents().map((d) => d[1])).toEqual(['pp-1, pp-3', 'pp-1, pp-3']);
    });

    it('should shade the selected row', async () => {
      await render();
      await select('Demo Owner');
      expect(accountRows().map((tr) => tr.style.background !== '')).toEqual([false, true]);
    });

    it('should clear the selection when the active org changes', async () => {
      await render('havenwood');
      await select('Demo Owner');
      activeOrg.set('palmetto-pearl');
      await stable();
      expect(detail()).toBeNull();
    });

    // GAP (WCAG 2.1.1 Keyboard): account rows are only selectable with a mouse
    // (click), with no tabindex or key handler, so keyboard users can't open an
    // account. axe can't catch this because it doesn't simulate interaction.
    // Flip to `it` once rows (or a control in them) can be focused and activated by keyboard.
    it.fails('should let keyboard users select an account', async () => {
      await render();
      const row = accountRows()[0];
      expect(row.tabIndex).toBeGreaterThanOrEqual(0);
      row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await stable();
      expect(detail()).not.toBeNull();
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with results listed', async () => {
      await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with an account selected', async () => {
      await render();
      await select('Demo Owner');
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with no results', async () => {
      await render();
      await chooseRole('Guest');
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
