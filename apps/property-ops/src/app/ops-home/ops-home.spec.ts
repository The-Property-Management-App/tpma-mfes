import { ComponentFixture, TestBed } from '@angular/core/testing';
import { OrgThemeService } from '@tpma/ui';
import { OpsHome } from './ops-home';

describe('OpsHome', () => {
  let fixture: ComponentFixture<OpsHome>;
  let theme: OrgThemeService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [OpsHome],
    }).compileComponents();

    theme = TestBed.inject(OrgThemeService);
    theme.setOrg(null);
  });

  async function render(org: string | null) {
    theme.setOrg(org);
    fixture = TestBed.createComponent(OpsHome);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const rows = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('tr[mat-row]')).map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => td.textContent?.trim())
    );

  afterEach(() => theme.setOrg(null));

  it('should create', async () => {
    await render(null);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the heading', async () => {
    const el = await render(null);
    expect(el.querySelector('h1')?.textContent).toContain('Operations Overview');
  });

  it('should render the table column headers in order', async () => {
    const el = await render(null);
    const headers = Array.from(el.querySelectorAll('th')).map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Property', 'Location', 'Status', 'Open Tickets']);
  });

  describe('with no active org', () => {
    it('should show "All" as the active org', async () => {
      const el = await render(null);
      expect(el.textContent).toContain('Active org: All');
    });

    it('should list properties from every org', async () => {
      const el = await render(null);
      expect(rows(el).map((r) => r[0])).toEqual([
        'Emerald Dune Villa',
        'Gulf Breeze Cottage',
        '412 Oakridge Trail',
        '118 Maple Hollow Ct',
      ]);
    });
  });

  describe('with the havenwood org active', () => {
    it('should show the active org', async () => {
      const el = await render('havenwood');
      expect(el.textContent).toContain('Active org: havenwood');
    });

    it('should only list havenwood properties with all columns', async () => {
      const el = await render('havenwood');
      expect(rows(el)).toEqual([
        ['412 Oakridge Trail', 'Woodstock, GA', 'Available', '0'],
        ['118 Maple Hollow Ct', 'Canton, GA', 'Occupied', '2'],
      ]);
    });
  });

  describe('with the palmetto-pearl org active', () => {
    it('should only list palmetto-pearl properties', async () => {
      const el = await render('palmetto-pearl');
      expect(rows(el)).toEqual([
        ['Emerald Dune Villa', 'Destin, FL', 'Occupied', '1'],
        ['Gulf Breeze Cottage', '30A, FL', 'Available', '0'],
      ]);
    });
  });

  it('should render no rows for an org without data', async () => {
    const el = await render('some-other-org');
    expect(rows(el)).toEqual([]);
  });

  it('should update the table when the active org changes', async () => {
    const el = await render('havenwood');
    theme.setOrg('palmetto-pearl');
    await fixture.whenStable();

    expect(el.textContent).toContain('Active org: palmetto-pearl');
    expect(rows(el).map((r) => r[0])).toEqual(['Emerald Dune Villa', 'Gulf Breeze Cottage']);
  });
});
