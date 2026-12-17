import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { PropertyListing } from '../catalog-api.service';
import { LeaseApiService, LeaseRecord } from '../lease-api.service';
import { Lease } from './lease';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

describe('Lease', () => {
  // Fixed "now" so the next-rent-due date is deterministic.
  const NOW = new Date(Date.UTC(2026, 5, 15, 12)); // Jun 15 2026 UTC

  const property: PropertyListing = {
    id: 'h2',
    org: 'havenwood',
    name: '118 Maple Hollow Ct',
    location: 'Canton, GA',
    type: 'Single-Family',
    rateLabel: '$2,150 / mo',
    beds: 3,
    baths: 2,
    sqft: 1900,
    available: false,
    imageUrl: 'https://img.test/h2.webp',
    summary: 'Quiet cul-de-sac.',
    ratePeriod: 'MONTH',
  };
  const active: LeaseRecord = {
    id: 'l1',
    property,
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    rentCents: 215000,
    depositCents: 430000,
    status: 'ACTIVE',
  };

  const ALL_ON = { 'payments.pay_rent': true, 'maintenance.requests': true };
  const ALL_ENTITLEMENTS = ['payment:create', 'maintenance:create'];

  let fixture: ComponentFixture<Lease>;
  let api: { getMyLeases: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let auth: { hasEntitlement: ReturnType<typeof vi.fn> };
  let enabledFlags: WritableSignal<Record<string, boolean>>;
  let flags: { isEnabled: ReturnType<typeof vi.fn> };

  async function render(
    opts: { leases?: LeaseRecord[] | Observable<LeaseRecord[]>; entitlements?: string[]; flags?: Record<string, boolean> } = {},
  ) {
    const leases = opts.leases ?? [active];
    const entitlements = new Set(opts.entitlements ?? ALL_ENTITLEMENTS);
    api = { getMyLeases: vi.fn(() => (leases instanceof Observable ? leases : of(leases))) };
    theme = { setOrg: vi.fn() };
    auth = { hasEntitlement: vi.fn((e: string) => entitlements.has(e)) };
    // Signal-backed so tests can flip flags after render, like live updates do.
    enabledFlags = signal(opts.flags ?? ALL_ON);
    flags = { isEnabled: vi.fn((key: string, fallback = false) => enabledFlags()[key] ?? fallback) };

    TestBed.configureTestingModule({
      imports: [Lease],
      providers: [
        provideRouter([]),
        { provide: LeaseApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: OrgThemeService, useValue: theme },
        { provide: FeatureFlagsService, useValue: flags },
      ],
    });

    fixture = TestBed.createComponent(Lease);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const stable = () => fixture.whenStable();
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const buttons = (el: HTMLElement) => Array.from(el.querySelectorAll('button'));
  const buttonText = (el: HTMLElement) => buttons(el).map(text);
  const button = (el: HTMLElement, label: RegExp) => buttons(el).find((b) => label.test(b.textContent ?? ''));
  const payButton = (el: HTMLElement) => button(el, /Pay Rent|Payment Submitted/);
  const badges = (el: HTMLElement) => Array.from(el.querySelectorAll('.tpma-badge')).map(text);
  const facts = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('dl > div')).map((d) => [text(d.querySelector('dt')), text(d.querySelector('dd'))]);

  async function typeNote(el: HTMLElement, value: string) {
    const area = el.querySelector('textarea')!;
    area.value = value;
    area.dispatchEvent(new Event('input'));
    await stable();
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it('should render the page heading', async () => {
    const el = await render();
    expect(text(el.querySelector('h1'))).toBe('My Lease');
  });

  describe('loading', () => {
    it('should show a loading message until leases arrive', async () => {
      const pending = new Subject<LeaseRecord[]>();
      const el = await render({ leases: pending });
      expect(text(el)).toContain('Loading your lease…');

      pending.next([active]);
      await stable();
      expect(text(el)).not.toContain('Loading your lease…');
      expect(text(el)).toContain('118 Maple Hollow Ct');
    });

    it('should show an error message when loading fails', async () => {
      const el = await render({ leases: throwError(() => new Error('down')) });
      expect(text(el)).toContain("We couldn't load your lease right now.");
      expect(theme.setOrg).not.toHaveBeenCalled();
    });

    it('should say so when there is no lease on file', async () => {
      const el = await render({ leases: [] });
      expect(text(el)).toContain("You don't have a lease on file.");
      expect(theme.setOrg).not.toHaveBeenCalled();
    });

    it('should prefer the ACTIVE lease', async () => {
      const ended: LeaseRecord = { ...active, id: 'l0', status: 'ENDED', property: { ...property, name: 'Old Place' } };
      const el = await render({ leases: [ended, active] });
      expect(text(el)).toContain('118 Maple Hollow Ct');
      expect(text(el)).not.toContain('Old Place');
    });

    it('should fall back to the first lease when none is active', async () => {
      const upcoming: LeaseRecord = { ...active, status: 'UPCOMING' };
      const ended: LeaseRecord = { ...active, id: 'l0', status: 'ENDED', property: { ...property, name: 'Old Place' } };
      const el = await render({ leases: [upcoming, ended] });
      expect(text(el)).toContain('118 Maple Hollow Ct');
    });

    it("should apply the lease property's org theme", async () => {
      await render();
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
    });
  });

  describe('details', () => {
    it('should render the property, term, rent and deposit', async () => {
      const el = await render();
      expect(text(el)).toContain('Canton, GA');
      expect(el.querySelector('img')?.getAttribute('alt')).toBe('118 Maple Hollow Ct');
      expect(facts(el)).toEqual([
        ['Lease Term', 'Jan 1, 2026 – Dec 31, 2026'],
        ['Monthly Rent', '$2,150.00'],
        ['Security Deposit', '$4,300.00'],
      ]);
    });

    it('should link the image, name and Property Details to the catalog page', async () => {
      const el = await render();
      const hrefs = Array.from(el.querySelectorAll('a')).map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(['/catalog/havenwood/h2', '/catalog/havenwood/h2', '/catalog/havenwood/h2']);
    });

    it.each([
      ['ACTIVE', 'Active Lease', 'primary'],
      ['UPCOMING', 'Upcoming Lease', 'neutral'],
      ['ENDED', 'Ended Lease', 'neutral'],
    ] as const)('should badge a %s lease as "%s"', async (status, label, variant) => {
      const el = await render({ leases: [{ ...active, status }] });
      const badge = el.querySelector('.tpma-badge');
      expect(text(badge)).toBe(label);
      expect(badge?.getAttribute('data-variant')).toBe(variant);
    });

    it('should show rent due on the first of next month', async () => {
      const el = await render();
      expect(badges(el)).toEqual(['Active Lease', 'Due Jul 1, 2026']);
    });

    it('should not show a due date when the lease ends before next month', async () => {
      const el = await render({ leases: [{ ...active, endDate: '2026-06-30' }] });
      expect(badges(el)).toEqual(['Active Lease']);
    });

    it('should not show a due date for leases that are not active', async () => {
      const el = await render({ leases: [{ ...active, status: 'UPCOMING' }] });
      expect(badges(el)).toEqual(['Upcoming Lease']);
    });
  });

  describe('paying rent', () => {
    it('should show Pay Rent with payment:create and the flag on', async () => {
      const el = await render();
      expect(auth.hasEntitlement).toHaveBeenCalledWith('payment:create');
      expect(text(payButton(el))).toBe('Pay Rent');
      expect(payButton(el)?.disabled).toBe(false);
    });

    it('should mark rent as paid after clicking Pay Rent', async () => {
      const el = await render();
      payButton(el)?.click();
      await stable();

      expect(text(payButton(el))).toBe('Payment Submitted');
      expect(payButton(el)?.disabled).toBe(true);
      expect(badges(el)).toEqual(['Active Lease', 'Paid for Period']);
    });

    it('should hide Pay Rent without payment:create', async () => {
      const el = await render({ entitlements: ['maintenance:create'] });
      expect(payButton(el)).toBeUndefined();
      expect(text(el)).not.toContain('Online rent payments are currently disabled.');
    });

    it('should hide Pay Rent for leases that are not active', async () => {
      const el = await render({ leases: [{ ...active, status: 'ENDED' }] });
      expect(payButton(el)).toBeUndefined();
    });
  });

  describe('maintenance requests', () => {
    it('should need maintenance:create to request maintenance', async () => {
      const el = await render({ entitlements: ['payment:create'] });
      expect(buttonText(el)).toEqual(['Pay Rent']);
    });

    it('should hide Request Maintenance for leases that are not active', async () => {
      const el = await render({ leases: [{ ...active, status: 'UPCOMING' }] });
      expect(buttonText(el)).toEqual([]);
    });

    it('should toggle the request form', async () => {
      const el = await render();
      expect(el.querySelector('textarea')).toBeNull();
      button(el, /Request Maintenance/)?.click();
      await stable();
      expect(el.querySelector('textarea')).not.toBeNull();
      button(el, /Request Maintenance/)?.click();
      await stable();
      expect(el.querySelector('textarea')).toBeNull();
    });

    it('should log a trimmed request and close the form', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      await stable();
      await typeNote(el, '  Leaky kitchen faucet  ');
      button(el, /Submit Request/)?.click();
      await stable();

      expect(text(el)).toContain('Maintenance request logged: "Leaky kitchen faucet"');
      expect(el.querySelector('textarea')).toBeNull();
    });

    it('should ignore a blank request', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      await stable();
      await typeNote(el, '   ');
      button(el, /Submit Request/)?.click();
      await stable();

      expect(text(el)).not.toContain('Maintenance request logged');
      expect(el.querySelector('textarea')).not.toBeNull();
    });
  });

  describe('feature flags', () => {
    const disabledNotice = 'Online rent payments are currently disabled.';

    it('should check both flags with the default (false) fallback', async () => {
      await render();
      expect(flags.isEnabled).toHaveBeenCalledWith('payments.pay_rent');
      expect(flags.isEnabled).toHaveBeenCalledWith('maintenance.requests');
    });

    it('should show both buttons and no notice when both flags are on', async () => {
      const el = await render();
      expect(buttonText(el)).toEqual(['Pay Rent', 'Request Maintenance']);
      expect(text(el)).not.toContain(disabledNotice);
    });

    it('should replace Pay Rent with a notice when payments.pay_rent is off', async () => {
      const el = await render({ flags: { ...ALL_ON, 'payments.pay_rent': false } });
      expect(payButton(el)).toBeUndefined();
      expect(text(el)).toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should hide Request Maintenance when maintenance.requests is off', async () => {
      const el = await render({ flags: { ...ALL_ON, 'maintenance.requests': false } });
      expect(buttonText(el)).toEqual(['Pay Rent']);
    });

    it('should treat flags that are not loaded yet as off', async () => {
      const el = await render({ flags: {} });
      expect(buttons(el)).toEqual([]);
      expect(text(el)).toContain(disabledNotice);
    });

    it('should not show the payments notice to users who cannot pay rent', async () => {
      const el = await render({ entitlements: ['maintenance:create'], flags: { ...ALL_ON, 'payments.pay_rent': false } });
      expect(text(el)).not.toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should react to flags changing after render', async () => {
      const el = await render({ flags: {} });

      enabledFlags.set(ALL_ON);
      await stable();
      expect(buttonText(el)).toEqual(['Pay Rent', 'Request Maintenance']);

      enabledFlags.set({ 'maintenance.requests': true });
      await stable();
      expect(text(el)).toContain(disabledNotice);
      expect(buttonText(el)).toEqual(['Request Maintenance']);
    });

    it('should keep the paid state when the payments flag is toggled off and on', async () => {
      const el = await render();
      payButton(el)?.click();
      await stable();

      enabledFlags.set({ ...ALL_ON, 'payments.pay_rent': false });
      await stable();
      enabledFlags.set(ALL_ON);
      await stable();

      expect(text(payButton(el))).toBe('Payment Submitted');
      expect(payButton(el)?.disabled).toBe(true);
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with every action shown', async () => {
      const el = await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with the maintenance form open', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      await stable();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with no lease on file', async () => {
      const el = await render({ leases: [] });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
