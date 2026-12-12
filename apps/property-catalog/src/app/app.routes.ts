import { Route } from '@angular/router';
import { CatalogHome } from './catalog-home/catalog-home';
import { authGuard, entitlementGuard } from '@tpma/auth'
import { Lease } from './lease/lease'
import { Statements } from './statements/statements'

export const appRoutes: Route[] = [
  { path: '', component: CatalogHome },
  {
    path: 'lease',
    canActivate: [authGuard, entitlementGuard('lease:read')],
    component: Lease,
  },
  {
    path: 'statements',
    canActivate: [authGuard, entitlementGuard('statement:read')],
    component: Statements,
  },
];
