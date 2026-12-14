import { Route } from '@angular/router';
import { entitlementGuard } from '@tpma/auth';
import { AccountShell } from './account-shell';
import { AccountLanding } from './account-landing/account-landing';
import { Lease } from './lease/lease';
import { Stays } from './stays/stays';
import { Statements } from './statements/statements';

export const appRoutes: Route[] = [
  {
    path: '',
    component: AccountShell,
    children: [
      { path: '', component: AccountLanding },
      { path: 'lease', component: Lease, canActivate: [entitlementGuard('lease:read')] },
      { path: 'stays', component: Stays, canActivate: [entitlementGuard('reservation:read')] },
      { path: 'statements', component: Statements, canActivate: [entitlementGuard('statement:read')] },
    ],
  },
];
