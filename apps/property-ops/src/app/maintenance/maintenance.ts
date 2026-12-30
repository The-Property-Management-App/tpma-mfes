import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatDialog } from '@angular/material/dialog'
import { MatSnackBar } from '@angular/material/snack-bar'
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { DeleteServiceTaskDialog } from './delete-service-task-dialog'
import { forkJoin } from 'rxjs';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import {
  OpsApiService,
  OpsPropertyListing,
  OrgEmployee,
  ServiceTask,
  ServiceTaskStatus,
  ServiceTaskType,
} from '../ops-api.service';

type TypeFilter = 'ALL' | ServiceTaskType;
type StatusFilter = 'ALL' | ServiceTaskStatus;

@Component({
  selector: 'tpma-maintenance',
  imports: [
    FormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './maintenance.html',
})
export class Maintenance {
  private readonly theme = inject(OrgThemeService);
  private readonly auth = inject(AuthService);
  private readonly opsApi = inject(OpsApiService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly activeOrg = this.theme.activeOrg;
  protected readonly canManage = computed(() =>
    this.auth.hasEntitlement('maintenance:manage'),
  );

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly tasks = signal<ServiceTask[]>([]);
  protected readonly employees = signal<OrgEmployee[]>([]);
  protected readonly properties = signal<OpsPropertyListing[]>([]);

  protected readonly searchQuery = signal('');
  protected readonly typeFilter = signal<TypeFilter>('ALL');
  protected readonly statusFilter = signal<StatusFilter>('ALL');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);

  protected readonly noteDrafts = signal<Record<string, string>>({});

  protected readonly displayedColumns = ['property', 'task', 'type', 'priority', 'assignee', 'status', 'actions'];

  protected readonly propertyById = computed(
    () => new Map(this.properties().map((p) => [p.id, p])),
  );

  protected readonly kpis = computed(() => {
    const all = this.tasks();
    return {
      open: all.filter((t) => t.status === 'OPEN').length,
      inProgress: all.filter((t) => t.status === 'IN_PROGRESS').length,
      completed: all.filter((t) => t.status === 'COMPLETED').length,
      unassigned: all.filter((t) => !t.assignedTo && t.status !== 'COMPLETED').length,
    };
  });

  protected readonly filteredTasks = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const type = this.typeFilter();
    const status = this.statusFilter();
    return this.tasks().filter((t) => {
      if (type !== 'ALL' && t.type !== type) return false;
      if (status !== 'ALL' && t.status !== status) return false;
      if (q && !`${t.propertyName} ${t.title} ${t.assignedToName ?? ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  });

  protected readonly paged = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.filteredTasks().slice(start, start + this.pageSize());
  });

  constructor() {
    effect(() => {
      const org = this.activeOrg();
      const manage = this.canManage();
      this.searchQuery.set('');
      this.typeFilter.set('ALL');
      this.statusFilter.set('ALL');
      this.pageIndex.set(0);
      if (!org) {
        this.tasks.set([]);
        this.employees.set([]);
        this.properties.set([]);
        return;
      }
      this.load(org, manage);
    });
  }

  private load(org: string, manage: boolean): void {
    this.loading.set(true);
    this.error.set(null);

    if (manage) {
      forkJoin({
        tasks: this.opsApi.getOrgServiceTasks(org),
        employees: this.opsApi.getOrgEmployees(org),
        properties: this.opsApi.getProperties(org),
      }).subscribe({
        next: ({ tasks, employees, properties }) => {
          this.tasks.set(tasks);
          this.employees.set(employees);
          this.properties.set(properties);
          this.loading.set(false);
        },
        error: (err: Error) => {
          this.error.set(err.message || 'Failed to load service assignments.');
          this.loading.set(false);
        },
      });
      return;
    }

    this.opsApi.getMyServiceTasks(org).subscribe({
      next: (tasks) => {
        this.tasks.set(tasks);
        const drafts: Record<string, string> = {};
        for (const t of tasks) drafts[t.id] = t.notes ?? '';
        this.noteDrafts.set(drafts);
        this.loading.set(false);
      },
      error: (err: Error) => {
        this.error.set(err.message || 'Failed to load your assignments.');
        this.loading.set(false);
      },
    });
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.pageIndex.set(0);
  }

  protected onTypeChange(value: TypeFilter): void {
    this.typeFilter.set(value);
    this.pageIndex.set(0);
  }

  protected onStatusChange(value: StatusFilter): void {
    this.statusFilter.set(value);
    this.pageIndex.set(0);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected updateStatus(taskId: string, status: ServiceTaskStatus): void {
    this.error.set(null);
    this.opsApi.updateServiceTask({ id: taskId, status }).subscribe({
      next: (updated) => this.replaceTask(updated),
      error: (err: Error) => this.error.set(err.message || 'Failed to update status.'),
    });
  }

  protected reassign(taskId: string, assignedTo: string): void {
    this.error.set(null);
    this.opsApi
      .updateServiceTask({ id: taskId, assignedTo: assignedTo || null })
      .subscribe({
        next: (updated) => this.replaceTask(updated),
        error: (err: Error) => this.error.set(err.message || 'Failed to reassign task.'),
      });
  }

  protected setNoteDraft(taskId: string, value: string): void {
    this.noteDrafts.update((d) => ({ ...d, [taskId]: value }));
  }

  protected saveNotes(taskId: string): void {
    this.error.set(null);
    const notes = this.noteDrafts()[taskId] ?? '';
    this.opsApi.updateServiceTask({ id: taskId, notes }).subscribe({
      next: (updated) => this.replaceTask(updated),
      error: (err: Error) => this.error.set(err.message || 'Failed to save notes.'),
    });
  }

  private replaceTask(updated: ServiceTask): void {
    this.tasks.update((list) => list.map((t) => (t.id === updated.id ? updated : t)));
  }

  protected openDelete(task: ServiceTask): void {
    this.dialog
      .open<DeleteServiceTaskDialog, ServiceTask, boolean>(DeleteServiceTaskDialog, {
        data: task,
        width: '420px',
      })
      .afterClosed()
      .subscribe((deleted) => {
        if (!deleted) return;
        this.tasks.update((list) => list.filter((t) => t.id !== task.id));
        const lastPage = Math.max(0, Math.ceil(this.filteredTasks().length / this.pageSize()) - 1);
        if (this.pageIndex() > lastPage) this.pageIndex.set(lastPage);
        this.snackBar.open('Assignment deleted.', 'Dismiss', { duration: 4000 });
      });
  }
}
