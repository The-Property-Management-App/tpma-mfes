import { Component, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService, TpmaUser } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { BookableProperty, BookingApiService, BookingContext } from '../booking-api.service';
import { BookStay } from './book-stay';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

@Component({ template: 'stub' })
class Stub {}

describe('BookStay', () => {
  // Fixed "today" so date rules (no past check-in, min check-out) are deterministic.
  const TODAY = new Date(2026, 5, 1, 12); // Jun 1 2026, local time

  const nightly: BookableProperty = {
    id: 'p1',
    org: 'palmetto-pearl',
    name: 'Emerald Dune Villa',
    location: 'Santa Rosa Beach, FL',
    beds: 3,
    baths: 2,
    sqft: 1800,
    imageUrl: 'https://img.test/p1.webp',
    ratePeriod: 'NIGHT',
    rateCents: 25000,
    cleaningFeeCents: 15000,
  };
  const monthly: BookableProperty = { ...nightly, id: 'p2', org: 'havenwood', name: '118 Maple Hollow Ct', ratePeriod: 'MONTH' };

  const guest: TpmaUser = { sub: 'u1', roles: ['GUEST'], orgs: ['palmetto-pearl'] };
  const staff: TpmaUser = { sub: 'u2', roles: ['EMPLOYEE'], orgs: ['palmetto-pearl'] };

  let api: { getBookingContext: ReturnType<typeof vi.fn>; bookStay: ReturnType<typeof vi.fn> };
  let auth: { user: ReturnType<typeof signal<TpmaUser | null>>; login: ReturnType<typeof vi.fn>; refreshSession: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let enabledFlags: WritableSignal<Record<string, boolean>>;
  let flags: { isEnabled: ReturnType<typeof vi.fn> };
  let harness: RouterTestingHarness;

  async function render(
    url: string,
    opts: {
      context?: BookingContext | Observable<BookingContext>;
      user?: TpmaUser | null;
      flags?: Record<string, boolean>;
    } = {},
  ) {
    const context = opts.context ?? { property: nightly, bookedDates: [] };
    api = {
      getBookingContext: vi.fn(() => (context instanceof Observable ? context : of(context))),
      bookStay: vi.fn(() => of({ id: 's1', checkIn: '', checkOut: '', nights: 0, totalCents: 0, status: 'UPCOMING' })),
    };
    auth = {
      user: signal(opts.user === undefined ? guest : opts.user),
      login: vi.fn(),
      refreshSession: vi.fn(() => of(guest)),
    };
    theme = { setOrg: vi.fn() };
    // Signal-backed so the component's computed re-evaluates when a test flips a flag.
    enabledFlags = signal(opts.flags ?? {});
    flags = { isEnabled: vi.fn((key: string, fallback = false) => enabledFlags()[key] ?? fallback) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'book/:propertyId', component: BookStay },
          { path: 'book', component: BookStay },
          { path: 'catalog', component: Stub },
          { path: 'account/stays', component: Stub },
        ]),
        { provide: BookingApiService, useValue: api },
        { provide: AuthService, useValue: auth },
        { provide: OrgThemeService, useValue: theme },
        { provide: FeatureFlagsService, useValue: flags },
      ],
    });

    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  }

  const stable = () => harness.fixture.whenStable();
  const text = (el: HTMLElement) => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const button = (el: HTMLElement, label: RegExp) =>
    Array.from(el.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''));
  const confirmButton = (el: HTMLElement) => button(el, /Confirm & pay|Booking\.\.\./);
  /** Price summary rows as [label, amount] pairs. */
  const summary = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('div.justify-between')).map((row) =>
      Array.from(row.querySelectorAll('span')).map((s) => text(s as HTMLElement).trim()),
    );
  const dateInputs = (el: HTMLElement) => Array.from(el.querySelectorAll<HTMLInputElement>('input[type="date"]'));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TODAY);
  });

  afterEach(() => vi.useRealTimers());

  describe('loading', () => {
    it('should request the booking context for the route param', async () => {
      await render('/book/p1');
      expect(api.getBookingContext).toHaveBeenCalledWith('p1');
    });

    it("should apply the property's org theme", async () => {
      await render('/book/p1');
      expect(theme.setOrg).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should show a loading message until the context arrives', async () => {
      const pending = new Subject<BookingContext>();
      const el = await render('/book/p1', { context: pending });
      expect(text(el)).toContain('Loading booking details...');

      pending.next({ property: nightly, bookedDates: [] });
      await stable();
      expect(text(el)).not.toContain('Loading booking details...');
      expect(el.querySelector('h1')?.textContent).toContain('Book your stay');
    });

    it('should show the error message when loading fails', async () => {
      const el = await render('/book/p1', { context: throwError(() => new Error('Network down')) });
      expect(text(el)).toContain('Network down');
    });

    it('should fall back to a generic message for errors without one', async () => {
      const el = await render('/book/p1', { context: throwError(() => ({})) });
      expect(text(el)).toContain('Could not load property.');
    });

    it('should show "Property not found." when the property is missing', async () => {
      const el = await render('/book/p1', { context: { property: null, bookedDates: [] } });
      expect(text(el)).toContain('Property not found.');
      expect(theme.setOrg).not.toHaveBeenCalled();
    });

    it('should redirect to the catalog when there is no property id', async () => {
      await render('/book');
      expect(TestBed.inject(Router).url).toBe('/catalog');
      expect(api.getBookingContext).not.toHaveBeenCalled();
    });
  });

  describe('monthly properties', () => {
    it('should explain that monthly leases cannot be booked by the night', async () => {
      const el = await render('/book/p2', { context: { property: monthly, bookedDates: [] } });
      expect(el.querySelector('h1')?.textContent).toContain('Short-term booking unavailable');
      expect(text(el)).toContain('118 Maple Hollow Ct is leased monthly');
      expect(el.querySelector('a')?.getAttribute('href')).toBe('/catalog');
      expect(confirmButton(el)).toBeUndefined();
    });
  });

  describe('bookings.short_term flag', () => {
    const off = { 'bookings.short_term': false };

    it('should read the flag with a fallback of true', async () => {
      await render('/book/p1');
      expect(flags.isEnabled).toHaveBeenCalledWith('bookings.short_term', true);
    });

    it('should show the booking form when the flag has not loaded yet', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13', { flags: {} });
      expect(el.querySelector('h1')?.textContent).toContain('Book your stay');
      expect(confirmButton(el)?.disabled).toBe(false);
    });

    it('should show the paused notice instead of the form when the flag is off', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13', { flags: off });
      expect(el.querySelector('h1')?.textContent).toContain('Short-term bookings paused');
      expect(text(el)).toContain('Short-term booking is currently disabled for this organization.');
      expect(dateInputs(el)).toEqual([]);
      expect(confirmButton(el)).toBeUndefined();
      expect(button(el, /Sign in or register to book/)).toBeUndefined();
    });

    it('should link the paused notice back to the property', async () => {
      const el = await render('/book/p1', { flags: off });
      const links = Array.from(el.querySelectorAll('a')).map((a) => [text(a).trim(), a.getAttribute('href')]);
      expect(links).toEqual([['Back to Emerald Dune Villa', '/catalog/palmetto-pearl/p1']]);
    });

    it("should still apply the property's org theme when paused", async () => {
      await render('/book/p1', { flags: off });
      expect(theme.setOrg).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should show the paused notice to signed-out visitors too', async () => {
      const el = await render('/book/p1', { user: null, flags: off });
      expect(el.querySelector('h1')?.textContent).toContain('Short-term bookings paused');
      expect(button(el, /Sign in or register to book/)).toBeUndefined();
    });

    it('should show the monthly-lease notice rather than the paused one for monthly properties', async () => {
      const el = await render('/book/p2', { context: { property: monthly, bookedDates: [] }, flags: off });
      expect(el.querySelector('h1')?.textContent).toContain('Short-term booking unavailable');
      expect(text(el)).not.toContain('Short-term bookings paused');
    });

    it('should switch to the paused notice when the flag turns off mid-booking', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      expect(confirmButton(el)?.disabled).toBe(false);

      enabledFlags.set(off);
      await stable();
      expect(el.querySelector('h1')?.textContent).toContain('Short-term bookings paused');
      expect(confirmButton(el)).toBeUndefined();

      enabledFlags.set({ 'bookings.short_term': true });
      await stable();
      expect(el.querySelector('h1')?.textContent).toContain('Book your stay');
    });
  });

  describe('nightly properties', () => {
    it('should render the property summary and a back link', async () => {
      const el = await render('/book/p1');
      expect(text(el)).toContain('Emerald Dune Villa · Santa Rosa Beach, FL');
      expect(text(el)).toContain('3 bd · 2 ba · 1800 sqft');
      expect(el.querySelector('a')?.getAttribute('href')).toBe('/catalog/palmetto-pearl/p1');
      expect(el.querySelector('img')?.getAttribute('alt')).toBe('Emerald Dune Villa');
    });

    it('should prefill dates and guests from the query string', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13&guests=4');
      await stable();
      const [checkIn, checkOut] = dateInputs(el);
      expect(checkIn.value).toBe('2026-06-10');
      expect(checkOut.value).toBe('2026-06-13');
      expect(el.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('4');
    });

    it('should ignore an out-of-range guest count from the query string', async () => {
      const el = await render('/book/p1?guests=50');
      await stable();
      expect(el.querySelector<HTMLInputElement>('input[type="number"]')?.value).toBe('2');
    });

    it('should limit check-in to today and check-out to the day after check-in', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10');
      const [checkIn, checkOut] = dateInputs(el);
      expect(checkIn.min).toBe('2026-06-01');
      expect(checkOut.min).toBe('2026-06-11');
    });

    it('should default the check-out minimum to tomorrow with no check-in', async () => {
      const el = await render('/book/p1');
      expect(dateInputs(el)[1].min).toBe('2026-06-02');
    });

    it('should price nights, cleaning fee and total', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      expect(summary(el)).toEqual([
        ['$250.00 × 3 nights', '$750.00'],
        ['Cleaning fee', '$150.00'],
        ['Total', '$900.00'],
      ]);
    });

    it('should use the singular "night" for a one-night stay', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-11');
      expect(summary(el)[0]).toEqual(['$250.00 × 1 night', '$250.00']);
    });

    it('should treat a missing cleaning fee as zero', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-12', {
        context: { property: { ...nightly, cleaningFeeCents: null }, bookedDates: [] },
      });
      expect(summary(el).slice(1)).toEqual([
        ['Cleaning fee', '$0.00'],
        ['Total', '$500.00'],
      ]);
    });

    it('should count zero nights when check-out is not after check-in', async () => {
      const el = await render('/book/p1?checkIn=2026-06-13&checkOut=2026-06-10');
      expect(text(el)).toContain('× 0 nights');
      expect(confirmButton(el)?.disabled).toBe(true);
    });

    it('should recalculate when the user types new dates', async () => {
      const el = await render('/book/p1');
      const [checkIn, checkOut] = dateInputs(el);
      checkIn.value = '2026-06-20';
      checkIn.dispatchEvent(new Event('input'));
      checkOut.value = '2026-06-24';
      checkOut.dispatchEvent(new Event('input'));
      await stable();
      expect(text(el)).toContain('× 4 nights');
      expect(confirmButton(el)?.disabled).toBe(false);
    });

    it('should list already-booked date ranges', async () => {
      const el = await render('/book/p1', {
        context: { property: nightly, bookedDates: [{ checkIn: '2026-07-01', checkOut: '2026-07-05' }] },
      });
      expect(text(el)).toContain('Already booked');
      expect(Array.from(el.querySelectorAll('li')).map((li) => text(li).trim())).toEqual(['2026-07-01 → 2026-07-05']);
    });

    it('should warn about and block dates that overlap a booking', async () => {
      const el = await render('/book/p1?checkIn=2026-07-03&checkOut=2026-07-08', {
        context: { property: nightly, bookedDates: [{ checkIn: '2026-07-01', checkOut: '2026-07-05' }] },
      });
      expect(text(el)).toContain('Those dates overlap an existing reservation.');
      expect(confirmButton(el)?.disabled).toBe(true);
    });

    it('should allow checking in on the day a booking checks out', async () => {
      const el = await render('/book/p1?checkIn=2026-07-05&checkOut=2026-07-08', {
        context: { property: nightly, bookedDates: [{ checkIn: '2026-07-01', checkOut: '2026-07-05' }] },
      });
      expect(text(el)).not.toContain('overlap');
      expect(confirmButton(el)?.disabled).toBe(false);
    });
  });

  describe('who can book', () => {
    it('should ask signed-out visitors to sign in, preserving their selection', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13&guests=3', { user: null });
      expect(confirmButton(el)).toBeUndefined();

      button(el, /Sign in or register to book/)?.click();
      expect(auth.login).toHaveBeenCalledWith('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13&guests=3');
    });

    it('should only carry guests through sign-in when no dates are chosen', async () => {
      const el = await render('/book/p1', { user: null });
      button(el, /Sign in or register to book/)?.click();
      expect(auth.login).toHaveBeenCalledWith('/book/p1?guests=2');
    });

    it.each(['EMPLOYEE', 'MANAGER', 'ADMIN'] as const)('should not let %s accounts book', async (role) => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13', { user: { ...staff, roles: [role] } });
      expect(text(el)).toContain("Staff accounts can't book guest stays.");
      expect(confirmButton(el)).toBeUndefined();
    });

    it('should let customers with no staff role book', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13', {
        user: { ...guest, roles: ['RESIDENT', 'OWNER'] },
      });
      expect(confirmButton(el)?.disabled).toBe(false);
    });
  });

  describe('confirming', () => {
    it('should keep the button disabled until dates are chosen', async () => {
      const el = await render('/book/p1');
      expect(confirmButton(el)?.disabled).toBe(true);
    });

    it('should not allow a check-in date in the past', async () => {
      const el = await render('/book/p1?checkIn=2026-05-30&checkOut=2026-06-03');
      expect(confirmButton(el)?.disabled).toBe(true);
    });

    it('should book, refresh the session and go to My Stays', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13&guests=3');
      confirmButton(el)?.click();
      await stable();

      expect(api.bookStay).toHaveBeenCalledWith({
        propertyId: 'p1',
        checkIn: '2026-06-10',
        checkOut: '2026-06-13',
        guestCount: 3,
      });
      expect(auth.refreshSession).toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/account/stays');
    });

    it('should show "Booking..." and disable the button while submitting', async () => {
      const pending = new Subject<never>();
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      api.bookStay.mockReturnValue(pending);

      confirmButton(el)?.click();
      await stable();
      expect(confirmButton(el)?.textContent?.trim()).toBe('Booking...');
      expect(confirmButton(el)?.disabled).toBe(true);
    });

    it('should show the error, reload availability and re-enable the button on failure', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      api.bookStay.mockReturnValue(throwError(() => new Error('Dates just got booked')));

      confirmButton(el)?.click();
      await stable();

      expect(text(el)).toContain('Dates just got booked');
      expect(api.getBookingContext).toHaveBeenCalledTimes(2);
      expect(auth.refreshSession).not.toHaveBeenCalled();
      expect(TestBed.inject(Router).url).toBe('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      expect(confirmButton(el)?.disabled).toBe(false);
    });

    it('should show a generic message for non-Error failures', async () => {
      const el = await render('/book/p1?checkIn=2026-06-10&checkOut=2026-06-13');
      api.bookStay.mockReturnValue(throwError(() => 'nope'));

      confirmButton(el)?.click();
      await stable();
      expect(text(el)).toContain('Booking failed.');
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations on the booking form for a signed-in guest', async () => {
      const el = await render('/book/p1?checkIn=2026-07-03&checkOut=2026-07-08', {
        context: { property: nightly, bookedDates: [{ checkIn: '2026-07-01', checkOut: '2026-07-05' }] },
      });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations for a signed-out visitor', async () => {
      const el = await render('/book/p1', { user: null });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations on the bookings-paused notice', async () => {
      const el = await render('/book/p1', { flags: { 'bookings.short_term': false } });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations on the monthly-lease notice', async () => {
      const el = await render('/book/p2', { context: { property: monthly, bookedDates: [] } });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
