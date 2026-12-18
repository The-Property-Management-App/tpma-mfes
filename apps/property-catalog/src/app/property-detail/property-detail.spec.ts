import { Component, signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';
import { PropertyDetail } from './property-detail';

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

describe('PropertyDetail', () => {
  const home: PropertyListing = {
    id: 'h1',
    org: 'havenwood',
    name: '412 Oakridge Trail',
    location: 'Alpharetta, GA',
    type: 'Single-Family',
    rateLabel: '$2,450 / mo',
    beds: 4,
    baths: 2.5,
    sqft: 2200,
    available: true,
    imageUrl: 'https://img.test/h1.webp',
    summary: 'Fenced yard near the greenway.',
    ratePeriod: 'MONTH',
  };
  const villa: PropertyListing = {
    ...home,
    id: 'p1',
    org: 'palmetto-pearl',
    name: 'Emerald Dune Villa',
    type: 'Beach House',
    rateLabel: '$325 / night',
    ratePeriod: 'NIGHT',
    available: false,
  };

  let api: { getProperty: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let auth: { hasEntitlement: ReturnType<typeof vi.fn> };
  let enabledFlags: WritableSignal<Record<string, boolean>>;
  let flags: { isEnabled: ReturnType<typeof vi.fn> };
  let harness: RouterTestingHarness;

  async function render(
    url: string,
    opts: {
      property?: PropertyListing | null | Observable<PropertyListing | null>;
      entitlements?: string[];
      flags?: Record<string, boolean>;
    } = {},
  ) {
    const result = opts.property === undefined ? home : opts.property;
    const entitlements = new Set(opts.entitlements ?? []);
    api = { getProperty: vi.fn(() => (result instanceof Observable ? result : of(result))) };
    theme = { setOrg: vi.fn() };
    auth = { hasEntitlement: vi.fn((e: string) => entitlements.has(e)) };
    // Signal-backed so the component's computed re-evaluates when a test flips a flag.
    enabledFlags = signal(opts.flags ?? {});
    flags = { isEnabled: vi.fn((key: string, fallback = false) => enabledFlags()[key] ?? fallback) };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'catalog',
            children: [
              { path: '', component: Stub },
              { path: ':org', component: Stub },
              { path: ':org/:id', component: PropertyDetail },
            ],
          },
          { path: 'book/:id', component: Stub },
          { path: 'account/lease', component: Stub },
        ]),
        { provide: CatalogApiService, useValue: api },
        { provide: OrgThemeService, useValue: theme },
        { provide: AuthService, useValue: auth },
        { provide: FeatureFlagsService, useValue: flags },
      ],
    });

    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  }

  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const links = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('a')).map((a) => [text(a), a.getAttribute('href')]);
  const button = (el: HTMLElement) => el.querySelector('button');

  describe('loading', () => {
    it('should apply the org theme and load the property by id', async () => {
      await render('/catalog/havenwood/h1');
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
      expect(api.getProperty).toHaveBeenCalledWith('h1');
    });

    it('should show a loading message until the property arrives', async () => {
      const pending = new Subject<PropertyListing | null>();
      const el = await render('/catalog/havenwood/h1', { property: pending });
      expect(text(el)).toBe('Loading property...');

      pending.next(home);
      await harness.fixture.whenStable();
      expect(text(el.querySelector('h1'))).toBe('412 Oakridge Trail');
    });

    it('should show "Property not found." when the API returns null', async () => {
      const el = await render('/catalog/havenwood/missing', { property: null });
      expect(text(el)).toContain('Property not found.');
      expect(links(el)).toEqual([['Back to Catalog', '/catalog']]);
    });

    it('should show "Property not found." when the request fails', async () => {
      const el = await render('/catalog/havenwood/h1', { property: throwError(() => new Error('down')) });
      expect(text(el)).toContain('Property not found.');
    });

    it('should redirect unknown orgs to the catalog without loading', async () => {
      await render('/catalog/not-an-org/h1');
      expect(TestBed.inject(Router).url).toBe('/catalog');
      expect(theme.setOrg).not.toHaveBeenCalled();
      expect(api.getProperty).not.toHaveBeenCalled();
    });

    it('should reload when the route changes to another property', async () => {
      await render('/catalog/havenwood/h1');
      api.getProperty.mockReturnValue(of(villa));
      await harness.navigateByUrl('/catalog/palmetto-pearl/p1');
      await harness.fixture.whenStable();

      expect(api.getProperty).toHaveBeenLastCalledWith('p1');
      expect(theme.setOrg).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(text((harness.routeNativeElement as HTMLElement).querySelector('h1'))).toBe('Emerald Dune Villa');
    });
  });

  describe('details', () => {
    it('should render name, location, image and summary', async () => {
      const el = await render('/catalog/havenwood/h1');
      expect(text(el.querySelector('h1'))).toBe('412 Oakridge Trail');
      expect(text(el)).toContain('Alpharetta, GA');
      expect(text(el)).toContain('Fenced yard near the greenway.');
      expect(el.querySelector('img')?.getAttribute('src')).toBe('https://img.test/h1.webp');
      expect(el.querySelector('img')?.getAttribute('alt')).toBe('412 Oakridge Trail');
    });

    it('should render the overview card with the rate and room facts', async () => {
      const el = await render('/catalog/havenwood/h1');
      expect(text(el.querySelector('.tpma-card-title'))).toBe('Overview');
      expect(text(el.querySelector('.tpma-card-subtitle'))).toBe('$2,450 / mo');
      const facts = Array.from(el.querySelectorAll('dl > div')).map((d) => [text(d.querySelector('dt')), text(d.querySelector('dd'))]);
      expect(facts).toEqual([
        ['Bedrooms', '4'],
        ['Bathrooms', '2.5'],
        ['Size', '2200 sq ft'],
      ]);
    });

    it('should badge the type and availability', async () => {
      const el = await render('/catalog/havenwood/h1');
      expect(Array.from(el.querySelectorAll('.tpma-badge')).map(text)).toEqual(['Single-Family', 'Available']);
    });

    it.each([
      ['havenwood', 'Leased'],
      ['palmetto-pearl', 'Booked'],
    ] as const)('should badge unavailable %s properties as %s', async (org, label) => {
      const el = await render(`/catalog/${org}/x`, { property: { ...home, org, available: false } });
      expect(text(el.querySelectorAll('.tpma-badge')[1])).toBe(label);
    });

    it.each([
      ['havenwood', 'Back to Havenwood'],
      ['palmetto-pearl', 'Back to Palmetto & Pearl'],
    ] as const)('should link %s back to its portfolio', async (org, label) => {
      const el = await render(`/catalog/${org}/x`, { property: { ...home, org } });
      expect(links(el)[0]).toEqual([`← ${label}`, `/catalog/${org}`]);
    });
  });

  describe('actions', () => {
    it('should offer Book Stay for nightly rentals', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa });
      expect(links(el)).toContainEqual(['Book Stay', '/book/p1']);
      expect(button(el)).toBeNull();
    });

    it('should offer an enabled Inquire About Lease for available monthly homes', async () => {
      const el = await render('/catalog/havenwood/h1');
      expect(text(button(el))).toBe('Inquire About Lease');
      expect(button(el)?.disabled).toBe(false);
      expect(links(el).map(([label]) => label)).not.toContain('Book Stay');
    });

    it('should disable Inquire About Lease for leased homes', async () => {
      const el = await render('/catalog/havenwood/h1', { property: { ...home, available: false } });
      expect(button(el)?.disabled).toBe(true);
    });

    it('should link residents with lease:read to My Lease on havenwood homes', async () => {
      const el = await render('/catalog/havenwood/h1', { entitlements: ['lease:read'] });
      expect(auth.hasEntitlement).toHaveBeenCalledWith('lease:read');
      expect(links(el)).toContainEqual(['Go to My Lease', '/account/lease']);
    });

    it('should not show My Lease without lease:read', async () => {
      const el = await render('/catalog/havenwood/h1');
      expect(links(el).map(([label]) => label)).not.toContain('Go to My Lease');
    });

    it('should not show My Lease on palmetto-pearl properties', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa, entitlements: ['lease:read'] });
      expect(links(el).map(([label]) => label)).not.toContain('Go to My Lease');
    });
  });

  describe('bookings.short_term flag', () => {
    const PAUSED = 'Short-term bookings are currently paused.';
    const off = { 'bookings.short_term': false };

    it('should read the flag with a fallback of true', async () => {
      await render('/catalog/palmetto-pearl/p1', { property: villa });
      expect(flags.isEnabled).toHaveBeenCalledWith('bookings.short_term', true);
    });

    it('should offer Book Stay when the flag has not loaded yet', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa, flags: {} });
      expect(links(el)).toContainEqual(['Book Stay', '/book/p1']);
      expect(text(el)).not.toContain(PAUSED);
    });

    it('should offer Book Stay when the flag is on', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', {
        property: villa,
        flags: { 'bookings.short_term': true },
      });
      expect(links(el)).toContainEqual(['Book Stay', '/book/p1']);
    });

    it('should replace Book Stay with a paused notice when the flag is off', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa, flags: off });
      expect(links(el).map(([label]) => label)).not.toContain('Book Stay');
      expect(text(el)).toContain(PAUSED);
      expect(button(el)).toBeNull();
    });

    it('should not affect monthly homes', async () => {
      const el = await render('/catalog/havenwood/h1', { flags: off });
      expect(text(button(el))).toBe('Inquire About Lease');
      expect(text(el)).not.toContain(PAUSED);
    });

    it('should still link residents to My Lease when the flag is off', async () => {
      const el = await render('/catalog/havenwood/h1', { entitlements: ['lease:read'], flags: off });
      expect(links(el)).toContainEqual(['Go to My Lease', '/account/lease']);
    });

    it('should update live when the flag changes', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa });

      enabledFlags.set(off);
      await harness.fixture.whenStable();
      expect(text(el)).toContain(PAUSED);
      expect(links(el).map(([label]) => label)).not.toContain('Book Stay');

      enabledFlags.set({ 'bookings.short_term': true });
      await harness.fixture.whenStable();
      expect(links(el)).toContainEqual(['Book Stay', '/book/p1']);
      expect(text(el)).not.toContain(PAUSED);
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations on a monthly home with every action shown', async () => {
      const el = await render('/catalog/havenwood/h1', { entitlements: ['lease:read'] });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations on a nightly rental', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', { property: villa });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations when short-term bookings are paused', async () => {
      const el = await render('/catalog/palmetto-pearl/p1', {
        property: villa,
        flags: { 'bookings.short_term': false },
      });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations on the not-found state', async () => {
      const el = await render('/catalog/havenwood/missing', { property: null });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
