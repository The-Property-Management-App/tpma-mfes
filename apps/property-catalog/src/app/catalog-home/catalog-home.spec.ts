import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { OrgThemeService } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';
import { CatalogHome } from './catalog-home';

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

function listing(id: string, overrides: Partial<PropertyListing> = {}): PropertyListing {
  return {
    id,
    org: 'havenwood',
    name: `Home ${id}`,
    location: 'Alpharetta, GA',
    type: 'Single-Family',
    rateLabel: '$2,000 / mo',
    beds: 3,
    baths: 2,
    sqft: 1800,
    available: true,
    imageUrl: `https://img.test/${id}.webp`,
    summary: 'A nice home.',
    ratePeriod: 'MONTH',
    ...overrides,
  };
}

describe('CatalogHome', () => {
  const havenwood = [
    listing('h1', { name: '412 Oakridge Trail', location: 'Alpharetta, GA', beds: 4, baths: 2.5, sqft: 2200, rateLabel: '$2,450 / mo', summary: 'Fenced yard near the greenway.' }),
    listing('h2', { name: '118 Maple Hollow Ct', location: 'Canton, GA', beds: 3, available: false, summary: 'Quiet cul-de-sac.' }),
    listing('h3', { name: '9 Birch Lane', location: 'Woodstock, GA', beds: 2, summary: 'Walk to downtown.' }),
  ];
  const palmetto = [
    listing('p1', { org: 'palmetto-pearl', name: 'Emerald Dune Villa', available: false, ratePeriod: 'NIGHT' }),
    listing('p2', { org: 'palmetto-pearl', name: 'Gulf Breeze Cottage', ratePeriod: 'NIGHT' }),
  ];

  let api: { getProperties: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let harness: RouterTestingHarness;

  async function render(url: string, data: Record<string, PropertyListing[] | Observable<PropertyListing[]>> = {}) {
    const byOrg: Record<string, PropertyListing[] | Observable<PropertyListing[]>> = {
      havenwood,
      'palmetto-pearl': palmetto,
      ...data,
    };
    api = {
      getProperties: vi.fn((org: string) => {
        const d = byOrg[org] ?? [];
        return d instanceof Observable ? d : of(d);
      }),
    };
    theme = { setOrg: vi.fn() };

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          {
            path: 'catalog',
            children: [
              { path: '', component: Stub },
              { path: ':org', component: CatalogHome },
              { path: ':org/:id', component: Stub },
            ],
          },
        ]),
        { provide: CatalogApiService, useValue: api },
        { provide: OrgThemeService, useValue: theme },
      ],
    });

    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
    return harness.routeNativeElement as HTMLElement;
  }

  const stable = () => harness.fixture.whenStable();
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const titles = (el: HTMLElement) => Array.from(el.querySelectorAll('article h2')).map(text);
  const buttonByText = (el: HTMLElement, label: RegExp) =>
    Array.from(el.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''));
  const search = (el: HTMLElement) => el.querySelector<HTMLInputElement>('input[type="search"]')!;
  const select = (el: HTMLElement, label: string) => el.querySelector<HTMLSelectElement>(`select[aria-label="${label}"]`)!;

  async function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await stable();
  }

  async function choose(sel: HTMLSelectElement, value: string) {
    sel.value = value;
    sel.dispatchEvent(new Event('change'));
    await stable();
  }

  describe('loading', () => {
    it('should apply the org theme and fetch that org’s listings', async () => {
      await render('/catalog/havenwood');
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
      expect(api.getProperties).toHaveBeenCalledWith('havenwood');
    });

    it('should show a loading message until listings arrive', async () => {
      const pending = new Subject<PropertyListing[]>();
      const el = await render('/catalog/havenwood', { havenwood: pending });
      expect(text(el)).toContain('Loading properties...');

      pending.next(havenwood);
      await stable();
      expect(text(el)).not.toContain('Loading properties...');
      expect(titles(el)).toHaveLength(3);
    });

    it('should stop loading and show no listings when the request fails', async () => {
      const el = await render('/catalog/havenwood', { havenwood: throwError(() => new Error('down')) });
      expect(text(el)).not.toContain('Loading properties...');
      expect(text(el)).toContain('Showing 0 of 0 properties');
    });
  });

  describe('org header', () => {
    it('should render the havenwood heading and subtitle', async () => {
      const el = await render('/catalog/havenwood');
      expect(text(el.querySelector('h1'))).toBe('Havenwood');
      expect(text(el)).toContain('Single-family homes available for lease');
    });

    it('should render the palmetto-pearl heading and subtitle', async () => {
      const el = await render('/catalog/palmetto-pearl');
      expect(text(el.querySelector('h1'))).toBe('Palmetto & Pearl');
      expect(text(el)).toContain('Gulf Coast vacation rentals');
    });

    it('should label the unavailable filter by org', async () => {
      const lease = await render('/catalog/havenwood');
      expect(text(select(lease, 'Availability').options[2])).toBe('Leased');
      TestBed.resetTestingModule();
      const stay = await render('/catalog/palmetto-pearl');
      expect(text(select(stay, 'Availability').options[2])).toBe('Booked');
    });
  });

  describe('listing cards', () => {
    it('should render a card per listing with location, rate and size', async () => {
      const el = await render('/catalog/havenwood');
      expect(titles(el)).toEqual(['412 Oakridge Trail', '118 Maple Hollow Ct', '9 Birch Lane']);
      const first = el.querySelector('article')!;
      expect(text(first)).toContain('Alpharetta, GA');
      expect(text(first)).toContain('$2,450 / mo');
      expect(text(first)).toContain('4 bd · 2.5 ba · 2200 sq ft');
      expect(first.querySelector('img')?.getAttribute('alt')).toBe('412 Oakridge Trail');
    });

    it('should badge havenwood homes as Available or Leased', async () => {
      const el = await render('/catalog/havenwood');
      expect(Array.from(el.querySelectorAll('.tpma-badge')).map(text)).toEqual(['Available', 'Leased', 'Available']);
      expect(el.querySelectorAll('.tpma-badge')[1].getAttribute('data-variant')).toBe('neutral');
    });

    it('should badge unavailable palmetto-pearl rentals as Booked', async () => {
      const el = await render('/catalog/palmetto-pearl');
      expect(Array.from(el.querySelectorAll('.tpma-badge')).map(text)).toEqual(['Booked', 'Available']);
    });

    it('should link the image and View Details to the property page', async () => {
      const el = await render('/catalog/havenwood');
      const hrefs = Array.from(el.querySelector('article')!.querySelectorAll('a')).map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(['/catalog/havenwood/h1', '/catalog/havenwood/h1']);
    });

    it('should navigate to the property when View Details is clicked', async () => {
      const el = await render('/catalog/havenwood');
      const details = Array.from(el.querySelectorAll<HTMLAnchorElement>('a[tpmaButton]')).find((a) => text(a) === 'View Details');
      details?.click();
      await stable();
      expect(TestBed.inject(Router).url).toBe('/catalog/havenwood/h1');
    });
  });

  describe('filters', () => {
    it('should not show Clear until a filter is active', async () => {
      const el = await render('/catalog/havenwood');
      expect(buttonByText(el, /^\s*Clear\s*$/)).toBeUndefined();
      await type(search(el), 'oak');
      expect(buttonByText(el, /^\s*Clear\s*$/)).toBeDefined();
    });

    it('should search name, location and summary case-insensitively', async () => {
      const el = await render('/catalog/havenwood');
      await type(search(el), 'OAKRIDGE');
      expect(titles(el)).toEqual(['412 Oakridge Trail']);
      await type(search(el), 'canton');
      expect(titles(el)).toEqual(['118 Maple Hollow Ct']);
      await type(search(el), 'downtown');
      expect(titles(el)).toEqual(['9 Birch Lane']);
    });

    it('should ignore surrounding whitespace in the search', async () => {
      const el = await render('/catalog/havenwood');
      await type(search(el), '   ');
      expect(titles(el)).toHaveLength(3);
      expect(buttonByText(el, /^\s*Clear\s*$/)).toBeUndefined();
    });

    it('should filter by availability', async () => {
      const el = await render('/catalog/havenwood');
      await choose(select(el, 'Availability'), 'available');
      expect(titles(el)).toEqual(['412 Oakridge Trail', '9 Birch Lane']);
      await choose(select(el, 'Availability'), 'unavailable');
      expect(titles(el)).toEqual(['118 Maple Hollow Ct']);
    });

    it('should filter by minimum bedrooms', async () => {
      const el = await render('/catalog/havenwood');
      await choose(select(el, 'Minimum bedrooms'), '3');
      expect(titles(el)).toEqual(['412 Oakridge Trail', '118 Maple Hollow Ct']);
      await choose(select(el, 'Minimum bedrooms'), '4');
      expect(titles(el)).toEqual(['412 Oakridge Trail']);
    });

    it('should combine filters', async () => {
      const el = await render('/catalog/havenwood');
      await choose(select(el, 'Minimum bedrooms'), '3');
      await choose(select(el, 'Availability'), 'available');
      expect(titles(el)).toEqual(['412 Oakridge Trail']);
    });

    it('should show an empty state with a reset button when nothing matches', async () => {
      const el = await render('/catalog/havenwood');
      await type(search(el), 'no such home');
      expect(text(el)).toContain('No properties match your current filters.');
      expect(text(el)).toContain('Showing 0 of 0 properties');

      buttonByText(el, /Reset Filters/)?.click();
      await stable();
      expect(titles(el)).toHaveLength(3);
      expect(search(el).value).toBe('');
    });

    it('should reset every filter when Clear is clicked', async () => {
      const el = await render('/catalog/havenwood');
      await type(search(el), 'GA');
      await choose(select(el, 'Availability'), 'available');
      await choose(select(el, 'Minimum bedrooms'), '4');
      expect(titles(el)).toEqual(['412 Oakridge Trail']);

      buttonByText(el, /^\s*Clear\s*$/)?.click();
      await stable();
      expect(titles(el)).toHaveLength(3);
      expect(search(el).value).toBe('');
      expect(select(el, 'Availability').value).toBe('all');
    });
  });

  describe('pagination', () => {
    const many = Array.from({ length: 27 }, (_, i) => listing(`m${i + 1}`, { name: `Home ${i + 1}` }));

    it('should show 12 listings at a time with a Show More button', async () => {
      const el = await render('/catalog/havenwood', { havenwood: many });
      expect(titles(el)).toHaveLength(12);
      expect(text(el)).toContain('Showing 12 of 27 properties');
      expect(text(buttonByText(el, /Show More/))).toBe('Show More (15 remaining)');
    });

    it('should reveal 12 more per click and hide the button at the end', async () => {
      const el = await render('/catalog/havenwood', { havenwood: many });
      buttonByText(el, /Show More/)?.click();
      await stable();
      expect(titles(el)).toHaveLength(24);
      expect(text(buttonByText(el, /Show More/))).toBe('Show More (3 remaining)');

      buttonByText(el, /Show More/)?.click();
      await stable();
      expect(titles(el)).toHaveLength(27);
      expect(buttonByText(el, /Show More/)).toBeUndefined();
    });

    it('should go back to the first page when a filter changes', async () => {
      const el = await render('/catalog/havenwood', { havenwood: many });
      buttonByText(el, /Show More/)?.click();
      await stable();
      await type(search(el), 'Home');
      expect(titles(el)).toHaveLength(12);
    });
  });

  describe('routing', () => {
    it('should redirect unknown orgs to the catalog landing without theming', async () => {
      await render('/catalog/not-a-real-org');
      expect(TestBed.inject(Router).url).toBe('/catalog');
      expect(theme.setOrg).not.toHaveBeenCalled();
      expect(api.getProperties).not.toHaveBeenCalled();
    });

    it('should re-theme, reset filters and reload when the org changes', async () => {
      const el = await render('/catalog/havenwood');
      await type(search(el), 'oak');

      await harness.navigateByUrl('/catalog/palmetto-pearl');
      await stable();
      const next = harness.routeNativeElement as HTMLElement;

      expect(theme.setOrg).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(api.getProperties).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(titles(next)).toEqual(['Emerald Dune Villa', 'Gulf Breeze Cottage']);
      expect(search(next).value).toBe('');
    });
  });

  // axe on jsdom is CPU-heavy; in CI it shares the runner with coverage and parallel Nx tasks.
  describe('accessibility (axe)', { timeout: 15_000 }, () => {
    it('should label the filter selects', async () => {
      const el = await render('/catalog/havenwood');
      expect(select(el, 'Availability')).not.toBeNull();
      expect(select(el, 'Minimum bedrooms')).not.toBeNull();
    });

    it('should have no violations with listings and Show More visible', async () => {
      const many = Array.from({ length: 13 }, (_, i) => listing(`m${i + 1}`));
      const el = await render('/catalog/havenwood', { havenwood: many });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations in the empty state', async () => {
      const el = await render('/catalog/havenwood', { havenwood: [] });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
