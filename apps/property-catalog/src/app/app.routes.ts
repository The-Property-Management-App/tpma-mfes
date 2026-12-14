import { Route } from '@angular/router';
import { CatalogHome } from './catalog-home/catalog-home';
import { CatalogShell } from "./catalog-shell";
import { CatalogLanding } from "./catalog-landing/catalog-landing";
import { PropertyDetail } from './property-detail/property-detail'

export const appRoutes: Route[] = [
  {
    path: '',
    component: CatalogShell,
    children: [
      { path: '', component: CatalogLanding },
      { path: ':org', component: CatalogHome },
      { path: ':org/:id', component: PropertyDetail },
    ],
  },
];
