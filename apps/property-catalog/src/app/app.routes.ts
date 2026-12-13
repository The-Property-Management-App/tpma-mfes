import { Route } from '@angular/router';
import { CatalogHome } from './catalog-home/catalog-home';
import { authGuard, entitlementGuard } from '@tpma/auth'
import { CatalogShell } from "./catalog-shell";
import { Lease } from './lease/lease'
import { Statements } from './statements/statements'
import { CatalogLanding } from "./catalog-landing/catalog-landing";
import { PropertyDetail } from './property-detail/property-detail'
import { Stays } from "./stays/stays";

export const appRoutes: Route[] = [
  {
    path: '',
    component: CatalogShell,
    children: [
      { path: '', component: CatalogLanding },
      { path: 'lease', component: Lease, canActivate: [authGuard, entitlementGuard('lease:read')] },
      { path: 'stays', component: Stays, canActivate: [authGuard, entitlementGuard('reservation:read')] },
      { path: 'statements', component: Statements, canActivate: [authGuard, entitlementGuard('statement:read')] },
      { path: ':org', component: CatalogHome },
      { path: ':org/:id', component: PropertyDetail },
    ],
  },
];
