import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsPropertyListing, OrgEmployee, ServiceTask } from '../ops-api.service';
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

const property = (id: string, name: string) => ({ id, name }) as OpsPropertyListing;

const TASKS = [
  task('t1', { title: 'Fix sink', assignedTo: 'e1', assignedToName: 'Al', notes: 'Leaky trap' }),
  task('t2', { title: 'Turnover clean', type: 'CLEANING', priority: 'HIGH', status: 'IN_PROGRESS', propertyId: 'hw-2', propertyName: '118 Maple' }),
  task('t3', { title: 'Replace filter', status: 'COMPLETED' }),
];
const EMPLOYEES: OrgEmployee[] = [
  { sub: 'e1', name: 'Al', email: 'al@x.test' },
  { sub: 'e2', name: 'Bea', email: 'bea@x.test' },
];
const PROPERTIES = [property('hw-1', '412 Oakridge Trail'), property('hw-2', '118 Maple')];

type Reply<T> = T | Observable<T>;
const asObs = <T,>(r: Reply<T>) => (r instanceof Observable ? r : of(r));

describe('Maintenance', () => {
  let fixture: ComponentFixture<Maintenance>;
  let el: HTMLElement;
  let activeOrg: WritableSignal<string | null>;
  let entitlements: WritableSignal<Set<string>>;
  let api: {
    getOrgServiceTasks: ReturnType<typeof vi.fn>;
    getOrgEmployees: ReturnType<typeof vi.fn>;
    getProperties: ReturnType<typeof vi.fn>;
    getMyServiceTasks: ReturnType<typeof vi.fn>;
    createServiceTask: ReturnType<typeof vi.fn>;
    updateServiceTask: ReturnType<typeof vi.fn>;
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
      createServiceTask: vi.fn((input) => of(task('new', { ...input, propertyName: 'x' }))),
      updateServiceTask: vi.fn(({ id, ...changes }) => of({ ...(TASKS.find((t) => t.id === id) ?? task(id)), ...changes })),
    };

    TestBed.configureTestingModule({
      imports: [Maintenance],
      providers: [
        { provide: OrgThemeService, useValue: { activeOrg, setOrg: vi.fn() } },
        { provide: AuthService, useValue: { hasEntitlement: (e: string) => entitlements().has(e) } },
        { provide: OpsApiService, useValue: api },
      ],
    });
    fixture = TestBed.createComponent(Maintenance);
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
  /** [property, type, title, priority, assignee, status, notes] per table row. */
  const table = () =>
    rows().map((tr) =>
      Array.from(tr.querySelectorAll('td')).map((td) => (td.querySelector('mat-select') ? selectValue(td) : text(td))),
    );
  const cards = () =>
    Array.from(el.querySelectorAll('section > div > mat-card')).map((card) => ({
      title: text(card.querySelector('mat-card-title')),
      property: text(card.querySelector('mat-card-subtitle')),
      chips: Array.from(card.querySelectorAll('mat-chip')).map(text),
      buttons: Array.from(card.querySelectorAll('mat-card-actions button')).map(text),
      el: card,
    }));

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
  const titleInput = () => el.querySelector<HTMLInputElement>('#new-task-title');
  const notesInput = () => el.querySelector<HTMLInputElement>('#new-task-notes');
  const createButton = () => button('Create Assignment');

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
      expect(text(el)).toContain('No service assignments match the current filter.');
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
        expect(table().map((r) => r[2])).toEqual(['Palmetto task']);
      });
    });

    describe('task table', () => {
      it('should render headers and one row per task', async () => {
        await render();
        expect(Array.from(el.querySelectorAll('th')).map(text)).toEqual([
          'Property', 'Type', 'Task', 'Priority', 'Assigned To', 'Status', 'Notes',
        ]);
        expect(table()).toEqual([
          ['412 Oakridge Trail', 'MAINTENANCE', 'Fix sink', 'NORMAL', 'Al', 'Open', 'Leaky trap'],
          ['118 Maple', 'CLEANING', 'Turnover clean', 'HIGH', 'Unassigned', 'In Progress', '—'],
          ['412 Oakridge Trail', 'MAINTENANCE', 'Replace filter', 'NORMAL', 'Unassigned', 'Completed', '—'],
        ]);
      });

      it('should show the empty message when there are no tasks', async () => {
        await render({ tasks: [] });
        expect(text(el)).toContain('No service assignments match the current filter.');
        expect(el.querySelector('table')).toBeNull();
      });

      it('should filter by type', async () => {
        await render();
        await chooseIn('Filter type', 'Cleaning');
        expect(table().map((r) => r[2])).toEqual(['Turnover clean']);
        await chooseIn('Filter type', 'All types');
        expect(rows()).toHaveLength(3);
      });

      it('should filter by status', async () => {
        await render();
        await chooseIn('Filter status', 'Completed');
        expect(table().map((r) => r[2])).toEqual(['Replace filter']);
      });

      it('should combine filters and show the empty message when nothing matches', async () => {
        await render();
        await chooseIn('Filter type', 'Cleaning');
        await chooseIn('Filter status', 'Open');
        expect(text(el)).toContain('No service assignments match the current filter.');
      });

      it('should update status from the row select', async () => {
        await render();
        await choose(rows()[0].querySelector('mat-select[aria-label="Task status"]'), 'Completed');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't1', status: 'COMPLETED' });
        expect(table()[0][5]).toBe('Completed');
      });

      it('should reassign from the row select', async () => {
        await render();
        await choose(rows()[1].querySelector('mat-select[aria-label="Assigned employee"]'), 'Bea');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't2', assignedTo: 'e2' });
      });

      it('should unassign by choosing Unassigned', async () => {
        await render();
        await choose(rows()[0].querySelector('mat-select[aria-label="Assigned employee"]'), 'Unassigned');
        expect(api.updateServiceTask).toHaveBeenCalledWith({ id: 't1', assignedTo: null });
      });

      it.each([
        ['status', 'Task status', 'Completed', 'Failed to update status.'],
        ['assignee', 'Assigned employee', 'Bea', 'Failed to reassign task.'],
      ])('should show the API error, or a fallback, when the %s update fails', async (_label, aria, option, fallback) => {
        await render();
        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('Assignee must be an employee in this organization.')));
        await choose(rows()[0].querySelector(`mat-select[aria-label="${aria}"]`), option);
        expect(errorText()).toBe('Assignee must be an employee in this organization.');

        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('')));
        await choose(rows()[1].querySelector(`mat-select[aria-label="${aria}"]`), option === 'Bea' ? 'Al' : 'Open');
        expect(errorText()).toBe(fallback);
      });

      // Likely UI bug: a failed reassign leaves the select showing the new employee,
      // because the [value] binding never changes so Angular doesn't reset it.
      // Flip to `it` once the select is reverted on failure.
      it.fails('should revert the assignee select when reassigning fails', async () => {
        await render();
        api.updateServiceTask.mockReturnValueOnce(throwError(() => new Error('nope')));
        await choose(rows()[0].querySelector('mat-select[aria-label="Assigned employee"]'), 'Bea');
        expect(table()[0][4]).toBe('Al');
      });
    });

    describe('creating an assignment', () => {
      it('should default the property to the first one and offer every employee', async () => {
        await render();
        expect(selectValue(field('Property')?.querySelector('mat-select'))).toBe('412 Oakridge Trail');
        expect(selectValue(field('Type')?.querySelector('mat-select'))).toBe('Maintenance');
        expect(selectValue(field('Priority')?.querySelector('mat-select'))).toBe('Normal');

        (field('Assign to')!.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
        await stable();
        expect(Array.from(document.querySelectorAll('.cdk-overlay-container mat-option')).map(text)).toEqual([
          'Unassigned', 'Al', 'Bea',
        ]);
      });

      it('should disable Create until a non-blank title is entered', async () => {
        await render();
        expect(createButton()?.disabled).toBe(true);
        await type(titleInput(), '   ');
        expect(createButton()?.disabled).toBe(true);
        await type(titleInput(), 'Fix door');
        expect(createButton()?.disabled).toBe(false);
      });

      it('should keep Create disabled when the org has no properties', async () => {
        await render({ properties: [] });
        await type(titleInput(), 'Fix door');
        expect(createButton()?.disabled).toBe(true);
      });

      it('should create with the chosen fields, trimmed, and add the task to the top', async () => {
        await render();
        await chooseIn('Property', '118 Maple');
        await chooseIn('Type', 'Cleaning');
        await chooseIn('Priority', 'High');
        await chooseIn('Assign to', 'Bea');
        await type(titleInput(), '  Deep clean  ');
        await type(notesInput(), '  bring supplies ');
        createButton()!.click();
        await stable();

        expect(api.createServiceTask).toHaveBeenCalledWith({
          propertyId: 'hw-2',
          type: 'CLEANING',
          priority: 'HIGH',
          title: 'Deep clean',
          assignedTo: 'e2',
          notes: 'bring supplies',
        });
        expect(table()[0][2]).toBe('Deep clean');
        expect(rows()).toHaveLength(4);
      });

      it('should send null assignee and notes when left blank', async () => {
        await render();
        await type(titleInput(), 'Fix door');
        await type(notesInput(), '   ');
        createButton()!.click();
        await stable();
        expect(api.createServiceTask).toHaveBeenCalledWith(
          expect.objectContaining({ propertyId: 'hw-1', type: 'MAINTENANCE', priority: 'NORMAL', assignedTo: null, notes: null }),
        );
      });

      it('should reset title, notes and assignee, but keep property, type and priority', async () => {
        await render();
        await chooseIn('Property', '118 Maple');
        await chooseIn('Type', 'Cleaning');
        await chooseIn('Assign to', 'Al');
        await type(titleInput(), 'Deep clean');
        await type(notesInput(), 'x');
        createButton()!.click();
        await stable();

        expect(titleInput()?.value).toBe('');
        expect(notesInput()?.value).toBe('');
        expect(selectValue(field('Assign to')?.querySelector('mat-select'))).toBe('Unassigned');
        expect(selectValue(field('Property')?.querySelector('mat-select'))).toBe('118 Maple');
        expect(selectValue(field('Type')?.querySelector('mat-select'))).toBe('Cleaning');
      });

      it('should disable Create while saving', async () => {
        await render();
        api.createServiceTask.mockReturnValue(new Subject<ServiceTask>());
        await type(titleInput(), 'Fix door');
        createButton()!.click();
        await stable();
        expect(createButton()?.disabled).toBe(true);
      });

      it('should show the error and keep the form when creating fails', async () => {
        await render();
        api.createServiceTask.mockReturnValue(throwError(() => new Error('Title is required.')));
        await type(titleInput(), 'Fix door');
        createButton()!.click();
        await stable();

        expect(errorText()).toBe('Title is required.');
        expect(titleInput()?.value).toBe('Fix door');
        expect(createButton()?.disabled).toBe(false);
        expect(rows()).toHaveLength(3);
      });

      it('should fall back to a generic create error', async () => {
        await render();
        api.createServiceTask.mockReturnValue(throwError(() => new Error('')));
        await type(titleInput(), 'Fix door');
        createButton()!.click();
        await stable();
        expect(errorText()).toBe('Failed to create assignment.');
      });

      // Likely bug: the new-task property is only defaulted when empty, so after
      // switching org it still holds the previous org's property id. Create then
      // targets a property from the other org. Flip to `it` once it resets per org.
      it.fails("should default the property to the new org's first property after switching org", async () => {
        await render();
        api.getProperties.mockReturnValue(of([property('pp-1', 'Emerald Dune Villa')]));
        activeOrg.set('palmetto-pearl');
        await stable();

        await type(titleInput(), 'Fix door');
        createButton()!.click();
        await stable();
        expect(api.createServiceTask).toHaveBeenCalledWith(expect.objectContaining({ propertyId: 'pp-1' }));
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

    it('should hide the create form, filters and table', async () => {
      await renderEmployee();
      expect(text(el)).not.toContain('New Assignment');
      expect(field('Filter type')).toBeUndefined();
      expect(el.querySelector('table')).toBeNull();
    });

    it('should render a card per task with type, priority and status chips', async () => {
      await renderEmployee();
      expect(cards().map(({ title, property, chips }) => ({ title, property, chips }))).toEqual([
        { title: 'Fix sink', property: '412 Oakridge Trail', chips: ['MAINTENANCE', 'NORMAL', 'OPEN'] },
        { title: 'Turnover clean', property: '118 Maple', chips: ['CLEANING', 'HIGH', 'IN_PROGRESS'] },
        { title: 'Replace filter', property: '412 Oakridge Trail', chips: ['MAINTENANCE', 'NORMAL', 'COMPLETED'] },
      ]);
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
