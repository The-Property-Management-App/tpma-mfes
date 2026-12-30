import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HarnessLoader } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MATERIAL_ANIMATIONS } from '@angular/material/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsPropertyListing, OrgEmployee, ServiceTask } from '../ops-api.service';
import { DeleteServiceTaskDialog } from './delete-service-task-dialog';
import { Maintenance } from './maintenance';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

const task = (id: string, overrides: Partial<ServiceTask> = {}): ServiceTask => ({
  id,
  org: 'havenwood',
  propertyId: 'hw-1',
  propertyName: '412 Oakridge Trail',
  type: 'MAINTENANCE',
  title: `Task ${id}`,
  notes: null,
  priority: 'NORMAL',
  status: 'OPEN',
  assignedTo: null,
  assignedToName: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

const property = (id: string, name: string, location: string) =>
  ({ id, name, location, imageUrl: `/img/${id}.jpg` }) as OpsPropertyListing;

const TASKS = [
  task('t1', { title: 'Fix sink', assignedTo: 'e1', assignedToName: 'Al', notes: 'Leaky trap' }),
  task('t2', { title: 'Turnover clean', type: 'CLEANING', priority: 'HIGH', status: 'IN_PROGRESS', propertyId: 'hw-2', propertyName: '118 Maple' }),
  task('t3', { title: 'Replace filter', status: 'COMPLETED' }),
];
const EMPLOYEES: OrgEmployee[] = [
  { sub: 'e1', name: 'Al', email: 'al@x.test' },
  { sub: 'e2', name: 'Bea', email: 'bea@x.test' },
];
const PROPERTIES = [property('hw-1', '412 Oakridge Trail', 'Austin, TX'), property('hw-2', '118 Maple', 'Round Rock, TX')];
/** One more than the default page size of 10. */
const MANY = Array.from({ length: 12 }, (_, i) => task(`p${i + 1}`, { title: `Job ${i + 1}` }));

type Reply<T> = T | Observable<T>;
const asObs = <T,>(r: Reply<T>) => (r instanceof Observable ? r : of(r));

describe('Maintenance', () => {
  let fixture: ComponentFixture<Maintenance>;
  let loader: HarnessLoader;
  let el: HTMLElement;
  let activeOrg: WritableSignal<string | null>;
  let entitlements: WritableSignal<Set<string>>;
  let api: {
    getOrgServiceTasks: ReturnType<typeof vi.fn>;
    getOrgEmployees: ReturnType<typeof vi.fn>;
    getProperties: ReturnType<typeof vi.fn>;
    getMyServiceTasks: ReturnType<typeof vi.fn>;
    updateServiceTask: ReturnType<typeof vi.fn>;
    deleteServiceTask: ReturnType<typeof vi.fn>;
  };

  async function render(
    opts: {
      org?: string | null;
      manage?: boolean;
      tasks?: Reply<ServiceTask[]>;
      myTasks?: Reply<ServiceTask[]>;
      employees?: Reply<OrgEmployee[]>;
      properties?: Reply<OpsPropertyListing[]>;
    } = {},
  ) {
    activeOrg = signal(opts.org === undefined ? 'havenwood' : opts.org);
    entitlements = signal(new Set(opts.manage === false ? ['maintenance:read'] : ['maintenance:read', 'maintenance:manage']));
    api = {
      getOrgServiceTasks: vi.fn(() => asObs(opts.tasks ?? TASKS)),
      getOrgEmployees: vi.fn(() => asObs(opts.employees ?? EMPLOYEES)),
      getProperties: vi.fn(() => asObs(opts.properties ?? PROPERTIES)),
      getMyServiceTasks: vi.fn(() => asObs(opts.myTasks ?? TASKS)),
      updateServiceTask: vi.fn(({ id, ...changes }) => of({ ...(TASKS.find((t) => t.id === id) ?? task(id)), ...changes })),
      deleteServiceTask: vi.fn(() => of(true)),
    };

    TestBed.configureTestingModule({
      imports: [Maintenance],
      providers: [
        provideRouter([]),
        { provide: OrgThemeService, useValue: { activeOrg, setOrg: vi.fn() } },
        { provide: AuthService, useValue: { hasEntitlement: (e: string) => entitlements().has(e) } },
        { provide: OpsApiService, useValue: api },
        // Close the real dialog synchronously instead of waiting on its exit animation.
        { provide: MATERIAL_ANIMATIONS, useValue: { animationsDisabled: true } },
      ],
    });
    fixture = TestBed.createComponent(Maintenance);
    loader = TestbedHarnessEnvironment.loader(fixture);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  }

  const stable = () => fixture.whenStable();
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const heading = () => text(el.querySelector('h1'));
  const errorText = () => text(el.querySelector('mat-card[style*="error"] mat-card-content'));
  const button = (label: string, root: Element = el) =>
    Array.from(root.querySelectorAll('button')).find((b) => text(b) === label);
  const field = (label: string) =>
    Array.from(el.querySelectorAll('mat-form-field')).find((f) => text(f.querySelector('mat-label')) === label);
  const selectValue = (select: Element | null | undefined) => text(select?.querySelector('.mat-mdc-select-value'));
  const rows = () => Array.from(el.querySelectorAll<HTMLElement>('tr[mat-row]'));
  const cell = (row: number, column: string) => rows()[row]?.querySelector(`td.mat-column-${column}`);
  /** Task cells stack title and notes in sibling divs with no whitespace between them. */
  const cellText = (td: Element) =>
    td.querySelector('mat-select')
      ? selectValue(td)
      : td.classList.contains('mat-column-task')
        ? Array.from(td.children).map(text).join(' / ')
        : text(td);
  /** [property + location, title / notes, type, priority, assignee, status, actions] per table row. */
  const table = () => rows().map((tr) => Array.from(tr.querySelectorAll('td')).map(cellText));
  const titles = () => rows().map((tr) => text(tr.querySelector('td.mat-column-task > div')));
  const statusSelect = (row: number) => cell(row, 'status')?.querySelector('mat-select');
  const assigneeSelect = (row: number) => cell(row, 'assignee')?.querySelector('mat-select');
  /** KPI tiles in the manager view as "label: value". */
  const tiles = () =>
    Array.from(el.querySelectorAll('section > div > mat-card')).map((card) => Array.from(card.children).map(text).join(': '));
  const cards = () =>
    Array.from(el.querySelectorAll('section > div > mat-card')).map((card) => ({
      title: text(card.querySelector('mat-card-title')),
      property: text(card.querySelector('mat-card-subtitle')),
      chips: Array.from(card.querySelectorAll('mat-chip')).map(text),
      buttons: Array.from(card.querySelectorAll('mat-card-actions button')).map(text),
      el: card,
    }));
  const paginator = () => loader.getHarness(MatPaginatorHarness);
  const rangeLabel = async () => (await paginator()).getRangeLabel();

  /** MatSelectHarness.getOptions() throws "Invalid selector" under jsdom, so pick options via the DOM. */
  async function choose(select: Element | null | undefined, label: string) {
    (select!.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
    await stable();
    const options = Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container mat-option'));
    const option = options.find((o) => text(o) === label);
    expect(option, `option "${label}"`).toBeDefined();
    option!.click();
    await stable();
  }
  const chooseIn = (label: string, option: string) => choose(field(label)?.querySelector('mat-select'), option);

  async function type(input: HTMLInputElement | null | undefined, value: string) {
    input!.value = value;
    input!.dispatchEvent(new Event('input'));
    await stable();
  }
  const searchInput = () => el.querySelector<HTMLInputElement>('#assignment-search');
  const search = (value: string) => type(searchInput(), value);

  afterEach(() => document.querySelector('.cdk-overlay-container')?.replaceChildren());

  describe('without an active org', () => {
    it('should prompt for an org and load nothing', async () => {
      await render({ org: null });
      expect(text(el)).toContain('Active org: Select an org');
      expect(api.getOrgServiceTasks).not.toHaveBeenCalled();
      expect(api.getMyServiceTasks).not.toHaveBeenCalled();
    });

    it('should clear loaded data when the org is cleared', async () => {
      await render();
      activeOrg.set(null);
      await stable();
      expect(rows()).toEqual([]);
      expect(tiles()).toEqual(['Open: 0', 'In Progress: 0', 'Completed: 0', 'Unassigned: 0']);
      expect(text(el)).toContain('No service assignments match the current filters.');
    });
  });

  describe('manager view (maintenance:manage)', () => {
    describe('loading', () => {
      it('should show the manager heading and active org', async () => {
        await render();
        expect(heading()).toBe('Service Assignments');
        expect(text(el)).toContain('Active org: havenwood');
      });

      it('should load tasks, employees and properties for the org, but not "my" tasks', async () => {
        await render();
        expect(api.getOrgServiceTasks).toHaveBeenCalledWith('havenwood');
        expect(api.getOrgEmployees).toHaveBeenCalledWith('havenwood');
        expect(api.getProperties).toHaveBeenCalledWith('havenwood');
        expect(api.getMyServiceTasks).not.toHaveBeenCalled();
      });

      it('should show a loading message until every request completes', async () => {
        const employees = new Subject<OrgEmployee[]>();
        await render({ employees });
        expect(text(el)).toContain('Loading assignments...');

        employees.next(EMPLOYEES);
        employees.complete();
        await stable();
        expect(text(el)).not.toContain('Loading assignments...');
        expect(rows()).toHaveLength(3);
      });

      it.each([
        ['tasks', { tasks: throwError(() => new Error('Forbidden resource')) }],
        ['employees', { employees: throwError(() => new Error('Forbidden resource')) }],
        ['properties', { properties: throwError(() => new Error('Forbidden resource')) }],
      ])('should show the error when loading %s fails', async (_label, opts) => {
        await render(opts);
        expect(errorText()).toBe('Forbidden resource');
        expect(text(el)).not.toContain('Loading assignments...');
      });

      it('should fall back to a generic load error', async () => {
        await render({ tasks: throwError(() => new Error('')) });
        expect(errorText()).toBe('Failed to load service assignments.');
      });

      it('should reload when the org changes', async () => {
        await render();
        activeOrg.set('palmetto-pearl');
        await stable();
        expect(api.getOrgServiceTasks).toHaveBeenLastCalledWith('palmetto-pearl');
        expect(text(el)).toContain('Active org: palmetto-pearl');
      });

      it('should clear the previous error on reload', async () => {
        await render({ tasks: throwError(() => new Error('boom')) });
        api.getOrgServiceTasks.mockReturnValue(of(TASKS));
        activeOrg.set('palmetto-pearl');
        await stable();
        expect(errorText()).toBe('');
      });

      it('should switch to the employee view when maintenance:manage is revoked', async () => {
        await render();
        entitlements.set(new Set(['maintenance:read']));
        await stable();
        expect(heading()).toBe('My Service Assignments');
        expect(api.getMyServiceTasks).toHaveBeenCalledWith('havenwood');
      });

      // Likely race: each org change subscribes without cancelling the previous load,
      // so a slow response for the old org can overwrite the new org's tasks.
      // Flip to `it` once the load is cancelled on org change (e.g. switchMap).
      it.fails('should ignore a late response for the previous org', async () => {
        const slow = new Subject<ServiceTask[]>();
        await render({ tasks: slow });
        api.getOrgServiceTasks.mockReturnValue(of([task('pp', { title: 'Palmetto task' })]));
        activeOrg.set('palmetto-pearl');
        await stable();

        slow.next(TASKS);
        slow.complete();
        await stable();
        expect(titles()).toEqual(['Palmetto task']);
      });
    });

    describe('header', () => {
      it('should point to Ops for assigning new work instead of a create form', async () => {
        await render();
        const link = el.querySelector('a[href="/ops"]');
        expect(text(link)).toBe('Ops');
        expect(text(link?.parentElement)).toBe('To assign new work, open a property on Ops.');
        expect(text(el)).not.toContain('New Assignment');
        expect(button('Create Assignment')).toBeUndefined();
      });

      it('should show open, in-progress, completed and unassigned counts', async () => {
        await render();
        // t2 is the only task that is unassigned and not completed; t3 is unassigned but completed.
        expect(tiles()).toEqual(['Open: 1', 'In Progress: 1', 'Completed: 1', 'Unassigned: 1']);
      });

      it('should count every task regardless of search and filters', async () => {
        await render();
        await search('sink');
        await chooseIn('Status', 'Open');
        expect(rows()).toHaveLength(1);
        expect(tiles()).toEqual(['Open: 1', 'In Progress: 1', 'Completed: 1', 'Unassigned: 1']);
      });

      it('should update the counts after a status change or reassignment', async () => {
        await render();
        await choose(statusSelect(0), 'Completed');
        expect(tiles()).toEqual(['Open: 0', 'In Progress: 1', 'Completed: 2', 'Unassigned: 1']);

        await choose(assigneeSelect(1), 'Bea');
        expect(tiles()).toEqual(['Open: 0', 'In Progress: 1', 'Completed: 2', 'Unassigned: 0']);
      });
    });

    describe('task table', () => {
      it('should render headers and one row per task', async () => {
        await render();
        expect(Array.from(el.querySelectorAll('th')).map(text)).toEqual([
          'Property', 'Task', 'Type', 'Priority', 'Assigned To', 'Status', 'Actions',
        ]);
        expect(table()).toEqual([
          ['412 Oakridge Trail Austin, TX', 'Fix sink / Leaky trap', 'Maintenance', 'Normal', 'Al', 'Open', 'Delete'],
          ['118 Maple Round Rock, TX', 'Turnover clean', 'Cleaning', 'High', 'Unassigned', 'In Progress', 'Delete'],
          ['412 Oakridge Trail Austin, TX', 'Replace filter', 'Maintenance', 'Normal', 'Unassigned', 'Completed', 'Delete'],
        ]);
      });

      it('should hide the Actions header text visually but keep it for screen readers', async () => {
        await render();
        const th = el.querySelector('th.mat-column-actions');
        expect(th?.querySelector('.cdk-visually-hidden')?.textContent).toBe('Actions');
      });

      it("should show the property's image", async () => {
        await render();
        const img = cell(1, 'property')?.querySelector('img');
        expect(img?.getAttribute('src')).toBe('/img/hw-2.jpg');
        expect(img?.getAttribute('alt')).toBe('118 Maple');
      });

      it('should show only the task property name when the property is not in the listing', async () => {
        await render({ tasks: [task('x', { propertyId: 'gone', propertyName: 'Old Cabin' })] });
        expect(cell(0, 'property')?.querySelector('img')).toBeNull();
        expect(text(cell(0, 'property'))).toBe('Old Cabin');
      });

      it('should highlight only high-priority chips', async () => {
        await render();
        const highlighted = (row: number) =>
          cell(row, 'priority')?.querySelector('mat-chip')?.classList.contains('mat-mdc-chip-highlighted');
        expect([0, 1, 2].map(highlighted)).toEqual([false, true, false]);
      });

      it('should name each row select by its current value', async () => {
        await render();
        const name = (select: Element | null | undefined) =>
          text(document.getElementById(select!.getAttribute('aria-labelledby')!));
        expect(name(statusSelect(0))).toBe('Open');
        expect(name(assigneeSelect(0))).toBe('Al');
      });

      // Real a11y gap: the template sets [attr.aria-label] on each row mat-select, but
      // MatSelect's own host binding writes aria-label from its `aria-label` input
      // (null here), so the label is dropped and screen readers hear only "Open"/"Al"
      // with no task context. Flip to `it` once the template binds [aria-label] instead.
      it.fails('should label each row select with the task title', async () => {
        await render();
        expect(statusSelect(0)?.getAttribute('aria-label')).toBe('Status for Fix sink');
        expect(assigneeSelect(0)?.getAttribute('aria-label')).toBe('Assignee for Fix sink');
      });

      it('should offer every employee as an assignee', async () => {
        await render();
        (assigneeSelect(0)!.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
        await stable();
        expect(Array.from(document.querySelectorAll('.cdk-overlay-container mat-option')).map(text)).toEqual([
          'Unassigned', 'Al', 'Bea',
        ]);
      });

      it('should show the empty message when there are no tasks', async () => {
        await render({ tasks: [] });
        expect(text(el)).toContain('No service assignments match the current filters.');
        expect(el.querySelector('table')).toBeNull();
        expect(el.querySelector('mat-paginator')).toBeNull();
      });

      it('should update status from the row select', async () => {
        await render();
        await choose(statusSelect(0), 'Completed');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't1', status: 'COMPLETED' });
        expect(table()[0][5]).toBe('Completed');
      });

      it('should reassign from the row select', async () => {
        await render();
        await choose(assigneeSelect(1), 'Bea');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't2', assignedTo: 'e2' });
      });

      it('should unassign by choosing Unassigned', async () => {
        await render();
        await choose(assigneeSelect(0), 'Unassigned');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't1', assignedTo: null });
      });

      it.each([
        ['status', statusSelect, 'Completed', 'Open', 'Failed to update status.'],
        ['assignee', assigneeSelect, 'Bea', 'Al', 'Failed to reassign task.'],
      ])('should show the API error, or a fallback, when the %s update fails', async (_label, select, first, second, fallback) => {
        await render();
        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('Assignee must be an employee in this organization.')));
        await choose(select(0), first);
        expect(errorText()).toBe('Assignee must be an employee in this organization.');

        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('')));
        await choose(select(1), second);
        expect(errorText()).toBe(fallback);
      });

      // Likely UI bug: a failed reassign leaves the select showing the new employee,
      // because the [value] binding never changes so Angular doesn't reset it.
      // Flip to `it` once the select is reverted on failure.
      it.fails('should revert the assignee select when reassigning fails', async () => {
        await render();
        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('nope')));
        await choose(assigneeSelect(0), 'Bea');
        expect(table()[0][4]).toBe('Al');
      });
    });

    describe('deleting a task', () => {
      const deleteButton = (row: number) => button('Delete', cell(row, 'actions')!)!;
      const overlay = () => document.querySelector('.cdk-overlay-container');
      const dialogEl = () => overlay()?.querySelector('tpma-delete-service-task-dialog') ?? null;
      const snackText = () => text(overlay()?.querySelector('mat-snack-bar-container'));
      /** Stubs MatDialog.open; each open gets its own afterClosed stream, and close() resolves the latest. */
      function stubDialog() {
        const streams: Subject<boolean | undefined>[] = [];
        const open = vi.spyOn(TestBed.inject(MatDialog), 'open').mockImplementation(() => {
          const closed = new Subject<boolean | undefined>();
          streams.push(closed);
          return { afterClosed: () => closed } as never;
        });
        const snack = vi.spyOn(TestBed.inject(MatSnackBar), 'open');
        return {
          open,
          snack,
          close: async (value?: boolean) => {
            const closed = streams.at(-1)!;
            closed.next(value);
            closed.complete();
            await stable();
          },
        };
      }
      async function deleteRow(dialog: ReturnType<typeof stubDialog>, row: number) {
        deleteButton(row).click();
        await dialog.close(true);
      }

      it('should label each Delete button with the task title', async () => {
        await render();
        expect(rows().map((_, i) => deleteButton(i).getAttribute('aria-label'))).toEqual([
          'Delete Fix sink', 'Delete Turnover clean', 'Delete Replace filter',
        ]);
      });

      it('should open the confirmation dialog for the clicked task without calling the API', async () => {
        await render();
        const { open } = stubDialog();
        deleteButton(1).click();
        expect(open).toHaveBeenCalledExactlyOnceWith(DeleteServiceTaskDialog, { data: TASKS[1], width: '420px' });
        expect(api.deleteServiceTask).not.toHaveBeenCalled();
      });

      it('should open the dialog for the row on the current page', async () => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        const { open } = stubDialog();
        deleteButton(1).click();
        expect((open.mock.calls[0][1] as { data: ServiceTask }).data.id).toBe('p12');
      });

      it.each([false, undefined])('should keep every row and show no snackbar when the dialog closes with %j', async (result) => {
        await render();
        const dialog = stubDialog();
        deleteButton(0).click();
        await dialog.close(result);
        expect(rows()).toHaveLength(3);
        expect(dialog.snack).not.toHaveBeenCalled();
      });

      it('should remove the row and show a snackbar when the dialog confirms the delete', async () => {
        await render();
        const dialog = stubDialog();
        await deleteRow(dialog, 1);
        expect(titles()).toEqual(['Fix sink', 'Replace filter']);
        expect(dialog.snack).toHaveBeenCalledExactlyOnceWith('Assignment deleted.', 'Dismiss', { duration: 4000 });
      });

      it('should leave the API call to the dialog', async () => {
        await render();
        await deleteRow(stubDialog(), 1);
        expect(api.deleteServiceTask).not.toHaveBeenCalled();
      });

      it('should update the counts after a delete', async () => {
        await render();
        await deleteRow(stubDialog(), 1);
        expect(tiles()).toEqual(['Open: 1', 'In Progress: 0', 'Completed: 1', 'Unassigned: 0']);
      });

      it('should show the empty message after deleting the last task', async () => {
        await render({ tasks: [TASKS[0]] });
        await deleteRow(stubDialog(), 0);
        expect(text(el)).toContain('No service assignments match the current filters.');
        expect(el.querySelector('table')).toBeNull();
      });

      it('should stay on the current page when tasks remain on it', async () => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        await deleteRow(stubDialog(), 0);
        expect(titles()).toEqual(['Job 12']);
        expect(await rangeLabel()).toBe('11 – 11 of 11');
      });

      it('should go back a page after deleting the only task on the last page', async () => {
        await render({ tasks: MANY.slice(0, 11) });
        await (await paginator()).goToNextPage();
        await deleteRow(stubDialog(), 0);
        expect(await rangeLabel()).toBe('1 – 10 of 10');
        expect(titles()[0]).toBe('Job 1');
      });

      it('should page by the filtered count when a search is active', async () => {
        // 13 tasks, 12 match "job". After two deletes, 11 tasks remain (still 2 pages)
        // but only 10 match, so the page must come back to the first one.
        await render({ tasks: [...MANY, task('x', { title: 'Other' })] });
        await search('job');
        await (await paginator()).goToNextPage();
        expect(titles()).toEqual(['Job 11', 'Job 12']);
        const dialog = stubDialog();
        await deleteRow(dialog, 0);
        await deleteRow(dialog, 0);
        expect(await rangeLabel()).toBe('1 – 10 of 10');
        expect(titles()[0]).toBe('Job 1');
      });

      describe('with the real dialog', () => {
        const dialogButton = (label: string) => button(label, dialogEl()!);
        async function openFor(row: number) {
          deleteButton(row).click();
          await stable();
        }

        it('should name the task and its property', async () => {
          await render();
          await openFor(1);
          expect(text(dialogEl()?.querySelector('h2'))).toBe('Delete assignment?');
          expect(text(dialogEl()?.querySelector('mat-dialog-content'))).toBe(
            'Turnover clean at 118 Maple will be permanently removed.',
          );
        });

        it('should delete end to end: call the API, close, drop the row and show the snackbar', async () => {
          await render();
          await openFor(1);
          dialogButton('Delete')!.click();
          await stable();
          expect(api.deleteServiceTask).toHaveBeenCalledExactlyOnceWith('t2');
          expect(dialogEl()).toBeNull();
          expect(titles()).toEqual(['Fix sink', 'Replace filter']);
          expect(snackText()).toContain('Assignment deleted.');
        });

        it('should close on Cancel without deleting', async () => {
          await render();
          await openFor(0);
          dialogButton('Cancel')!.click();
          await stable();
          expect(dialogEl()).toBeNull();
          expect(api.deleteServiceTask).not.toHaveBeenCalled();
          expect(rows()).toHaveLength(3);
          expect(overlay()?.querySelector('mat-snack-bar-container')).toBeNull();
        });

        it('should keep the dialog open and the row in place when the delete fails', async () => {
          await render();
          api.deleteServiceTask.mockReturnValueOnce(throwError(() => new Error('Service task not found.')));
          await openFor(0);
          dialogButton('Delete')!.click();
          await stable();
          expect(text(dialogEl()?.querySelector('[role="alert"]'))).toBe('Service task not found.');
          expect(rows()).toHaveLength(3);
          expect(errorText()).toBe('');
        });

        it('should label the open dialog with its title and have no axe violations', async () => {
          await render();
          await openFor(0);
          const container = overlay()!.querySelector('[role="dialog"]')!;
          expect(text(document.getElementById(container.getAttribute('aria-labelledby')!))).toBe('Delete assignment?');
          expect(await a11yViolations(overlay()!)).toEqual([]);
        });
      });
    });

    describe('search and filters', () => {
      it.each([
        ['property name', 'maple', ['Turnover clean']],
        ['task title', 'filter', ['Replace filter']],
        ['assignee name', 'rivera', ['Fix sink']],
      ])('should search by %s', async (_label, query, expected) => {
        await render({ tasks: [{ ...TASKS[0], assignedToName: 'Al Rivera' }, TASKS[1], TASKS[2]] });
        await search(query);
        expect(titles()).toEqual(expected);
      });

      it('should ignore case and surrounding spaces in the search', async () => {
        await render();
        await search('  FIX SINK  ');
        expect(titles()).toEqual(['Fix sink']);
      });

      it('should not search notes', async () => {
        await render();
        await search('leaky');
        expect(rows()).toHaveLength(0);
        expect(text(el)).toContain('No service assignments match the current filters.');
      });

      it('should show every task again when the search is cleared', async () => {
        await render();
        await search('maple');
        await search('');
        expect(rows()).toHaveLength(3);
      });

      it('should filter by type', async () => {
        await render();
        await chooseIn('Type', 'Cleaning');
        expect(titles()).toEqual(['Turnover clean']);
        await chooseIn('Type', 'All types');
        expect(rows()).toHaveLength(3);
      });

      it('should filter by status', async () => {
        await render();
        await chooseIn('Status', 'Completed');
        expect(titles()).toEqual(['Replace filter']);
        await chooseIn('Status', 'All statuses');
        expect(rows()).toHaveLength(3);
      });

      it('should combine search and filters', async () => {
        await render();
        await search('oakridge');
        expect(titles()).toEqual(['Fix sink', 'Replace filter']);
        await chooseIn('Status', 'Open');
        expect(titles()).toEqual(['Fix sink']);
        await chooseIn('Type', 'Cleaning');
        expect(text(el)).toContain('No service assignments match the current filters.');
      });

      it('should reset search and filters when the org changes', async () => {
        await render();
        await search('maple');
        await chooseIn('Type', 'Cleaning');
        await chooseIn('Status', 'In Progress');

        activeOrg.set('palmetto-pearl');
        await stable();
        expect(searchInput()?.value).toBe('');
        expect(selectValue(field('Type')?.querySelector('mat-select'))).toBe('All types');
        expect(selectValue(field('Status')?.querySelector('mat-select'))).toBe('All statuses');
        expect(rows()).toHaveLength(3);
      });
    });

    describe('pagination', () => {
      it('should show the first 10 tasks', async () => {
        await render({ tasks: MANY });
        expect(rows()).toHaveLength(10);
        expect(await rangeLabel()).toBe('1 – 10 of 12');
      });

      it('should show the rest on the next page', async () => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        expect(titles()).toEqual(['Job 11', 'Job 12']);
        expect(await rangeLabel()).toBe('11 – 12 of 12');
      });

      it('should show more tasks per page when the page size changes', async () => {
        await render({ tasks: MANY });
        await choose(el.querySelector('mat-paginator mat-select'), '25');
        expect(rows()).toHaveLength(12);
        expect(await rangeLabel()).toBe('1 – 12 of 12');
      });

      it('should count only filtered tasks', async () => {
        await render({ tasks: MANY });
        await search('job 1');
        // "Job 1", "Job 10", "Job 11", "Job 12"
        expect(await rangeLabel()).toBe('1 – 4 of 4');
      });

      it.each([
        ['searching', () => search('job')],
        ['filtering by type', () => chooseIn('Type', 'Maintenance')],
        ['filtering by status', () => chooseIn('Status', 'Open')],
      ])('should go back to the first page when %s', async (_label, act) => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        await act();
        expect(await rangeLabel()).toBe('1 – 10 of 12');
        expect(titles()[0]).toBe('Job 1');
      });

      it('should go back to the first page when the org changes', async () => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        activeOrg.set('palmetto-pearl');
        await stable();
        expect(await rangeLabel()).toBe('1 – 10 of 12');
      });

      it('should stay on the current page after updating a task on it', async () => {
        await render({ tasks: MANY });
        await (await paginator()).goToNextPage();
        api.updateServiceTask.mockReturnValueOnce(of({ ...MANY[10], status: 'COMPLETED' }));
        await choose(statusSelect(0), 'Completed');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 'p11', status: 'COMPLETED' });
        expect(titles()).toEqual(['Job 11', 'Job 12']);
      });
    });
  });

  describe('employee view (maintenance:read only)', () => {
    const MINE = [
      task('m1', { title: 'Fix sink', status: 'OPEN', notes: 'Leaky trap' }),
      task('m2', { title: 'Turnover clean', type: 'CLEANING', priority: 'HIGH', status: 'IN_PROGRESS', propertyName: '118 Maple' }),
      task('m3', { title: 'Replace filter', status: 'COMPLETED' }),
    ];
    const renderEmployee = (opts: Parameters<typeof render>[0] = {}) => render({ manage: false, myTasks: MINE, ...opts });
    const noteInput = (id: string) => el.querySelector<HTMLInputElement>(`#task-notes-${id}`);

    it('should show the employee heading and only load their tasks', async () => {
      await renderEmployee();
      expect(heading()).toBe('My Service Assignments');
      expect(api.getMyServiceTasks).toHaveBeenCalledWith('havenwood');
      expect(api.getOrgServiceTasks).not.toHaveBeenCalled();
      expect(api.getOrgEmployees).not.toHaveBeenCalled();
      expect(api.getProperties).not.toHaveBeenCalled();
    });

    it('should hide the Ops link, counts, search, filters, table and paginator', async () => {
      await renderEmployee();
      expect(el.querySelector('a[href="/ops"]')).toBeNull();
      expect(text(el)).not.toContain('Unassigned');
      expect(searchInput()).toBeNull();
      expect(field('Type')).toBeUndefined();
      expect(field('Status')).toBeUndefined();
      expect(el.querySelector('table')).toBeNull();
      expect(el.querySelector('mat-paginator')).toBeNull();
    });

    it('should not offer to delete tasks', async () => {
      await renderEmployee();
      expect(button('Delete')).toBeUndefined();
      expect(el.querySelector('button[aria-label^="Delete"]')).toBeNull();
    });

    it('should render a card per task with type, priority and status chips', async () => {
      await renderEmployee();
      expect(cards().map(({ title, property, chips }) => ({ title, property, chips }))).toEqual([
        { title: 'Fix sink', property: '412 Oakridge Trail', chips: ['MAINTENANCE', 'NORMAL', 'OPEN'] },
        { title: 'Turnover clean', property: '118 Maple', chips: ['CLEANING', 'HIGH', 'IN_PROGRESS'] },
        { title: 'Replace filter', property: '412 Oakridge Trail', chips: ['MAINTENANCE', 'NORMAL', 'COMPLETED'] },
      ]);
    });

    it('should show every task without paging', async () => {
      await renderEmployee({ myTasks: MANY });
      expect(cards()).toHaveLength(12);
    });

    it('should offer actions that match each status', async () => {
      await renderEmployee();
      expect(cards().map((c) => c.buttons)).toEqual([
        ['Start Work', 'Mark Completed', 'Save Notes'],
        ['Mark Completed', 'Save Notes'],
        ['Reopen', 'Save Notes'],
      ]);
    });

    it.each([
      [0, 'Start Work', 'm1', 'IN_PROGRESS'],
      [1, 'Mark Completed', 'm2', 'COMPLETED'],
      [2, 'Reopen', 'm3', 'OPEN'],
    ] as const)('should update status from card %i via %s', async (index, label, id, status) => {
      await renderEmployee();
      api.updateServiceTask.mockReturnValue(of({ ...MINE[index], status }));
      button(label, cards()[index].el)!.click();
      await stable();
      expect(api.updateServiceTask).toHaveBeenCalledWith({ id, status });
      expect(cards()[index].chips[2]).toBe(status);
    });

    it('should prefill notes drafts from the loaded tasks', async () => {
      await renderEmployee();
      expect(noteInput('m1')?.value).toBe('Leaky trap');
      expect(noteInput('m2')?.value).toBe('');
    });

    it('should save the edited notes for that task only', async () => {
      await renderEmployee();
      await type(noteInput('m2'), 'Done, see photos');
      button('Save Notes', cards()[1].el)!.click();
      await stable();
      expect(api.updateServiceTask).toHaveBeenCalledTimes(1);
      expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 'm2', notes: 'Done, see photos' });
    });

    it('should send untrimmed notes and leave trimming to the API', async () => {
      await renderEmployee();
      await type(noteInput('m1'), '  spaced  ');
      button('Save Notes', cards()[0].el)!.click();
      await stable();
      expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 'm1', notes: '  spaced  ' });
    });

    it.each([
      ['status', 'Start Work', 'Failed to update status.'],
      ['notes', 'Save Notes', 'Failed to save notes.'],
    ])('should show the API error, or a fallback, when saving %s fails', async (_label, label, fallback) => {
      await renderEmployee();
      api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('Employees can only update tasks assigned to them.')));
      button(label, cards()[0].el)!.click();
      await stable();
      expect(errorText()).toBe('Employees can only update tasks assigned to them.');
      expect(cards()[0].chips[2]).toBe('OPEN');

      api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('')));
      button(label, cards()[0].el)!.click();
      await stable();
      expect(errorText()).toBe(fallback);
    });

    it('should show the empty message when nothing is assigned', async () => {
      await renderEmployee({ myTasks: [] });
      expect(text(el)).toContain('No service assignments assigned to you for this org.');
    });

    it('should show a loading message until tasks arrive', async () => {
      const pending = new Subject<ServiceTask[]>();
      await renderEmployee({ myTasks: pending });
      expect(text(el)).toContain('Loading your assignments...');
      pending.next(MINE);
      await stable();
      expect(cards()).toHaveLength(3);
    });

    it('should show the error, or a fallback, when loading fails', async () => {
      await renderEmployee({ myTasks: throwError(() => new Error('Forbidden resource')) });
      expect(errorText()).toBe('Forbidden resource');

      TestBed.resetTestingModule();
      await renderEmployee({ myTasks: throwError(() => new Error('')) });
      expect(errorText()).toBe('Failed to load your assignments.');
    });

    it('should reload for the new org', async () => {
      await renderEmployee();
      activeOrg.set('palmetto-pearl');
      await stable();
      expect(api.getMyServiceTasks).toHaveBeenLastCalledWith('palmetto-pearl');
    });
  });

  describe('accessibility (axe)', () => {
    it('should have no violations in the manager view', async () => {
      await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations in the manager view with more than one page', async () => {
      await render({ tasks: MANY });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations in the manager view with no matches', async () => {
      await render({ tasks: [] });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations in the employee view', async () => {
      await render({ manage: false });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('should have no violations with an error shown', async () => {
      await render({ tasks: throwError(() => new Error('boom')) });
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
