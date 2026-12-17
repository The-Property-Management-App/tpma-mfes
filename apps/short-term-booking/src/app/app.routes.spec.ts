import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { appConfig } from './app.config';
import { appRoutes } from './app.routes';
import { BookingShell } from './booking-shell';
import { BookStay } from './book-stay/book-stay';

describe('appRoutes', () => {
  const shell = appRoutes[0];
  const child = (path: string) => shell.children?.find((r) => r.path === path);

  it('should wrap every booking page in BookingShell', () => {
    expect(appRoutes).toHaveLength(1);
    expect(shell.path).toBe('');
    expect(shell.component).toBe(BookingShell);
  });

  it('should map :propertyId to BookStay', () => {
    expect(child(':propertyId')?.component).toBe(BookStay);
  });

  it('should redirect the bare booking path to the catalog', () => {
    expect(child('')).toMatchObject({ pathMatch: 'full', redirectTo: '/catalog' });
  });

  it('should leave booking unguarded so signed-out visitors can price a stay', () => {
    expect(shell.canActivate).toBeUndefined();
    expect(child(':propertyId')?.canActivate).toBeUndefined();
  });
});

describe('appConfig', () => {
  it('should register the app routes with the router', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    expect(TestBed.inject(Router).config).toEqual(appRoutes);
  });
});
