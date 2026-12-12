import { Route } from '@angular/router';
import { CatalogHome } from './catalog-home/catalog-home';
import { authGuard, entitlementGuard } from '@tpma/auth'
import { Lease } from './lease/lease'
import { Statements } from './statements/statements'
import { CatalogLanding } from "./catalog-landing/catalog-landing";

export const appRoutes: Route[] = [
  { path: '', component: CatalogLanding },
  { path: 'lease', component: Lease, canActivate: [authGuard, entitlementGuard('lease:read')] },
  { path: 'statements', component: Statements, canActivate: [authGuard, entitlementGuard('statement:read')] },
  { path: ':org', component: CatalogHome },
];
