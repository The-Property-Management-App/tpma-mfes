import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrgThemeService } from '@tpma/ui';
import { CatalogLanding } from './catalog-landing';

describe('CatalogLanding', () => {
  let fixture: ComponentFixture<CatalogLanding>;
  let theme: { setOrg: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    theme = { setOrg: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [CatalogLanding],
      providers: [provideRouter([]), { provide: OrgThemeService, useValue: theme }],
    }).compileComponents();

    fixture = TestBed.createComponent(CatalogLanding);
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should clear the org theme on init', () => {
    expect(theme.setOrg).toHaveBeenCalledWith(null);
  });

  it('should render the page heading', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('h1')?.textContent).toContain('The Property Management App');
  });

  it('should render a card for each portfolio', () => {
    const el: HTMLElement = fixture.nativeElement;
    const titles = Array.from(el.querySelectorAll('.tpma-card-title')).map((t) => t.textContent?.trim());
    expect(titles).toEqual(['Havenwood', 'Palmetto & Pearl']);
  });

  it('should link each portfolio to its catalog route', () => {
    const el: HTMLElement = fixture.nativeElement;
    const hrefs = Array.from(el.querySelectorAll('a[tpmaButton]')).map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/catalog/havenwood', '/catalog/palmetto-pearl']);
  });
});
