import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CanActivateFn, provideRouter, Router, UrlTree } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { firstValueFrom, isObservable, of } from 'rxjs';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService } from '@tpma/ui';
import { appConfig } from './app.config';
import { appRoutes } from './app.routes';
import { LeaseApiService } from './lease-api.service';
import { Lease } from './lease/lease';
import { AccountShell } from './shell/account-shell';
import { StatementApiService } from './statement-api.service';
import { Statements } from './statements/statements';
import { StayApiService } from './stay-api.service';
import { Stays } from './stays/stays';

describe('appRoutes', () => {
  const shell = appRoutes[0];
  const child = (path: string) => shell.children?.find((r) => r.path === path);

  it('should wrap every account page in AccountShell', () => {
    expect(appRoutes).toHaveLength(1);
    expect(shell.path).toBe('');
    expect(shell.component).toBe(AccountShell);
  });

  it('should map each page to its component', () => {
    expect(child('lease')?.component).toBe(Lease);
    expect(child('stays')?.component).toBe(Stays);
    expect(child('statements')?.component).toBe(Statements);
  });

  it('should only match the empty child path exactly', () => {
    expect(child('')?.pathMatch).toBe('full');
  });

  describe('auth stubbed', () => {
    let auth: {
      consumeReturnUrl: ReturnType<typeof vi.fn>;
      entitlementsReady: ReturnType<typeof vi.fn>;
      hasEntitlement: ReturnType<typeof vi.fn>;
      entitlements: ReturnType<typeof signal<ReadonlySet<string>>>;
    };

    function setup(granted: string[], returnUrl: string | null = null) {
      const set = new Set(granted);
      auth = {
        consumeReturnUrl: vi.fn(() => returnUrl),
        entitlementsReady: vi.fn(() => of(set)),
        hasEntitlement: vi.fn((e: string) => set.has('*') || set.has(e)),
        entitlements: signal<ReadonlySet<string>>(set),
      };
      TestBed.configureTestingModule({
        providers: [
          provideRouter([
            { path: 'account', children: appRoutes },
            { path: 'catalog', children: [] },
            { path: 'forbidden', children: [] },
            { path: 'somewhere/else', children: [] },
          ]),
          { provide: AuthService, useValue: auth },
          { provide: OrgThemeService, useValue: { setOrg: vi.fn() } },
          { provide: FeatureFlagsService, useValue: { isEnabled: vi.fn(() => false) } },
          { provide: LeaseApiService, useValue: { getMyLeases: () => of([]) } },
          { provide: StayApiService, useValue: { getMyStays: () => of([]) } },
          {
            provide: StatementApiService,
            useValue: { getOwnerStatements: () => of({ organizations: [], properties: [], statements: [] }) },
          },
        ],
      });
    }

    async function runGuard(guard: CanActivateFn) {
      const result = TestBed.runInInjectionContext(() => guard({} as never, {} as never));
      return isObservable(result) ? firstValueFrom(result) : result;
    }

    const serialize = (result: unknown) => TestBed.inject(Router).serializeUrl(result as UrlTree);
    const landingGuard = () => (child('')?.canActivate as CanActivateFn[])[0];

    describe('landing redirect (empty path)', () => {
      it.each([
        [['lease:read', 'reservation:read', 'statement:read'], '/account/lease'],
        [['reservation:read', 'statement:read'], '/account/stays'],
        [['statement:read'], '/account/statements'],
        [['*'], '/account/lease'],
      ])('should send %j to %s', async (granted, expected) => {
        setup(granted);
        const result = await runGuard(landingGuard());
        expect(result).toBeInstanceOf(UrlTree);
        expect(serialize(result)).toBe(expected);
      });

      it('should send users without any account entitlement to the catalog', async () => {
        setup(['catalog:read']);
        expect(serialize(await runGuard(landingGuard()))).toBe('/catalog');
      });

      it('should prefer a pending return URL over entitlements', async () => {
        setup(['lease:read'], '/somewhere/else?x=1');
        const result = await runGuard(landingGuard());
        expect(serialize(result)).toBe('/somewhere/else?x=1');
        expect(auth.entitlementsReady).not.toHaveBeenCalled();
      });

      it('should redirect /account through the router', async () => {
        setup(['statement:read']);
        const harness = await RouterTestingHarness.create();
        await harness.navigateByUrl('/account', AccountShell);
        await harness.fixture.whenStable();
        expect(TestBed.inject(Router).url).toBe('/account/statements');
        expect(harness.fixture.debugElement.query(By.directive(Statements))).not.toBeNull();
      });
    });

    describe.each([
      ['lease', 'lease:read'],
      ['stays', 'reservation:read'],
      ['statements', 'statement:read'],
    ])('%s guard', (path, entitlement) => {
      const guard = () => (child(path)?.canActivate as CanActivateFn[])[0];

      it('should have exactly one entitlement guard', () => {
        expect(child(path)?.canActivate).toHaveLength(1);
      });

      it(`should allow access with ${entitlement}`, async () => {
        setup([entitlement]);
        expect(await runGuard(guard())).toBe(true);
      });

      it('should allow access with the * wildcard', async () => {
        setup(['*']);
        expect(await runGuard(guard())).toBe(true);
      });

      it(`should redirect to /forbidden without ${entitlement}`, async () => {
        setup(['something:else']);
        expect(serialize(await runGuard(guard()))).toBe('/forbidden');
      });
    });
  });
});

describe('appConfig', () => {
  it('should register the app routes with the router', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    expect(TestBed.inject(Router).config).toEqual(appRoutes);
  });
});
