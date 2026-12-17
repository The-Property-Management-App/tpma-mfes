import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OrgThemeService } from '@tpma/ui';
import { appRoutes } from './app.routes';
import { CatalogApiService } from './catalog-api.service';
import { CatalogHome } from './catalog-home/catalog-home';
import { CatalogLanding } from './catalog-landing/catalog-landing';
import { CatalogShell } from './catalog-shell';
import { PropertyDetail } from './property-detail/property-detail';

describe('appRoutes', () => {
  const shell = appRoutes[0];
  const child = (path: string) => shell.children?.find((r) => r.path === path);

  it('should wrap every catalog page in CatalogShell', () => {
    expect(appRoutes).toHaveLength(1);
    expect(shell.path).toBe('');
    expect(shell.component).toBe(CatalogShell);
  });

  it('should map the child paths to their pages', () => {
    expect(child('')?.component).toBe(CatalogLanding);
    expect(child(':org')?.component).toBe(CatalogHome);
    expect(child(':org/:id')?.component).toBe(PropertyDetail);
  });

  it('should leave the public catalog unguarded', () => {
    for (const r of [shell, ...(shell.children ?? [])]) {
      expect(r.canActivate).toBeUndefined();
    }
  });

  describe('navigation', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [
          provideRouter(appRoutes),
          { provide: OrgThemeService, useValue: { setOrg: vi.fn() } },
          { provide: CatalogApiService, useValue: { getProperties: vi.fn(() => of([])) } },
          { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: 'http://api.test/graphql', imageBaseUrl: 'https://img.test' } },
        ],
      });
    });

    it('should render CatalogLanding inside the shell at the root path', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/', CatalogShell);
      await harness.fixture.whenStable();

      const page = harness.fixture.debugElement.query(By.directive(CatalogLanding));
      expect(page).not.toBeNull();
      expect(page.nativeElement.textContent).toContain('The Property Management App');
    });

    it('should render CatalogHome for an org slug', async () => {
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/havenwood', CatalogShell);
      await harness.fixture.whenStable();

      const page = harness.fixture.debugElement.query(By.directive(CatalogHome));
      expect(page).not.toBeNull();
      expect(page.nativeElement.querySelector('h1')?.textContent).toContain('Havenwood');
    });
  });
});

describe('CatalogShell', () => {
  it('should render a router outlet', async () => {
    TestBed.configureTestingModule({ imports: [CatalogShell], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CatalogShell);
    await fixture.whenStable();
    expect(fixture.debugElement.query(By.directive(RouterOutlet))).not.toBeNull();
  });
});
