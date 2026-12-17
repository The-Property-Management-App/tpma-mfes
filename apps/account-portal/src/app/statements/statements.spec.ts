import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { OrgThemeService } from '@tpma/ui';
import { PropertyListing } from '../catalog-api.service';
import { OwnerStatementsData, StatementApiService, StatementRecord } from '../statement-api.service';
import { Statements } from './statements';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

function home(id: string, overrides: Partial<PropertyListing> = {}): PropertyListing {
  return {
    id,
    org: 'havenwood',
    name: `Home ${id}`,
    location: 'Canton, GA',
    type: 'Single-Family',
    rateLabel: '$2,150 / mo',
    beds: 3,
    baths: 2,
    sqft: 1900,
    available: false,
    imageUrl: `https://img.test/${id}.webp`,
    summary: '',
    ratePeriod: 'MONTH',
    ...overrides,
  };
}

function statement(id: string, overrides: Partial<StatementRecord> = {}): StatementRecord {
  return {
    id,
    org: 'havenwood',
    period: '2026-05',
    status: 'CLOSED',
    grossCents: 215000,
    managementFeeCents: 21500,
    netCents: 193500,
    lines: [],
    ...overrides,
  };
}

describe('Statements', () => {
  // Fixed "now" so the year-to-date KPIs are deterministic.
  const NOW = new Date(Date.UTC(2026, 5, 15, 12)); // Jun 15 2026 UTC

  const data: OwnerStatementsData = {
    organizations: [
      { id: 'havenwood', name: 'Havenwood' },
      { id: 'no-homes', name: 'No Homes Here' },
      { id: 'palmetto-pearl', name: 'Palmetto & Pearl' },
    ],
    properties: [
      home('h2', { name: '118 Maple Hollow Ct' }),
      home('p1', { org: 'palmetto-pearl', name: 'Emerald Dune Villa', location: 'Santa Rosa Beach, FL', rateLabel: '$325 / night', ratePeriod: 'NIGHT' }),
      home('p2', { org: 'palmetto-pearl', name: 'Gulf Breeze Cottage', available: true, ratePeriod: 'NIGHT' }),
    ],
    statements: [
      statement('s1', {
        period: '2026-05',
        lines: [{ kind: 'RENT', sourceId: 'l1', propertyId: 'h2', propertyName: '118 Maple Hollow Ct', nights: null, grossCents: 215000, feeCents: 21500 }],
      }),
      statement('s2', { period: '2026-06', status: 'OPEN', grossCents: 100000, managementFeeCents: 10000, netCents: 90000 }),
      // Prior year: listed, but not in the year-to-date totals.
      statement('s0', { period: '2025-12', grossCents: 999900, managementFeeCents: 99900, netCents: 900000 }),
      statement('s3', {
        org: 'palmetto-pearl',
        period: '2026-05',
        grossCents: 680000,
        managementFeeCents: 136000,
        netCents: 544000,
        lines: [
          { kind: 'STAY', sourceId: 'st1', propertyId: 'p1', propertyName: 'Emerald Dune Villa', nights: 3, grossCents: 97500, feeCents: 19500 },
          { kind: 'STAY', sourceId: 'st2', propertyId: 'p1', propertyName: 'Emerald Dune Villa', nights: 1, grossCents: 32500, feeCents: 6500 },
        ],
      }),
    ],
  };

  let fixture: ComponentFixture<Statements>;
  let api: { getOwnerStatements: ReturnType<typeof vi.fn> };
  let theme: { setOrg: ReturnType<typeof vi.fn> };

  async function render(result: OwnerStatementsData | Observable<OwnerStatementsData> = data) {
    api = { getOwnerStatements: vi.fn(() => (result instanceof Observable ? result : of(result))) };
    theme = { setOrg: vi.fn() };

    TestBed.configureTestingModule({
      imports: [Statements],
      providers: [
        provideRouter([]),
        { provide: StatementApiService, useValue: api },
        { provide: OrgThemeService, useValue: theme },
      ],
    });

    fixture = TestBed.createComponent(Statements);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const stable = () => fixture.whenStable();
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const button = (el: HTMLElement, label: RegExp) =>
    Array.from(el.querySelectorAll('button')).find((b) => label.test(b.textContent ?? ''));
  const orgButtons = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('button')).filter((b) => !/Breakdown|Hide/.test(b.textContent ?? ''));
  const kpis = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('.grid > div.rounded-xl')).map((k) => Array.from(k.querySelectorAll('p')).map(text));
  const homes = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('article')).map((a) => [text(a.querySelector('a.font-semibold')), text(a.querySelector('.tpma-badge'))]);
  /** Top-level statement rows only (not the nested breakdown rows). */
  const rows = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('table > tbody > tr'))
      .filter((tr) => !tr.querySelector('td[colspan]') && !tr.closest('td[colspan]'))
      .map((tr) => Array.from(tr.children).map(text));
  const breakdown = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('td[colspan] tbody tr')).map((tr) => Array.from(tr.children).map(text));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => vi.useRealTimers());

  it('should render the page heading', async () => {
    const el = await render();
    expect(text(el.querySelector('h1'))).toBe('Owner Statements');
  });

  describe('loading', () => {
    it('should show a loading message until statements arrive', async () => {
      const pending = new Subject<OwnerStatementsData>();
      const el = await render(pending);
      expect(text(el)).toContain('Loading your statements…');

      pending.next(data);
      await stable();
      expect(text(el)).not.toContain('Loading your statements…');
    });

    it('should show an error message when loading fails', async () => {
      const el = await render(throwError(() => new Error('down')));
      expect(text(el)).toContain("We couldn't load your statements right now.");
    });

    it('should say so when the owner has no homes or statements', async () => {
      const el = await render({ organizations: data.organizations, properties: [], statements: [] });
      expect(text(el)).toContain("You don't own any homes with us yet.");
      expect(theme.setOrg).not.toHaveBeenCalled();
    });
  });

  describe('org sections', () => {
    it('should offer only orgs where the owner has homes or statements, in API order', async () => {
      const el = await render();
      expect(orgButtons(el).map(text)).toEqual(['Havenwood', 'Palmetto & Pearl']);
    });

    it('should select and theme the first org by default', async () => {
      const el = await render();
      expect(orgButtons(el).map((b) => b.getAttribute('data-variant'))).toEqual(['primary', 'secondary']);
      expect(theme.setOrg).toHaveBeenCalledWith('havenwood');
    });

    it('should hide the org switcher when there is only one org', async () => {
      const el = await render({ ...data, properties: data.properties.slice(0, 1), statements: data.statements.slice(0, 3) });
      expect(orgButtons(el)).toEqual([]);
      expect(text(el)).toContain('My Properties in Havenwood');
    });

    it('should switch org, re-theme and show that org’s homes and statements', async () => {
      const el = await render();
      button(el, /Palmetto & Pearl/)?.click();
      await stable();

      expect(theme.setOrg).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(orgButtons(el).map((b) => b.getAttribute('data-variant'))).toEqual(['secondary', 'primary']);
      expect(text(el)).toContain('My Properties in Palmetto & Pearl');
      expect(rows(el).map((r) => r[0])).toEqual(['May 2026']);
    });

    it('should include an org that only has statements', async () => {
      const el = await render({ ...data, properties: [] });
      expect(orgButtons(el).map(text)).toEqual(['Havenwood', 'Palmetto & Pearl']);
      expect(text(el)).not.toContain('My Properties in');
    });
  });

  describe('year-to-date KPIs', () => {
    it('should total only the current year for the selected org', async () => {
      const el = await render();
      expect(kpis(el)).toEqual([
        ['Gross Revenue (2026)', '$3,150.00'],
        ['Management Fees (2026)', '$315.00'],
        ['Net to Owner (2026)', '$2,835.00'],
      ]);
    });

    it('should recompute when switching org', async () => {
      const el = await render();
      button(el, /Palmetto & Pearl/)?.click();
      await stable();
      expect(kpis(el).map((k) => k[1])).toEqual(['$6,800.00', '$1,360.00', '$5,440.00']);
    });
  });

  describe('owned properties', () => {
    it('should list homes with Leased / Booked / Available badges', async () => {
      const el = await render();
      expect(homes(el)).toEqual([['118 Maple Hollow Ct', 'Leased']]);

      button(el, /Palmetto & Pearl/)?.click();
      await stable();
      expect(homes(el)).toEqual([
        ['Emerald Dune Villa', 'Booked'],
        ['Gulf Breeze Cottage', 'Available'],
      ]);
    });

    it('should link each home to its catalog page', async () => {
      const el = await render();
      const hrefs = Array.from(el.querySelectorAll('article a')).map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(['/catalog/havenwood/h2', '/catalog/havenwood/h2']);
    });
  });

  describe('statement table', () => {
    it('should render one row per statement with amounts and status', async () => {
      const el = await render();
      expect(rows(el)).toEqual([
        ['May 2026', '$2,150.00', '-$215.00', '$1,935.00', 'Closed', 'Breakdown'],
        ['June 2026', '$1,000.00', '-$100.00', '$900.00', 'Open', 'Breakdown'],
        ['December 2025', '$9,999.00', '-$999.00', '$9,000.00', 'Closed', 'Breakdown'],
      ]);
    });

    it('should use the accent badge for closed statements', async () => {
      const el = await render();
      const variants = Array.from(el.querySelectorAll('tbody .tpma-badge')).map((b) => b.getAttribute('data-variant'));
      expect(variants).toEqual(['accent', 'neutral', 'accent']);
    });

    it('should show an empty message for an org with homes but no statements', async () => {
      const el = await render({ ...data, statements: data.statements.filter((s) => s.org !== 'havenwood') });
      expect(text(el)).toContain("No statements yet. They'll appear once your homes earn income.");
      expect(el.querySelector('table')).toBeNull();
    });

    it('should expand and collapse a breakdown', async () => {
      const el = await render();
      button(el, /Breakdown/)?.click();
      await stable();
      expect(breakdown(el)).toEqual([['118 Maple Hollow Ct', 'Monthly rent', '$2,150.00', '-$215.00']]);
      expect(rows(el).map((r) => r[5])).toEqual(['Hide', 'Breakdown', 'Breakdown']);

      button(el, /Hide/)?.click();
      await stable();
      expect(breakdown(el)).toEqual([]);
    });

    it('should give the breakdown table a caption and column headers', async () => {
      const el = await render();
      button(el, /Breakdown/)?.click();
      await stable();
      const nested = el.querySelector('td[colspan] table');
      expect(text(nested?.querySelector('caption'))).toBe('Breakdown for May 2026');
      expect(Array.from(nested?.querySelectorAll('thead th[scope="col"]') ?? []).map(text))
        .toEqual(['Property', 'Detail', 'Gross', 'Mgmt Fee']);
    });

    it('should reflect expanded state via aria-expanded', async () => {
      const el = await render();
      const toggle = button(el, /Breakdown/)!;
      expect(toggle.getAttribute('aria-expanded')).toBe('false');
      toggle.click();
      await stable();
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
    });

    it('should only expand one breakdown at a time', async () => {
      const el = await render();
      const [first, second] = Array.from(el.querySelectorAll('button')).filter((b) => /Breakdown/.test(b.textContent ?? ''));
      first.click();
      await stable();
      second.click();
      await stable();
      expect(rows(el).map((r) => r[5])).toEqual(['Breakdown', 'Hide', 'Breakdown']);
    });

    it('should describe stay lines by nights, singular for one', async () => {
      const el = await render();
      button(el, /Palmetto & Pearl/)?.click();
      await stable();
      button(el, /Breakdown/)?.click();
      await stable();
      expect(breakdown(el).map((r) => r[1])).toEqual(['3 nights', '1 night']);
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations on the default view', async () => {
      const el = await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with a breakdown expanded', async () => {
      const el = await render();
      button(el, /Breakdown/)?.click();
      await stable();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations on the empty state', async () => {
      const el = await render({ organizations: [], properties: [], statements: [] });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
