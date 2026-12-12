import { TestBed } from '@angular/core/testing';
import { CanActivateFn, provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { AuthService, authGuard } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { appRoutes } from './app.routes';
import { CatalogHome } from './catalog-home/catalog-home';
import { CatalogLanding } from './catalog-landing/catalog-landing';
import { Lease } from './lease/lease';
import { Statements } from './statements/statements';

describe('appRoutes', () => {
  const route = (path: string) => appRoutes.find((r) => r.path === path);

  it('should map the empty path to CatalogLanding', () => {
    expect(route('')?.component).toBe(CatalogLanding);
  });

  it('should map the :org path to CatalogHome', () => {
    expect(route(':org')?.component).toBe(CatalogHome);
  });

  it('should map lease and statements to their components', () => {
    expect(route('lease')?.component).toBe(Lease);
    expect(route('statements')?.component).toBe(Statements);
  });

  it('should leave the public routes unguarded', () => {
    expect(route('')?.canActivate).toBeUndefined();
    expect(route(':org')?.canActivate).toBeUndefined();
  });

  it('should declare static routes before the :org param route', () => {
    const paths = appRoutes.map((r) => r.path);
    expect(paths.indexOf(':org')).toBe(paths.length - 1);
  });

  describe.each([
    ['lease', 'lease:read'],
    ['statements', 'statement:read'],
  ])('%s guards', (path, entitlement) => {
    const guards = () => route(path)?.canActivate as CanActivateFn[];

    function runEntitlementGuard(granted: string[]) {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { entitlementsReady: () => of(new Set(granted)) } },
        ],
      });
      const result = TestBed.runInInjectionContext(() => guards()[1]({} as never, {} as never));
      return isObservable(result) ? firstValueFrom(result) : Promise.resolve(result);
    }

    it('should run authGuard first, then an entitlement guard', () => {
      expect(guards()).toHaveLength(2);
      expect(guards()[0]).toBe(authGuard);
    });

    it(`should allow access with the ${entitlement} entitlement`, async () => {
      expect(await runEntitlementGuard([entitlement])).toBe(true);
    });

    it(`should redirect to /forbidden without the ${entitlement} entitlement`, async () => {
      const result = await runEntitlementGuard(['something:else']);
      expect(result).toBeInstanceOf(UrlTree);
      expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/forbidden');
    });
  });

  describe('navigation', () => {
    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideRouter(appRoutes), { provide: OrgThemeService, useValue: { setOrg: vi.fn() } }],
      });
    });

    it('should render CatalogLanding at the root path', async () => {
      const harness = await RouterTestingHarness.create();
      const component = await harness.navigateByUrl('/', CatalogLanding);

      expect(component).toBeInstanceOf(CatalogLanding);
      expect(harness.routeNativeElement?.textContent).toContain('The Property Management App');
    });

    it('should render CatalogHome for an org slug', async () => {
      const harness = await RouterTestingHarness.create();
      const component = await harness.navigateByUrl('/havenwood', CatalogHome);

      expect(component).toBeInstanceOf(CatalogHome);
      expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Havenwood');
    });
  });
});
