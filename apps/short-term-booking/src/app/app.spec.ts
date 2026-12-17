import { TestBed } from '@angular/core/testing';
import { provideRouter, RouterOutlet } from '@angular/router';
import { By } from '@angular/platform-browser';
import { App } from './app';
import { BookingShell } from './booking-shell';

describe('App', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [App], providers: [provideRouter([])] });
  });

  it('should create', () => {
    expect(TestBed.createComponent(App).componentInstance).toBeTruthy();
  });

  it('should expose the app title', () => {
    const app = TestBed.createComponent(App).componentInstance as unknown as { title: string };
    expect(app.title).toBe('short-term-booking');
  });

  it('should render a router outlet', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    expect(fixture.debugElement.query(By.directive(RouterOutlet))).not.toBeNull();
  });
});

describe('BookingShell', () => {
  it('should render a router outlet for the booking pages', async () => {
    TestBed.configureTestingModule({ imports: [BookingShell], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BookingShell);
    await fixture.whenStable();
    expect(fixture.debugElement.query(By.directive(RouterOutlet))).not.toBeNull();
  });
});
