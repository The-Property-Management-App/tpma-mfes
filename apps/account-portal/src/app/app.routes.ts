import { CanActivateFn, Route, Router } from '@angular/router';
import {AuthService, entitlementGuard} from '@tpma/auth';
import { AccountShell } from './shell/account-shell';
import { Lease } from './lease/lease';
import { Stays } from './stays/stays';
import { Statements } from './statements/statements';
import { inject } from "@angular/core";
import  { map } from "rxjs";

const ACCOUNT_PAGES = [
  ['lease', 'lease:read'],
  ['stays', 'reservation:read'],
  ['statements', 'statement:read'],
] as const;

const firstAllowedPage: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const returnUrl = auth.consumeReturnUrl();
  if (returnUrl) {
    return router.parseUrl(returnUrl);
  }
  return auth.entitlementsReady().pipe(
    map((set) => {
      const hit = ACCOUNT_PAGES.find(([, e]) => set.has('*') || set.has(e));
      return router.createUrlTree(hit ? ['/account', hit[0]] : ['/catalog']);
    }),
  );
};

export const appRoutes: Route[] = [
  {
    path: '',
    component: AccountShell,
    children: [
      { path: '', pathMatch: 'full', children: [], canActivate: [firstAllowedPage] },
      { path: 'stays', component: Stays, canActivate: [entitlementGuard('reservation:read')] },
      { path: 'lease', component: Lease, canActivate: [entitlementGuard('lease:read')] },
      { path: 'statements', component: Statements, canActivate: [entitlementGuard('statement:read')] }
    ]
  },
];
