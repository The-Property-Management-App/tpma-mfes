import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { OpsApiService, OpsPropertyListing, OrgEmployee, ServiceTask } from '../ops-api.service';
import { PropertyServiceDialog } from './property-service-dialog';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

const PROPERTY: OpsPropertyListing = {
  id: 'pp-1',
  org: 'palmetto-pearl',
  name: 'Emerald Dune Villa',
  location: 'Destin, FL',
  type: 'Condo',
  rateLabel: '$325 / night',
  beds: 3,
  baths: 2.5,
  sqft: 1650,
  available: false,
  imageUrl: 'https://img.test/pp-1.webp',
};
const EMPLOYEES: OrgEmployee[] = [
  { sub: 'e1', name: 'Al', email: 'al@x.test' },
  { sub: 'e2', name: 'Bea', email: 'bea@x.test' },
];

type Reply<T> = T | Observable<T>;
const asObs = <T,>(r: Reply<T>) => (r instanceof Observable ? r : of(r));

describe('PropertyServiceDialog', () => {
  let fixture: ComponentFixture<PropertyServiceDialog>;
  let el: HTMLElement;
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let api: { getOrgEmployees: ReturnType<typeof vi.fn>; createServiceTask: ReturnType<typeof vi.fn> };

  async function render(
    opts: { canManage?: boolean; employees?: Reply<OrgEmployee[]>; create?: Reply<ServiceTask> } = {},
  ) {
    dialogRef = { close: vi.fn() };
    api = {
      getOrgEmployees: vi.fn(() => asObs(opts.employees ?? EMPLOYEES)),
      createServiceTask: vi.fn(() => asObs(opts.create ?? ({ id: 'new' } as ServiceTask))),
    };
    TestBed.configureTestingModule({
      imports: [PropertyServiceDialog],
      providers: [
        { provide: OpsApiService, useValue: api },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: { property: PROPERTY, canManage: opts.canManage ?? true } },
      ],
    });
    fixture = TestBed.createComponent(PropertyServiceDialog);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  }

  const stable = () => fixture.whenStable();
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const buttons = () => Array.from(el.querySelectorAll('button')).map(text);
  const assignButton = () =>
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => text(b).startsWith('Assign'));
  const closeButton = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find((b) => text(b) === 'Close')!;
  const titleInput = () => el.querySelector<HTMLInputElement>('#modal-service-title');
  const notesInput = () => el.querySelector<HTMLInputElement>('#modal-service-notes');
  const field = (label: string) =>
    Array.from(el.querySelectorAll('mat-form-field')).find((f) => text(f.querySelector('mat-label')) === label);
  const selectValue = (label: string) => text(field(label)?.querySelector('.mat-mdc-select-value'));
  const chip = (label: string) =>
    Array.from(el.querySelectorAll<HTMLElement>('mat-chip-option')).find((c) => text(c) === label)!;
  const selectedChips = () =>
    Array.from(el.querySelectorAll('mat-chip-option.mat-mdc-chip-selected')).map(text);
  const errorText = () => text(el.querySelector('mat-dialog-content > p'));

  async function type(input: HTMLInputElement | null, value: string) {
    input!.value = value;
    input!.dispatchEvent(new Event('input'));
    await stable();
  }
  async function clickChip(label: string) {
    (chip(label).querySelector('.mdc-evolution-chip__action--primary') as HTMLElement).click();
    await stable();
  }
  /** MatSelectHarness.getOptions() throws "Invalid selector" under jsdom, so pick options via the DOM. */
  async function openSelect(label: string) {
    (field(label)!.querySelector('.mat-mdc-select-trigger') as HTMLElement).click();
    await stable();
    return Array.from(document.querySelectorAll<HTMLElement>('.cdk-overlay-container mat-option'));
  }
  async function choose(label: string, option: string) {
    const found = (await openSelect(label)).find((o) => text(o) === option);
    expect(found, `option "${option}"`).toBeDefined();
    found!.click();
    await stable();
  }
  async function submit() {
    assignButton()!.click();
    await stable();
  }

  describe('property summary', () => {
    it.each([true, false])('shows the property details (canManage=%s)', async (canManage) => {
      await render({ canManage });
      expect(text(el.querySelector('h2'))).toBe('Emerald Dune Villa');
      const img = el.querySelector('img');
      expect(img?.getAttribute('src')).toBe('https://img.test/pp-1.webp');
      expect(img?.getAttribute('alt')).toBe('Emerald Dune Villa');
      expect(text(el)).toContain('Destin, FL');
      expect(text(el)).toContain('3 bd · 2.5 ba · 1650 sq ft · $325 / night');
    });
  });

  describe('without maintenance:manage', () => {
    it('shows only the summary and a Close button', async () => {
      await render({ canManage: false });
      expect(el.querySelector('mat-chip-listbox')).toBeNull();
      expect(titleInput()).toBeNull();
      expect(el.querySelector('mat-select')).toBeNull();
      expect(buttons()).toEqual(['Close']);
    });

    it('does not load employees', async () => {
      await render({ canManage: false });
      expect(api.getOrgEmployees).not.toHaveBeenCalled();
    });
  });

  describe('with maintenance:manage', () => {
    it("loads employees for the property's org", async () => {
      await render();
      expect(api.getOrgEmployees).toHaveBeenCalledExactlyOnceWith('palmetto-pearl');
    });

    it('offers Unassigned plus every employee, defaulting to Unassigned', async () => {
      await render();
      expect(selectValue('Assign to')).toBe('Unassigned');
      expect((await openSelect('Assign to')).map(text)).toEqual(['Unassigned', 'Al', 'Bea']);
    });

    it('offers Normal and High priority, defaulting to Normal', async () => {
      await render();
      expect(selectValue('Priority')).toBe('Normal');
      expect((await openSelect('Priority')).map(text)).toEqual(['Normal', 'High']);
    });

    it.each([
      ['the API message', new Error('Not allowed'), 'Not allowed'],
      ['a fallback for an empty message', new Error(''), 'Failed to load org employees.'],
    ])('shows %s when employees fail to load', async (_label, err, message) => {
      await render({ employees: throwError(() => err) });
      expect(errorText()).toBe(message);
      expect(titleInput()).not.toBeNull();
    });

    it('starts on Maintenance with an empty title', async () => {
      await render();
      expect(selectedChips()).toEqual(['Maintenance']);
      expect(text(field('Maintenance task')?.querySelector('mat-label'))).toBe('Maintenance task');
      expect(titleInput()!.value).toBe('');
      expect(titleInput()!.placeholder).toBe('e.g. Inspect HVAC filter');
      expect(text(assignButton())).toBe('Assign Maintenance');
    });

    it('switches labels and fills "Turnover cleaning" when Cleaning is picked with no title', async () => {
      await render();
      await clickChip('Cleaning');
      expect(selectedChips()).toEqual(['Cleaning']);
      expect(field('Cleaning task')).toBeDefined();
      expect(titleInput()!.placeholder).toBe('e.g. Turnover cleaning');
      expect(titleInput()!.value).toBe('Turnover cleaning');
      expect(text(assignButton())).toBe('Assign Cleaning');
    });

    it('fills "Turnover cleaning" over a whitespace-only title', async () => {
      await render();
      await type(titleInput(), '   ');
      await clickChip('Cleaning');
      expect(titleInput()!.value).toBe('Turnover cleaning');
    });

    it('keeps a typed title when switching to Cleaning', async () => {
      await render();
      await type(titleInput(), 'Fix gate');
      await clickChip('Cleaning');
      expect(titleInput()!.value).toBe('Fix gate');
    });

    it('clears the default cleaning title when switching back to Maintenance', async () => {
      await render();
      await clickChip('Cleaning');
      await clickChip('Maintenance');
      expect(selectedChips()).toEqual(['Maintenance']);
      expect(titleInput()!.value).toBe('');
    });

    it('keeps a custom title when switching back to Maintenance', async () => {
      await render();
      await clickChip('Cleaning');
      await type(titleInput(), 'Deep clean');
      await clickChip('Maintenance');
      expect(titleInput()!.value).toBe('Deep clean');
    });

    it('keeps the current type when the selected chip is clicked again', async () => {
      await render();
      await clickChip('Cleaning');
      await clickChip('Cleaning');
      expect(text(assignButton())).toBe('Assign Cleaning');
      expect(titleInput()!.value).toBe('Turnover cleaning');
    });

    // GAP: clicking the selected chip deselects it in the listbox, but
    // selectType ignores the undefined value, so no chip looks selected while
    // the button still says "Assign Cleaning" and submit sends CLEANING.
    it.fails('keeps the active type chip selected when it is clicked again', async () => {
      await render();
      await clickChip('Cleaning');
      await clickChip('Cleaning');
      expect(selectedChips()).toEqual(['Cleaning']);
    });

    it.each([
      ['empty', ''],
      ['whitespace-only', '   '],
    ])('disables Assign while the title is %s', async (_label, value) => {
      await render();
      await type(titleInput(), value);
      expect(assignButton()!.disabled).toBe(true);
    });

    it('enables Assign once there is a title', async () => {
      await render();
      await type(titleInput(), 'Fix gate');
      expect(assignButton()!.disabled).toBe(false);
    });
  });

  describe('submitting', () => {
    it('creates a maintenance task with defaults and closes with 1', async () => {
      await render();
      await type(titleInput(), '  Fix gate  ');
      await submit();
      expect(api.createServiceTask).toHaveBeenCalledExactlyOnceWith({
        propertyId: 'pp-1',
        type: 'MAINTENANCE',
        title: 'Fix gate',
        priority: 'NORMAL',
        assignedTo: null,
        notes: null,
      });
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(1);
    });

    it('sends the chosen type, priority, assignee and trimmed notes', async () => {
      await render();
      await clickChip('Cleaning');
      await choose('Priority', 'High');
      await choose('Assign to', 'Bea');
      await type(notesInput(), '  Guests leave at 11  ');
      await submit();
      expect(api.createServiceTask).toHaveBeenCalledWith({
        propertyId: 'pp-1',
        type: 'CLEANING',
        title: 'Turnover cleaning',
        priority: 'HIGH',
        assignedTo: 'e2',
        notes: 'Guests leave at 11',
      });
    });

    it('sends null notes when they are whitespace-only', async () => {
      await render();
      await type(titleInput(), 'Fix gate');
      await type(notesInput(), '   ');
      await submit();
      expect(api.createServiceTask.mock.calls[0][0].notes).toBeNull();
    });

    it('sends null when the assignee is set back to Unassigned', async () => {
      await render();
      await type(titleInput(), 'Fix gate');
      await choose('Assign to', 'Al');
      await choose('Assign to', 'Unassigned');
      await submit();
      expect(api.createServiceTask.mock.calls[0][0].assignedTo).toBeNull();
    });

    it('disables Assign while saving and does not close until the task is created', async () => {
      const pending = new Subject<ServiceTask>();
      await render({ create: pending });
      await type(titleInput(), 'Fix gate');
      await submit();
      expect(assignButton()!.disabled).toBe(true);
      expect(dialogRef.close).not.toHaveBeenCalled();

      pending.next({ id: 'new' } as ServiceTask);
      await stable();
      expect(dialogRef.close).toHaveBeenCalledWith(1);
    });

    it('clears an earlier error when submitting', async () => {
      const pending = new Subject<ServiceTask>();
      await render({ employees: throwError(() => new Error('Not allowed')), create: pending });
      await type(titleInput(), 'Fix gate');
      await submit();
      expect(el.querySelector('mat-dialog-content > p')).toBeNull();
    });

    it.each([
      ['the API message', new Error('Property not found'), 'Property not found'],
      ['a fallback for an empty message', new Error(''), 'Failed to assign service task.'],
    ])('shows %s on failure, stays open and keeps the form', async (_label, err, message) => {
      await render({ create: throwError(() => err) });
      await type(titleInput(), 'Fix gate');
      await type(notesInput(), 'Latch');
      await submit();
      expect(errorText()).toBe(message);
      expect(dialogRef.close).not.toHaveBeenCalled();
      expect(titleInput()!.value).toBe('Fix gate');
      expect(notesInput()!.value).toBe('Latch');
      expect(assignButton()!.disabled).toBe(false);
    });
  });

  describe('closing', () => {
    it.each([true, false])('Close dismisses without a created count (canManage=%s)', async (canManage) => {
      await render({ canManage });
      closeButton().click();
      await stable();
      expect(dialogRef.close).toHaveBeenCalledOnce();
      expect(dialogRef.close.mock.calls[0][0]).toBeFalsy();
      expect(api.createServiceTask).not.toHaveBeenCalled();
    });
  });

  describe('accessibility (axe)', () => {
    it.each([true, false])('has no violations (canManage=%s)', async (canManage) => {
      await render({ canManage });
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('has no violations with an error shown', async () => {
      await render({ create: throwError(() => new Error('Nope')) });
      await type(titleInput(), 'Fix gate');
      await submit();
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
