import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from './app.routes';
import { OpsHome } from './ops-home/ops-home';

describe('appRoutes', () => {
  it('should map the empty path to OpsHome', () => {
    const root = appRoutes.find((r) => r.path === '');
    expect(root?.component).toBe(OpsHome);
  });

  it('should render OpsHome when navigating to the root path', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(appRoutes)] });
    const harness = await RouterTestingHarness.create();

    const component = await harness.navigateByUrl('/', OpsHome);

    expect(component).toBeInstanceOf(OpsHome);
    expect(harness.routeNativeElement?.textContent).toContain('ops-home works!');
  });
});
