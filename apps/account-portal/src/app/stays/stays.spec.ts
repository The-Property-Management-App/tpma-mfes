import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { PropertyListing } from '../catalog-api.service';
import { StayApiService, StayRecord } from '../stay-api.service';
import { Stays } from './stays';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

function villa(id: string, name: string): PropertyListing {
  return {
    id,
    org: 'palmetto-pearl',
    name,
    location: 'Santa Rosa Beach, FL',
    type: 'Beach House',
    rateLabel: '$325 / night',
    beds: 3,
    baths: 2,
    sqft: 1800,
    available: true,
    imageUrl: `https://img.test/${id}.webp`,
    summary: '',
    ratePeriod: 'NIGHT',
  };
}

function stay(id: string, overrides: Partial<StayRecord> = {}): StayRecord {
  return {
    id,
    property: villa(`p-${id}`, `Villa ${id}`),
    checkIn: '2026-06-10',
    checkOut: '2026-06-13',
    nights: 3,
    guestCount: 4,
    nightlyRateCents: 32500,
    cleaningFeeCents: 15000,
    totalCents: 112500,
    status: 'COMPLETED',
    ...overrides,
  };
}

describe('Stays', () => {
  const current = stay('now', { status: 'IN_PROGRESS', property: villa('p1', 'Emerald Dune Villa') });
  const upcomingA = stay('upA', { status: 'UPCOMING', checkIn: '2026-09-01', checkOut: '2026-09-05', nights: 4 });
  const upcomingB = stay('upB', { status: 'UPCOMING', checkIn: '2026-08-01', checkOut: '2026-08-03', nights: 2 });
  const past = stay('past', { status: 'COMPLETED', checkIn: '2026-03-01', checkOut: '2026-03-04' });

  const ALL_ON = { 'payments.pay_stay': true, 'maintenance.requests': true };
  const ALL_ENTITLEMENTS = ['payment:create', 'maintenance:create', 'review:create'];

  let fixture: ComponentFixture<Stays>;
  let api: { getMyStays: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let auth: { hasEntitlement: ReturnType<typeof vi.fn> };
  let enabledFlags: WritableSignal<Record<string, boolean>>;
  let flags: { isEnabled: ReturnType<typeof vi.fn> };

  async function render(
    opts: { stays?: StayRecord[] | Observable<StayRecord[]>; entitlements?: string[]; flags?: Record<string, boolean> } = {},
  ) {
    const stays = opts.stays ?? [upcomingA, upcomingB, current, past];
    const entitlements = new Set(opts.entitlements ?? ALL_ENTITLEMENTS);
    api = { getMyStays: vi.fn(() => (stays instanceof Observable ? stays : of(stays))) };
    theme = { setOrg: vi.fn() };
    auth = { hasEntitlement: vi.fn((e: string) => entitlements.has(e)) };
    enabledFlags = signal(opts.flags ?? ALL_ON);
    flags = { isEnabled: vi.fn((key: string, fallback = false) => enabledFlags()[key] ?? fallback) };

    TestBed.configureTestingModule({
      imports: [Stays],
      providers: [
        provideRouter([]),
        { provide: StayApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: OrgThemeService, useValue: theme },
        { provide: FeatureFlagsService, useValue: flags },
      ],
    });

    fixture = TestBed.createComponent(Stays);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const stable = () => fixture.whenStable();
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const section = (el: HTMLElement, heading: string) =>
    Array.from(el.querySelectorAll('h2')).find((h) => text(h) === heading)?.parentElement ?? null;
  const names = (scope: Element | null) =>
    Array.from(scope?.querySelectorAll('article a.font-semibold') ?? []).map(text);
  const button = (el: Element, label: RegExp) =>
    Array.from(el.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''));
  const buttonText = (el: Element) => Array.from(el.querySelectorAll('button')).map(text);

  async function typeInto(area: HTMLTextAreaElement, value: string) {
    area.value = value;
    area.dispatchEvent(new Event('input'));
    await stable();
  }

  it('should render the page heading', async () => {
    const el = await render();
    expect(text(el.querySelector('h1'))).toBe('My Stays');
  });

  describe('loading', () => {
    it('should show a loading message until stays arrive', async () => {
      const pending = new Subject<StayRecord[]>();
      const el = await render({ stays: pending });
      expect(text(el)).toContain('Loading your stays…');

      pending.next([current]);
      await stable();
      expect(text(el)).not.toContain('Loading your stays…');
    });

    it('should show an error message when loading fails', async () => {
      const el = await render({ stays: throwError(() => new Error('down')) });
      expect(text(el)).toContain("We couldn't load your stays right now.");
    });

    it('should say so when there are no stays', async () => {
      const el = await render({ stays: [] });
      expect(text(el)).toContain("You don't have any stays yet.");
      expect(theme.setOrg).not.toHaveBeenCalled();
    });

    it("should theme by the current stay's org", async () => {
      await render({ stays: [stay('h', { property: { ...villa('x', 'X'), org: 'havenwood' } }), current] });
      expect(theme.setOrg).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should fall back to the first stay’s org with no current stay', async () => {
      await render({ stays: [stay('h', { property: { ...villa('x', 'X'), org: 'havenwood' } }), past] });
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
    });
  });

  describe('grouping', () => {
    it('should split stays into current, upcoming and past sections', async () => {
      const el = await render();
      expect(names(section(el, 'Current Stay'))).toEqual(['Emerald Dune Villa']);
      expect(names(section(el, 'Past Stays'))).toEqual(['Villa past']);
    });

    it('should list upcoming stays in reverse API order', async () => {
      const el = await render();
      expect(names(section(el, 'Upcoming Stays'))).toEqual(['Villa upB', 'Villa upA']);
    });

    it('should omit empty sections', async () => {
      const el = await render({ stays: [past] });
      expect(section(el, 'Current Stay')).toBeNull();
      expect(section(el, 'Upcoming Stays')).toBeNull();
      expect(section(el, 'Past Stays')).not.toBeNull();
    });

    it('should badge each section’s stays', async () => {
      const el = await render();
      const badge = (heading: string) => section(el, heading)?.querySelector('.tpma-badge');
      expect([text(badge('Current Stay')), badge('Current Stay')?.getAttribute('data-variant')]).toEqual(['Checked In', 'primary']);
      expect([text(badge('Upcoming Stays')), badge('Upcoming Stays')?.getAttribute('data-variant')]).toEqual(['Upcoming', 'accent']);
      expect([text(badge('Past Stays')), badge('Past Stays')?.getAttribute('data-variant')]).toEqual(['Completed', 'neutral']);
    });
  });

  describe('current stay', () => {
    it('should render dates, party size and costs', async () => {
      const el = await render();
      const facts = Array.from(section(el, 'Current Stay')!.querySelectorAll('dl > div')).map((d) => [
        text(d.querySelector('dt')),
        text(d.querySelector('dd')),
      ]);
      expect(facts).toEqual([
        ['Dates', 'Jun 10, 2026 – Jun 13, 2026'],
        ['Nights · Guests', '3 · 4'],
        ['Nightly Rate', '$325.00'],
        ['Cleaning Fee', '$150.00'],
        ['Stay Total', '$1,125.00'],
      ]);
    });

    it('should mark the stay total as paid after Pay Stay Total', async () => {
      const el = await render();
      const pay = () => button(el, /Pay Stay Total|Payment Submitted/);
      expect(pay()?.disabled).toBe(false);
      pay()?.click();
      await stable();
      expect(text(pay())).toBe('Payment Submitted');
      expect(pay()?.disabled).toBe(true);
    });

    it('should show a notice instead of Pay when payments.pay_stay is off', async () => {
      const el = await render({ flags: { ...ALL_ON, 'payments.pay_stay': false } });
      expect(button(el, /Pay Stay Total/)).toBeUndefined();
      expect(text(el)).toContain('Online stay payments are currently disabled.');
    });

    it('should hide paying entirely without payment:create', async () => {
      const el = await render({ entitlements: ['maintenance:create'] });
      expect(button(el, /Pay Stay Total/)).toBeUndefined();
      expect(text(el)).not.toContain('Online stay payments are currently disabled.');
    });

    it('should need maintenance:create and the flag to request maintenance', async () => {
      expect(buttonText(section(await render({ entitlements: ['payment:create'] }), 'Current Stay')!)).toEqual(['Pay Stay Total']);
      TestBed.resetTestingModule();
      expect(buttonText(section(await render({ flags: { 'payments.pay_stay': true } }), 'Current Stay')!)).toEqual(['Pay Stay Total']);
    });

    it('should log a trimmed maintenance request and close the form', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      await stable();
      await typeInto(el.querySelector('textarea')!, '  Patio lock sticks ');
      button(el, /Submit Request/)?.click();
      await stable();

      expect(text(el)).toContain('Maintenance request logged: "Patio lock sticks"');
      expect(el.querySelector('textarea')).toBeNull();
    });

    it('should ignore a blank maintenance request', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      await stable();
      button(el, /Submit Request/)?.click();
      await stable();
      expect(text(el)).not.toContain('Maintenance request logged');
    });
  });

  describe('upcoming stays', () => {
    it('should summarise nights, guests and total', async () => {
      const el = await render();
      const first = section(el, 'Upcoming Stays')!.querySelector('article')!;
      expect(text(first)).toContain('Aug 1, 2026 – Aug 3, 2026');
      expect(text(first)).toContain('2 nights · 4 guests · $1,125.00 total');
    });
  });

  describe('reviews', () => {
    const pastSection = (el: HTMLElement) => section(el, 'Past Stays')!;

    it('should need review:create to leave a review', async () => {
      const el = await render({ entitlements: ['payment:create'] });
      expect(button(pastSection(el), /Leave Review/)).toBeUndefined();
    });

    it('should open a review form with a labelled rating defaulting to 5', async () => {
      const el = await render();
      button(pastSection(el), /Leave Review/)?.click();
      await stable();

      const select = pastSection(el).querySelector('select')!;
      expect(select.id).toBe('rating-past');
      expect(pastSection(el).querySelector('label')?.getAttribute('for')).toBe('rating-past');
      expect(select.value).toBe('5');
    });

    it('should submit the rating and trimmed text', async () => {
      const el = await render();
      button(pastSection(el), /Leave Review/)?.click();
      await stable();

      const select = pastSection(el).querySelector('select')!;
      select.value = '4';
      select.dispatchEvent(new Event('change'));
      await typeInto(pastSection(el).querySelector('textarea')!, '  Loved the porch.  ');
      button(pastSection(el), /Submit Review/)?.click();
      await stable();

      expect(text(pastSection(el))).toContain('Review submitted: 4/5 — "Loved the porch."');
      expect(button(pastSection(el), /Leave Review|Submit Review/)).toBeUndefined();
    });

    it('should ignore a blank review', async () => {
      const el = await render();
      button(pastSection(el), /Leave Review/)?.click();
      await stable();
      button(pastSection(el), /Submit Review/)?.click();
      await stable();
      expect(text(pastSection(el))).not.toContain('Review submitted');
      expect(pastSection(el).querySelector('textarea')).not.toBeNull();
    });

    it('should reset the rating to 5 for the next review', async () => {
      const second = stay('past2', { status: 'COMPLETED' });
      const el = await render({ stays: [past, second] });
      const reviewFirst = async (rating: string) => {
        button(pastSection(el), /Leave Review/)?.click();
        await stable();
        const select = pastSection(el).querySelector('select')!;
        select.value = rating;
        select.dispatchEvent(new Event('change'));
        await typeInto(pastSection(el).querySelector('textarea')!, 'Fine');
        button(pastSection(el), /Submit Review/)?.click();
        await stable();
      };
      await reviewFirst('2');
      button(pastSection(el), /Leave Review/)?.click();
      await stable();
      expect(pastSection(el).querySelector('select')?.value).toBe('5');
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with every section shown', async () => {
      const el = await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with the maintenance and review forms open', async () => {
      const el = await render();
      button(el, /Request Maintenance/)?.click();
      button(section(el, 'Past Stays')!, /Leave Review/)?.click();
      await stable();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with no stays', async () => {
      const el = await render({ stays: [] });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
