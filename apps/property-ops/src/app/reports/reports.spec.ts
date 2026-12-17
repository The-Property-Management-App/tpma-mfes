import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import axe from 'axe-core';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OrgThemeService } from '@tpma/ui';
import { Reports } from './reports';

const GRAPHQL_URL = 'http://localhost:3000/graphql';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

describe('Reports', () => {
  let fixture: ComponentFixture<Reports>;
  let theme: OrgThemeService;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Reports],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'http://localhost:3000/images' } },
      ],
    }).compileComponents();

    theme = TestBed.inject(OrgThemeService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    theme.setOrg(null);
    http.verify();
  });

  async function render(org: string | null = null) {
    theme.setOrg(org);
    fixture = TestBed.createComponent(Reports);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const metricCards = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('mat-card'))
      .filter((c) => !c.textContent?.includes('Live API Check'))
      .map((c) => ({
        label: c.querySelector('mat-card-subtitle')?.textContent?.trim(),
        value: c.querySelector('mat-card-title')?.textContent?.trim(),
      }));

  const apiCard = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('mat-card')).find((c) =>
      c.textContent?.includes('Live API Check')
    ) as HTMLElement;

  const settle = async () => {
    await fixture.whenStable();
  };

  describe('metrics', () => {
    it('should create', async () => {
      await render();
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should render the heading', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(el.querySelector('h1')?.textContent).toContain('Operations Reports');
    });

    it('should show "All" and no metric cards when no org is active', async () => {
      const el = await render(null);
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(el.textContent).toContain('Active org: All');
      expect(metricCards(el)).toEqual([]);
    });

    it('should show no metric cards for an org without data', async () => {
      const el = await render('some-other-org');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(metricCards(el)).toEqual([]);
    });

    it('should show havenwood metrics', async () => {
      const el = await render('havenwood');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(el.textContent).toContain('Active org: havenwood');
      expect(metricCards(el)).toEqual([
        { label: 'Occupancy', value: '92%' },
        { label: 'Monthly Revenue', value: '$12,900' },
        { label: 'Open Tickets', value: '2' },
      ]);
    });

    it('should show palmetto-pearl metrics', async () => {
      const el = await render('palmetto-pearl');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(metricCards(el)).toEqual([
        { label: 'Occupancy', value: '84%' },
        { label: 'Monthly Revenue', value: '$18,420' },
        { label: 'Open Tickets', value: '1' },
      ]);
    });

    it('should update metrics when the active org changes', async () => {
      const el = await render('havenwood');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });

      theme.setOrg('palmetto-pearl');
      await settle();

      expect(metricCards(el)[0]).toEqual({ label: 'Occupancy', value: '84%' });
    });
  });

  describe('live API check', () => {
    it('should show the configured endpoint', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      expect(apiCard(el).querySelector('mat-card-subtitle')?.textContent?.trim()).toBe(`POST ${GRAPHQL_URL}`);
    });

    it('should POST the reportsSummary query on init', async () => {
      await render();
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ query: '{ reportsSummary }' });
      req.flush({ data: { reportsSummary: 'ok' } });
    });

    it('should show a loading status while the request is pending', async () => {
      const el = await render();
      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('Loading from tpma-api...');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
    });

    it('should show the summary returned by the API', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: '4 properties, 3 open tickets' } });
      await settle();

      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('4 properties, 3 open tickets');
      expect(apiCard(el).querySelector('p')).toBeNull();
    });

    it('should show "No response" when the API returns no summary', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ data: {} });
      await settle();

      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('No response');
    });

    it('should show the first GraphQL error message', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Forbidden: reports:read' }, { message: 'second' }] });
      await settle();

      expect(apiCard(el).querySelector('p')?.textContent?.trim()).toBe('Forbidden: reports:read');
      expect(apiCard(el).querySelector('mat-chip')).toBeNull();
    });

    it('should treat an empty errors array as success', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' }, errors: [] });
      await settle();

      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('ok');
    });

    it('should show the HTTP error message when the request fails', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush('boom', { status: 500, statusText: 'Server Error' });
      await settle();

      expect(apiCard(el).querySelector('p')?.textContent).toContain('500 Server Error');
      expect(apiCard(el).querySelector('mat-chip')).toBeNull();
    });

    it('should show the HTTP error message when the API is unreachable', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
      await settle();

      expect(apiCard(el).querySelector('p')?.textContent).toContain(`Http failure response for ${GRAPHQL_URL}`);
      expect(apiCard(el).querySelector('mat-chip')).toBeNull();
    });

    it('should re-request and clear a previous error on Refresh', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'nope' }] });
      await settle();
      expect(apiCard(el).querySelector('p')?.textContent).toContain('nope');

      apiCard(el).querySelector('button')?.click();
      await settle();

      expect(apiCard(el).querySelector('p')).toBeNull();
      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('Loading from tpma-api...');

      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'recovered' } });
      await settle();
      expect(apiCard(el).querySelector('mat-chip')?.textContent?.trim()).toBe('recovered');
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with metrics and a summary', async () => {
      const el = await render('havenwood');
      http.expectOne(GRAPHQL_URL).flush({ data: { reportsSummary: 'ok' } });
      await settle();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations when the API check errors', async () => {
      const el = await render();
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'nope' }] });
      await settle();
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
