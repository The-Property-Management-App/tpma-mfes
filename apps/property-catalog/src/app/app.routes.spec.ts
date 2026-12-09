import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { appRoutes } from './app.routes';
import { CatalogHome } from './catalog-home/catalog-home';

describe('appRoutes', () => {
  it('should map the empty path to CatalogHome', () => {
    const root = appRoutes.find((r) => r.path === '');
    expect(root?.component).toBe(CatalogHome);
  });

  it('should render CatalogHome when navigating to the root path', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(appRoutes)] });
    const harness = await RouterTestingHarness.create();

    const component = await harness.navigateByUrl('/', CatalogHome);

    expect(component).toBeInstanceOf(CatalogHome);
    expect(harness.routeNativeElement?.textContent).toContain('catalog-home works!');
  });
});
