import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import axe from 'axe-core';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OrgThemeService } from '@tpma/ui';
import { CatalogLanding } from './catalog-landing';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

describe('CatalogLanding', () => {
  let fixture: ComponentFixture<CatalogLanding>;
  let el: HTMLElement;
  let theme: { setOrg: ReturnType<typeof vi.fn> };

  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const portfolio = (org: string) => el.querySelector(`article[data-org="${org}"]`) as HTMLElement;

  beforeEach(async () => {
    theme = { setOrg: vi.fn() };

    TestBed.configureTestingModule({
      imports: [CatalogLanding],
      providers: [
        provideRouter([]),
        { provide: OrgThemeService, useValue: theme },
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: 'http://api.test/graphql', imageBaseUrl: 'https://img.test' } },
      ],
    });

    fixture = TestBed.createComponent(CatalogLanding);
    await fixture.whenStable();
    el = fixture.nativeElement;
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should clear the org theme on init', () => {
    expect(theme.setOrg).toHaveBeenCalledWith(null);
  });

  it('should render the page heading', () => {
    expect(text(el.querySelector('h1'))).toBe('The Property Management App');
  });

  it('should render a card per portfolio, Palmetto & Pearl first', () => {
    expect(Array.from(el.querySelectorAll('.tpma-image-card-title')).map(text)).toEqual(['Palmetto & Pearl', 'Havenwood']);
  });

  it('should describe each portfolio', () => {
    expect(text(portfolio('palmetto-pearl'))).toContain('Gulf Coast vacation rentals');
    expect(text(portfolio('palmetto-pearl').querySelector('.tpma-badge'))).toBe('Vacation Rentals');
    expect(text(portfolio('havenwood'))).toContain('Single-family homes for long-term lease');
    expect(text(portfolio('havenwood').querySelector('.tpma-badge'))).toBe('Single-Family Homes');
  });

  it('should build the panoramic image URLs from the configured image base', () => {
    const bg = (org: string) =>
      (portfolio(org).querySelector('.tpma-image-card-bg') as HTMLElement).style.backgroundImage;
    expect(bg('palmetto-pearl')).toContain('https://img.test/palmetto-pearl/panoramic-01.webp');
    expect(bg('havenwood')).toContain('https://img.test/havenwood/panoramic-01.webp');
  });

  it('should link each portfolio to its catalog route', () => {
    const links = Array.from(el.querySelectorAll('a[tpmaButton]'));
    expect(links.map(text)).toEqual(['Browse Palmetto & Pearl', 'Browse Havenwood']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/catalog/palmetto-pearl', '/catalog/havenwood']);
  });

  it('should have no axe violations', async () => {
    expect(await a11yViolations(el)).toEqual([]);
  });
});
