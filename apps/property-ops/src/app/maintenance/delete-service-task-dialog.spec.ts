import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { Observable, of, Subject, throwError } from 'rxjs';
import axe from 'axe-core';
import { OpsApiService, ServiceTask } from '../ops-api.service';
import { DeleteServiceTaskDialog } from './delete-service-task-dialog';

/** Runs axe's WCAG 2.x A/AA rules; color-contrast is off because jsdom has no layout. */
async function a11yViolations(el: Element): Promise<string[]> {
  const { violations } = await axe.run(el, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`);
}

const TASK: ServiceTask = {
  id: 't1',
  org: 'havenwood',
  propertyId: 'hw-1',
  propertyName: '412 Oakridge Trail',
  type: 'MAINTENANCE',
  title: 'Fix sink',
  notes: null,
  priority: 'NORMAL',
  status: 'OPEN',
  assignedTo: null,
  assignedToName: null,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

type Reply<T> = T | Observable<T>;
const asObs = <T,>(r: Reply<T>) => (r instanceof Observable ? r : of(r));

describe('DeleteServiceTaskDialog', () => {
  let fixture: ComponentFixture<DeleteServiceTaskDialog>;
  let el: HTMLElement;
  let dialogRef: { close: ReturnType<typeof vi.fn> };
  let api: { deleteServiceTask: ReturnType<typeof vi.fn> };

  async function render(opts: { del?: Reply<boolean> } = {}) {
    dialogRef = { close: vi.fn() };
    api = { deleteServiceTask: vi.fn(() => asObs(opts.del ?? true)) };
    TestBed.configureTestingModule({
      imports: [DeleteServiceTaskDialog],
      providers: [
        { provide: OpsApiService, useValue: api },
        { provide: MatDialogRef, useValue: dialogRef },
        { provide: MAT_DIALOG_DATA, useValue: TASK },
      ],
    });
    fixture = TestBed.createComponent(DeleteServiceTaskDialog);
    await fixture.whenStable();
    el = fixture.nativeElement;
    return el;
  }

  const stable = () => fixture.whenStable();
  const text = (node: Element | null | undefined) => node?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const buttons = () => Array.from(el.querySelectorAll<HTMLButtonElement>('button'));
  const deleteButton = () => buttons()[1];
  const cancelButton = () => buttons().find((b) => text(b) === 'Cancel')!;
  const alert = () => el.querySelector('[role="alert"]');
  async function confirm() {
    deleteButton().click();
    await stable();
  }

  describe('content', () => {
    it('asks for confirmation and names the task and property', async () => {
      await render();
      expect(text(el.querySelector('h2'))).toBe('Delete assignment?');
      expect(text(el.querySelector('mat-dialog-content strong'))).toBe('Fix sink');
      expect(text(el.querySelector('mat-dialog-content'))).toBe(
        'Fix sink at 412 Oakridge Trail will be permanently removed.',
      );
    });

    it('offers Cancel and Delete, both enabled, with no error', async () => {
      await render();
      expect(buttons().map(text)).toEqual(['Cancel', 'Delete']);
      expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
      expect(alert()).toBeNull();
    });

    it('does not call the API until Delete is pressed', async () => {
      await render();
      expect(api.deleteServiceTask).not.toHaveBeenCalled();
    });
  });

  describe('confirming', () => {
    it('deletes the task by id and closes with true', async () => {
      await render();
      await confirm();
      expect(api.deleteServiceTask).toHaveBeenCalledExactlyOnceWith('t1');
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('closes with true even when the API returns false', async () => {
      await render({ del: false });
      await confirm();
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(true);
    });

    it('disables both buttons and shows "Deleting…" while the delete is in flight', async () => {
      const pending = new Subject<boolean>();
      await render({ del: pending });
      await confirm();
      expect(buttons().map(text)).toEqual(['Cancel', 'Deleting…']);
      expect(buttons().map((b) => b.disabled)).toEqual([true, true]);
      expect(dialogRef.close).not.toHaveBeenCalled();

      pending.next(true);
      await stable();
      expect(dialogRef.close).toHaveBeenCalledWith(true);
    });

    it.each([
      ['the API message', new Error('Service task not found.'), 'Service task not found.'],
      ['a fallback for an empty message', new Error(''), 'Failed to delete assignment.'],
    ])('shows %s on failure, stays open and re-enables the buttons', async (_label, err, message) => {
      await render({ del: throwError(() => err) });
      await confirm();
      expect(text(alert())).toBe(message);
      expect(dialogRef.close).not.toHaveBeenCalled();
      expect(buttons().map(text)).toEqual(['Cancel', 'Delete']);
      expect(buttons().map((b) => b.disabled)).toEqual([false, false]);
    });

    it('clears the previous error when retrying and closes on success', async () => {
      await render();
      api.deleteServiceTask.mockReturnValueOnce(throwError(() => new Error('boom')));
      await confirm();
      expect(text(alert())).toBe('boom');

      const pending = new Subject<boolean>();
      api.deleteServiceTask.mockReturnValueOnce(pending);
      await confirm();
      expect(alert()).toBeNull();

      pending.next(true);
      await stable();
      expect(api.deleteServiceTask).toHaveBeenCalledTimes(2);
      expect(dialogRef.close).toHaveBeenCalledExactlyOnceWith(true);
    });
  });

  describe('cancelling', () => {
    it('closes without a result and without deleting', async () => {
      await render();
      cancelButton().click();
      await stable();
      expect(dialogRef.close).toHaveBeenCalledOnce();
      expect(dialogRef.close.mock.calls[0][0]).toBeFalsy();
      expect(api.deleteServiceTask).not.toHaveBeenCalled();
    });
  });

  describe('accessibility (axe)', () => {
    it('has no violations', async () => {
      await render();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('has no violations with an error shown', async () => {
      await render({ del: throwError(() => new Error('Nope')) });
      await confirm();
      expect(await a11yViolations(el)).toEqual([]);
    });

    it('has no violations while deleting', async () => {
      await render({ del: new Subject<boolean>() });
      await confirm();
      expect(await a11yViolations(el)).toEqual([]);
    });
  });
});
