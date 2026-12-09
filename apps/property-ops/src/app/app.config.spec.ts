import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { appConfig } from './app.config';
import { appRoutes } from './app.routes';

describe('appConfig', () => {
  it('should register the app routes with the router', () => {
    TestBed.configureTestingModule({ providers: appConfig.providers });
    expect(TestBed.inject(Router).config).toEqual(appRoutes);
  });
});
