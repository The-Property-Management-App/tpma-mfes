import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { OrgThemeService } from '@tpma/ui';
import { CatalogHome } from './catalog-home';

describe('CatalogHome', () => {
  let paramMap$: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let theme: { setOrg: ReturnType<typeof vi.fn> };
  let navigateByUrl: ReturnType<typeof vi.spyOn>;

  async function render(org: string | null) {
    paramMap$ = new BehaviorSubject(convertToParamMap(org === null ? {} : { org }));
    theme = { setOrg: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [CatalogHome],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$ } },
        { provide: OrgThemeService, useValue: theme },
      ],
    }).compileComponents();

    navigateByUrl = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CatalogHome);
    await fixture.whenStable();
    return fixture;
  }

  const cardTitles = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.tpma-card-title')).map((t) => t.textContent?.trim());

  describe('with the havenwood org', () => {
    it('should create', async () => {
      const fixture = await render('havenwood');
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should apply the havenwood theme and not redirect', async () => {
      await render('havenwood');
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
      expect(navigateByUrl).not.toHaveBeenCalled();
    });

    it('should render the havenwood heading and subtitle', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      expect(el.querySelector('h1')?.textContent).toContain('Havenwood');
      expect(el.textContent).toContain('Single-family homes available for lease');
    });

    it('should only list havenwood properties', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      expect(cardTitles(el)).toEqual(['412 Oakridge Trail', '118 Maple Hollow Ct']);
    });

    it('should show an Inquire button for single-family homes', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim());
      expect(labels).toEqual(['Inquire', 'Inquire']);
    });

    it('should mark unavailable listings as Leased with a disabled button', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      const cards = Array.from(el.querySelectorAll('tpma-card'));
      const leased = cards.find((c) => c.textContent?.includes('118 Maple Hollow Ct')) as HTMLElement;
      const available = cards.find((c) => c.textContent?.includes('412 Oakridge Trail')) as HTMLElement;

      expect(leased.textContent).toContain('Leased');
      expect(leased.querySelector('button')?.disabled).toBe(true);
      expect(available.textContent).toContain('Available');
      expect(available.querySelector('button')?.disabled).toBe(false);
    });

    it('should render rate and bed/bath details', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      expect(el.textContent).toContain('$2,450 / mo');
      expect(el.textContent).toContain('4 bd · 2.5 ba');
    });

    it('should link back to all portfolios', async () => {
      const el: HTMLElement = (await render('havenwood')).nativeElement;
      expect(el.querySelector('a')?.getAttribute('href')).toBe('/catalog');
    });
  });

  describe('with the palmetto-pearl org', () => {
    it('should apply the palmetto-pearl theme', async () => {
      await render('palmetto-pearl');
      expect(theme.setOrg).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should render the palmetto-pearl heading', async () => {
      const el: HTMLElement = (await render('palmetto-pearl')).nativeElement;
      expect(el.querySelector('h1')?.textContent).toContain('Palmetto & Pearl');
      expect(el.textContent).toContain('Gulf Coast vacation rentals');
    });

    it('should only list palmetto-pearl properties with Request Stay buttons', async () => {
      const el: HTMLElement = (await render('palmetto-pearl')).nativeElement;
      expect(cardTitles(el)).toEqual(['Emerald Dune Villa', 'Gulf Breeze Cottage']);
      const labels = Array.from(el.querySelectorAll('button')).map((b) => b.textContent?.trim());
      expect(labels).toEqual(['Request Stay', 'Request Stay']);
    });
  });

  describe('with an unknown org', () => {
    it('should redirect to the catalog landing and not set a theme', async () => {
      await render('not-a-real-org');
      expect(navigateByUrl).toHaveBeenCalledWith('/catalog');
      expect(theme.setOrg).not.toHaveBeenCalled();
    });

    it('should render no listings', async () => {
      const el: HTMLElement = (await render('not-a-real-org')).nativeElement;
      expect(el.querySelectorAll('tpma-card').length).toBe(0);
    });
  });

  describe('with no org param', () => {
    it('should redirect to the catalog landing', async () => {
      await render(null);
      expect(navigateByUrl).toHaveBeenCalledWith('/catalog');
    });
  });

  it('should react to route param changes', async () => {
    const fixture = await render('havenwood');
    paramMap$.next(convertToParamMap({ org: 'palmetto-pearl' }));
    await fixture.whenStable();

    expect(theme.setOrg).toHaveBeenLastCalledWith('palmetto-pearl');
    expect(cardTitles(fixture.nativeElement)).toEqual(['Emerald Dune Villa', 'Gulf Breeze Cottage']);
  });
});
