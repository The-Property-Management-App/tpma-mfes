import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatInputHarness } from '@angular/material/input/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsPropertyListing, OrgEmployee, ServiceTask } from '../ops-api.service';
import { OpsHome } from './ops-home';
import { PropertyServiceDialog } from './property-service-dialog';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

function listing(id: string, overrides: Partial<OpsPropertyListing> = {}): OpsPropertyListing {
  return {
    id,
    org: 'havenwood',
    name: `Home ${id}`,
    location: 'Canton, GA',
    type: 'Single-Family',
    rateLabel: '$2,000 / mo',
    beds: 3,
    baths: 2,
    sqft: 1800,
    available: true,
    imageUrl: `https://img.test/${id}.webp`,
    ...overrides,
  };
}

describe('OpsHome', () => {
  const havenwood = [
    listing('hw-1', { name: '412 Oakridge Trail', location: 'Woodstock, GA', beds: 4, baths: 2.5, sqft: 2200, rateLabel: '$2,450 / mo' }),
    listing('hw-2', { name: '118 Maple Hollow Ct', location: 'Canton, GA', available: false }),
    listing('hw-3', { name: '9 Birch Lane', location: 'Alpharetta, GA' }),
  ];
  const palmetto = [
    listing('pp-1', { org: 'palmetto-pearl', name: 'Emerald Dune Villa', location: 'Destin, FL', available: false, rateLabel: '$325 / night' }),
    listing('pp-2', { org: 'palmetto-pearl', name: 'Gulf Breeze Cottage', location: '30A, FL' }),
  ];

  let fixture: ComponentFixture<OpsHome>;
  let loader: HarnessLoader;
  let activeOrg: WritableSignal<string | null>;
  let entitlements: Set<string>;
  let api: {
    getProperties: ReturnType<typeof vi.fn>;
    getOrgEmployees: ReturnType<typeof vi.fn>;
    createServiceTask: ReturnType<typeof vi.fn>;
  };

  async function render(
    org: string | null = 'havenwood',
    data: Record<string, OpsPropertyListing[] | Observable<OpsPropertyListing[]>> = {},
    granted: string[] = ['maintenance:read', 'maintenance:manage'],
  ) {
    entitlements = new Set(granted);
    const byOrg: Record<string, OpsPropertyListing[] | Observable<OpsPropertyListing[]>> = {
      havenwood,
      'palmetto-pearl': palmetto,
      ...data,
    };
    activeOrg = signal(org);
    api = {
      getProperties: vi.fn((o: string) => {
        const d = byOrg[o] ?? [];
        return d instanceof Observable ? d : of(d);
      }),
      getOrgEmployees: vi.fn(() => of<OrgEmployee[]>([{ sub: 'e1', name: 'Al', email: 'al@x.test' }])),
      createServiceTask: vi.fn(() => of({ id: 'new' } as ServiceTask)),
    };

    TestBed.configureTestingModule({
      imports: [OpsHome],
      providers: [
        { provide: OpsApiService, useValue: api },
        { provide: OrgThemeService, useValue: { activeOrg, setOrg: vi.fn() } },
        { provide: AuthService, useValue: { hasEntitlement: (e: string) => entitlements.has(e) } },
        // Close the real dialog synchronously instead of waiting on its exit animation.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });

    fixture = TestBed.createComponent(OpsHome);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  const stable = () => fixture.whenStable();
  const text = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const rows = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('tr[mat-row]')).map((tr) => Array.from(tr.querySelectorAll('td')).map(text));
  const names = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('tr[mat-row] td:first-child div > div:first-child')).map(text);
  const kpis = (el: HTMLElement) =>
    Array.from(el.querySelectorAll('mat-card')).slice(0, 3).map((c) => Array.from(c.querySelectorAll(':scope > div')).map(text));
  const search = () => loader.getHarness(MatInputHarness);
  /**
   * Opens a mat-select and returns its overlay options. MatSelectHarness.getOptions()
   * throws "Invalid selector" under jsdom, so this goes through the DOM instead.
   */
  async function openSelect(select: Element) {
    (select.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
    await stable();
    return Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container mat-option'));
  }
  async function choose(select: Element, label: string) {
    const options = await openSelect(select);
    options.find((o) => text(o) === label)!.click();
    await stable();
  }
  const statusSelect = (el: HTMLElement) => el.querySelector('mat-form-field mat-select')!;
  const pageSizeSelect = (el: HTMLElement) => el.querySelector('mat-paginator mat-select')!;
  const paginator = () => loader.getHarness(MatPaginatorHarness);

  it('should render the heading and active org', async () => {
    const el = await render('palmetto-pearl');
    expect(text(el.querySelector('h1'))).toBe('Operations Inventory');
    expect(text(el)).toContain('Active org: palmetto-pearl');
  });

  it('should default to havenwood when no org is active', async () => {
    const el = await render(null);
    expect(text(el)).toContain('Active org: havenwood');
    expect(api.getProperties).toHaveBeenCalledWith('havenwood');
  });

  describe('loading', () => {
    it('should fetch properties for the active org', async () => {
      await render('palmetto-pearl');
      expect(api.getProperties).toHaveBeenCalledWith('palmetto-pearl');
    });

    it('should show a loading message instead of the table until data arrives', async () => {
      const pending = new Subject<OpsPropertyListing[]>();
      const el = await render('havenwood', { havenwood: pending });
      expect(text(el)).toContain('Loading properties...');
      expect(el.querySelector('table')).toBeNull();

      pending.next(havenwood);
      await stable();
      expect(text(el)).not.toContain('Loading properties...');
      expect(rows(el)).toHaveLength(3);
    });

    it('should stop loading and show an empty table when the request fails', async () => {
      const el = await render('havenwood', { havenwood: throwError(() => new Error('down')) });
      expect(text(el)).not.toContain('Loading properties...');
      expect(rows(el)).toEqual([]);
    });

    it('should refetch and reset filters when the active org changes', async () => {
      const el = await render('havenwood');
      await (await search()).setValue('oak');
      await stable();

      activeOrg.set('palmetto-pearl');
      await stable();

      expect(api.getProperties).toHaveBeenLastCalledWith('palmetto-pearl');
      expect(text(el)).toContain('Active org: palmetto-pearl');
      expect(names(el)).toEqual(['Emerald Dune Villa', 'Gulf Breeze Cottage']);
      expect(await (await search()).getValue()).toBe('');
    });

    // GAP: the effect doesn't clear `properties` before fetching, so a failed
    // load for the new org leaves the previous org's homes on screen under the
    // new "Active org" label. Flip to `it` once properties reset on org change.
    it.fails('should not keep the previous org’s properties when the new org fails to load', async () => {
      const el = await render('havenwood', { 'palmetto-pearl': throwError(() => new Error('down')) });
      activeOrg.set('palmetto-pearl');
      await stable();
      expect(rows(el)).toEqual([]);
    });
  });

  describe('KPIs', () => {
    it('should count total, available and leased properties for havenwood', async () => {
      const el = await render('havenwood');
      expect(kpis(el)).toEqual([
        ['Total Properties', '3'],
        ['Available', '2'],
        ['Leased', '1'],
      ]);
    });

    it('should label unavailable rentals as Booked outside havenwood', async () => {
      const el = await render('palmetto-pearl');
      expect(kpis(el)[2]).toEqual(['Booked', '1']);
    });

    it('should ignore filters', async () => {
      const el = await render('havenwood');
      await (await search()).setValue('oak');
      await stable();
      expect(kpis(el)[0]).toEqual(['Total Properties', '3']);
    });
  });

  describe('table', () => {
    it('should render the column headers in order', async () => {
      const el = await render();
      expect(Array.from(el.querySelectorAll('th')).map(text)).toEqual(['Property', 'Specs', 'Rate', 'Status']);
    });

    it('should render one row per property with every column', async () => {
      const el = await render();
      const [property, ...rest] = Array.from(el.querySelectorAll('tr[mat-row]')[0].querySelectorAll('td'));
      expect(Array.from(property.querySelectorAll('div > div > div')).map(text)).toEqual(['412 Oakridge Trail', 'Woodstock, GA']);
      expect(rest.map(text)).toEqual(['4 bd · 2.5 ba · 2200 sq ft', '$2,450 / mo', 'Available']);
      expect(rows(el).map((r) => r[3])).toEqual(['Available', 'Leased', 'Available']);
    });

    it('should show each property thumbnail with its name as alt text', async () => {
      const el = await render();
      const img = el.querySelector('tr[mat-row] img');
      expect(img?.getAttribute('src')).toBe('https://img.test/hw-1.webp');
      expect(img?.getAttribute('alt')).toBe('412 Oakridge Trail');
    });

    it('should highlight available status chips', async () => {
      const el = await render();
      const chips = Array.from(el.querySelectorAll('mat-chip'));
      expect(chips.map((c) => c.classList.contains('mat-mdc-chip-highlighted'))).toEqual([true, false, true]);
    });
  });

  describe('filters', () => {
    it('should search name, location and id case-insensitively', async () => {
      const el = await render();
      const input = await search();
      await input.setValue('OAKRIDGE');
      await stable();
      expect(names(el)).toEqual(['412 Oakridge Trail']);
      await input.setValue('alpharetta');
      await stable();
      expect(names(el)).toEqual(['9 Birch Lane']);
      await input.setValue('hw-2');
      await stable();
      expect(names(el)).toEqual(['118 Maple Hollow Ct']);
    });

    it('should offer All, Available and the org’s unavailable label', async () => {
      const el = await render('palmetto-pearl');
      expect((await openSelect(statusSelect(el))).map(text)).toEqual(['All', 'Available', 'Booked']);
    });

    it('should filter by status', async () => {
      const el = await render();
      await choose(statusSelect(el), 'Leased');
      expect(names(el)).toEqual(['118 Maple Hollow Ct']);

      await choose(statusSelect(el), 'Available');
      expect(names(el)).toEqual(['412 Oakridge Trail', '9 Birch Lane']);
    });

    it('should combine search and status', async () => {
      const el = await render();
      await choose(statusSelect(el), 'Available');
      await (await search()).setValue('GA');
      await stable();
      expect(names(el)).toEqual(['412 Oakridge Trail', '9 Birch Lane']);
    });
  });

  describe('pagination', () => {
    const many = Array.from({ length: 23 }, (_, i) => listing(`hw-${i + 1}`, { name: `Home ${i + 1}` }));

    it('should show 10 rows per page out of the filtered total', async () => {
      const el = await render('havenwood', { havenwood: many });
      expect(rows(el)).toHaveLength(10);
      expect(await (await paginator()).getRangeLabel()).toBe('1 – 10 of 23');
    });

    it('should page forward', async () => {
      const el = await render('havenwood', { havenwood: many });
      const pager = await paginator();
      await pager.goToNextPage();
      await pager.goToNextPage();
      await stable();
      expect(names(el)).toEqual(['Home 21', 'Home 22', 'Home 23']);
    });

    it('should change page size', async () => {
      const el = await render('havenwood', { havenwood: many });
      await choose(pageSizeSelect(el), '25');
      expect(rows(el)).toHaveLength(23);
    });

    it('should return to the first page when the search changes', async () => {
      const el = await render('havenwood', { havenwood: many });
      await (await paginator()).goToNextPage();
      await (await search()).setValue('Home');
      await stable();
      expect(names(el)[0]).toBe('Home 1');
      expect(await (await paginator()).getRangeLabel()).toBe('1 – 10 of 23');
    });

    it('should return to the first page when the status filter changes', async () => {
      const el = await render('havenwood', { havenwood: many });
      await (await paginator()).goToNextPage();
      await choose(statusSelect(el), 'Available');
      expect(names(el)[0]).toBe('Home 1');
    });
  });

  describe('property service dialog', () => {
    const rowEl = (el: HTMLElement, i = 0) => el.querySelectorAll<HTMLElement>('tr[mat-row]')[i];
    const overlay = () => document.querySelector('.cdk-overlay-container');
    const dialogEl = () => overlay()?.querySelector('tpma-property-service-dialog') ?? null;
    /** Stubs MatDialog.open so the test controls what afterClosed emits. */
    function stubDialog(result?: unknown) {
      const closed = new Subject<unknown>();
      const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockReturnValue({ afterClosed: () => closed } as never);
      const snack = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
      return {
        open,
        snack,
        close: async (value = result) => {
          closed.next(value);
          closed.complete();
          await stable();
        },
      };
    }

    it('makes every row focusable', async () => {
      const el = await render();
      expect(Array.from(el.querySelectorAll('tr[mat-row]')).map((r) => r.getAttribute('tabindex'))).toEqual(['0', '0', '0']);
    });

    it('opens the dialog for the clicked property with canManage from maintenance:manage', async () => {
      const el = await render();
      const { open } = stubDialog();
      rowEl(el, 2).click();
      expect(open).toHaveBeenCalledExactlyOnceWith(PropertyServiceDialog, {
        data: { property: havenwood[2], canManage: true },
        maxWidth: '600px',
      });
    });

    it('passes canManage false without maintenance:manage', async () => {
      const el = await render('havenwood', {}, ['maintenance:read']);
      const { open } = stubDialog();
      rowEl(el).click();
      expect(open.mock.calls[0][1]).toEqual({ data: { property: havenwood[0], canManage: false }, maxWidth: '600px' });
    });

    it('opens the dialog when Enter is pressed on a row', async () => {
      const el = await render();
      const { open } = stubDialog();
      rowEl(el, 1).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      expect(open).toHaveBeenCalledOnce();
      expect((open.mock.calls[0][1] as { data: { property: OpsPropertyListing } }).data.property).toBe(havenwood[1]);
    });

    it('opens the dialog for the row on the current page', async () => {
      const many = Array.from({ length: 12 }, (_, i) => listing(`hw-${i + 1}`, { name: `Home ${i + 1}` }));
      const el = await render('havenwood', { havenwood: many });
      await (await paginator()).goToNextPage();
      await stable();
      const { open } = stubDialog();
      rowEl(el, 1).click();
      expect((open.mock.calls[0][1] as { data: { property: OpsPropertyListing } }).data.property.name).toBe('Home 12');
    });

    it.each([
      [1, 'Assigned 1 service task for 9 Birch Lane.'],
      [3, 'Assigned 3 service tasks for 9 Birch Lane.'],
    ])('shows a snackbar when the dialog closes with %s created', async (count, message) => {
      const el = await render();
      const dialog = stubDialog();
      rowEl(el, 2).click();
      await dialog.close(count);
      expect(dialog.snack).toHaveBeenCalledExactlyOnceWith(message, 'OK', { duration: 4000 });
    });

    it.each([undefined, 0, ''])('shows no snackbar when the dialog closes with %j', async (result) => {
      const el = await render();
      const dialog = stubDialog();
      rowEl(el).click();
      await dialog.close(result);
      expect(dialog.snack).not.toHaveBeenCalled();
    });

    describe('with the real dialog', () => {
      it('shows the property in a dialog and assigns a task end to end', async () => {
        const el = await render();
        rowEl(el).click();
        await stable();

        expect(text(dialogEl()?.querySelector('h2'))).toBe('412 Oakridge Trail');
        expect(api.getOrgEmployees).toHaveBeenCalledWith('havenwood');

        const input = dialogEl()!.querySelector<HTMLInputElement>('#modal-service-title')!;
        input.value = 'Fix gate';
        input.dispatchEvent(new Event('input'));
        await stable();
        Array.from(dialogEl()!.querySelectorAll<HTMLButtonElement>('button'))
          .find((b) => text(b) === 'Assign Maintenance')!
          .click();
        await stable();

        expect(api.createServiceTask).toHaveBeenCalledWith(expect.objectContaining({ propertyId: 'hw-1', title: 'Fix gate' }));
        expect(dialogEl()).toBeNull();
        expect(text(overlay()?.querySelector('mat-snack-bar-container'))).toContain(
          'Assigned 1 service task for 412 Oakridge Trail.',
        );
      });

      it('shows a read-only dialog and no snackbar on Close for a user without maintenance:manage', async () => {
        const el = await render('havenwood', {}, ['maintenance:read']);
        rowEl(el).click();
        await stable();

        expect(Array.from(dialogEl()!.querySelectorAll('button')).map(text)).toEqual(['Close']);
        expect(api.getOrgEmployees).not.toHaveBeenCalled();

        (dialogEl()!.querySelector('button') as HTMLButtonElement).click();
        await stable();
        expect(dialogEl()).toBeNull();
        expect(overlay()?.querySelector('mat-snack-bar-container')).toBeNull();
      });

      it('labels the open dialog with the property name and has no axe violations', async () => {
        const el = await render();
        rowEl(el).click();
        await stable();
        const container = overlay()!.querySelector('[role="dialog"]')!;
        expect(text(document.getElementById(container.getAttribute('aria-labelledby')!))).toBe('412 Oakridge Trail');
        expect(await a11yViolations(overlay()!)).toEqual([]);
      });
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations with data and the paginator shown', async () => {
      const el = await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations while loading', async () => {
      const el = await render('havenwood', { havenwood: new Subject<OpsPropertyListing[]>() });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
