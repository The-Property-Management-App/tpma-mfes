import { Route } from '@angular/router'
import { authGuard, entitlementGuard } from '@tpma/auth';
import { OpsHome } from './ops-home/ops-home';
import { Maintenance } from './maintenance/maintenance';
import { Reports } from './reports/reports';
import { Flags } from "./flags/flags";
import { AccountLookup } from "./account-lookup/account-lookup";

export const appRoutes: Route[] = [
  {
    path: '',
    canActivate: [authGuard, entitlementGuard('property:read')],
    component: OpsHome,
  },
  {
    path: 'maintenance',
    canActivate: [authGuard, entitlementGuard('maintenance:update')],
    component: Maintenance,
  },
  {
    path: 'reports',
    canActivate: [authGuard, entitlementGuard('reports:read')],
    component: Reports,
  },
  {
    path: 'flags',
    component: Flags,
    canActivate: [authGuard, entitlementGuard('flags:manage')],
  },
  {
    path: 'accounts',
    component: AccountLookup,
    canActivate: [authGuard, entitlementGuard('account:read')],
  },
];
