import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal, Type, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService, authGuard } from '@tpma/auth';
import { Observable, of } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { AccountLookup } from './account-lookup/account-lookup';
import { appRoutes } from './app.routes';
import { Flags } from './flags/flags';
import { Maintenance } from './maintenance/maintenance';
import { OpsHome } from './ops-home/ops-home';
import { Reports } from './reports/reports';

// The remote has no /forbidden route of its own; the host provides it.
@Component({ selector: 'tpma-forbidden-stub', template: 'forbidden stub' })
class ForbiddenStub {}

const cases: [url: string, path: string, component: Type<unknown>, entitlement: string, text: string][] = [
  ['/', '', OpsHome, 'property:read', 'Operations Inventory'],
  // Both the manager and employee headings contain 'Service Assignments'.
  ['/maintenance', 'maintenance', Maintenance, 'maintenance:read', 'Service Assignments'],
  ['/reports', 'reports', Reports, 'reports:read', 'Operations Reports'],
  ['/flags', 'flags', Flags, 'flags:manage', 'Feature Flags'],
  ['/accounts', 'accounts', AccountLookup, 'account:read', 'Customer Accounts'],
];

describe('appRoutes', () => {
  describe('config', () => {
    it('should declare exactly the ops-home, maintenance, reports, flags and accounts routes', () => {
      expect(appRoutes.map((r) => r.path)).toEqual(['', 'maintenance', 'reports', 'flags', 'accounts']);
    });

    it.each(cases)('should map %s to its component', (_url, path, component) => {
      expect(appRoutes.find((r) => r.path === path)?.component).toBe(component);
    });

    it.each(cases)('should guard %s with authGuard first, then an entitlement guard', (_url, path) => {
      const guards = appRoutes.find((r) => r.path === path)?.canActivate ?? [];
      expect(guards).toHaveLength(2);
      expect(guards[0]).toBe(authGuard);
      expect(guards[1]).toEqual(expect.any(Function));
    });
  });

  describe('navigation', () => {
    let isAuthenticated: WritableSignal<boolean>;
    let entitlements: ReadonlySet<string>;
    let auth: {
      isAuthenticated: WritableSignal<boolean>;
      login: ReturnType<typeof vi.fn>;
      entitlementsReady: () => Observable<ReadonlySet<string>>;
      hasEntitlement: (e: string) => boolean;
    };

    const signIn = (...granted: string[]) => {
      isAuthenticated.set(true);
      entitlements = new Set(granted);
    };
    const url = () => TestBed.inject(Router).url;

    beforeEach(() => {
      isAuthenticated = signal(false);
      entitlements = new Set();
      auth = {
        isAuthenticated,
        login: vi.fn(),
        entitlementsReady: () => of(entitlements),
        // Maintenance reads hasEntitlement('maintenance:manage') to pick its view.
        hasEntitlement: (e: string) => entitlements.has(e) || entitlements.has('*'),
      };
      TestBed.configureTestingModule({
        providers: [
          provideRouter([...appRoutes, { path: 'forbidden', component: ForbiddenStub }]),
          { provide: AuthService, useValue: auth },
          // OpsHome and Reports call tpma-api on init; FeatureFlagsService (used by Flags) injects HttpClient.
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: 'http://api.test/graphql', imageBaseUrl: 'http://api.test/images' } },
        ],
      });
    });

    describe.each(cases)('%s', (target, _path, component, entitlement, text) => {
      it(`should render with ${entitlement}`, async () => {
        signIn(entitlement);
        const harness = await RouterTestingHarness.create();

        const page = await harness.navigateByUrl(target, component);

        expect(page).toBeInstanceOf(component);
        expect(harness.routeNativeElement?.textContent).toContain(text);
        expect(auth.login).not.toHaveBeenCalled();
      });

      it('should render with the wildcard entitlement', async () => {
        signIn('*');
        const harness = await RouterTestingHarness.create();

        await harness.navigateByUrl(target, component);

        expect(url()).toBe(target);
      });

      it(`should redirect to /forbidden without ${entitlement}`, async () => {
        signIn(...cases.map((c) => c[3]).filter((e) => e !== entitlement));
        const harness = await RouterTestingHarness.create();

        await harness.navigateByUrl(target);

        expect(url()).toBe('/forbidden');
        expect(harness.routeNativeElement?.textContent).toContain('forbidden stub');
        expect(auth.login).not.toHaveBeenCalled();
      });

      it('should block and start login when signed out', async () => {
        const harness = await RouterTestingHarness.create();

        await harness.navigateByUrl(target);

        expect(auth.login).toHaveBeenCalledTimes(1);
        expect(harness.routeNativeElement?.textContent ?? '').not.toContain(text);
      });

      it('should start login rather than redirect when signed out, even with the entitlement', async () => {
        entitlements = new Set([entitlement]);
        const harness = await RouterTestingHarness.create();

        await harness.navigateByUrl(target);

        expect(auth.login).toHaveBeenCalledTimes(1);
        expect(url()).not.toBe('/forbidden');
        expect(harness.routeNativeElement?.textContent ?? '').not.toContain(text);
      });
    });

    it('should not match unknown paths', async () => {
      signIn('*');
      const harness = await RouterTestingHarness.create();

      await expect(harness.navigateByUrl('/nope')).rejects.toThrow(/Cannot match any routes/);
    });
  });
});
