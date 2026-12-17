import { Route } from '@angular/router';
import { BookingShell } from './booking-shell';
import { BookStay } from './book-stay/book-stay';

export const appRoutes: Route[] = [
  {
    path: '',
    component: BookingShell,
    children: [
      { path: ':propertyId', component: BookStay },
      { path: '', pathMatch: 'full', redirectTo: '/catalog' },
    ],
  },
];
