import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import {
  OpsApiService,
  OpsPropertyListing,
  OrgEmployee,
  ServiceTaskPriority,
  ServiceTaskType,
} from '../ops-api.service';

export interface PropertyServiceDialogData {
  property: OpsPropertyListing;
  canManage: boolean;
}

@Component({
  selector: 'tpma-property-service-dialog',
  imports: [
    FormsModule,
    MatButtonModule,
    MatChipsModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './property-service-dialog.html',
})
export class PropertyServiceDialog {
  private readonly opsApi = inject(OpsApiService);
  private readonly dialogRef = inject(MatDialogRef<PropertyServiceDialog, number>);
  protected readonly data = inject<PropertyServiceDialogData>(MAT_DIALOG_DATA);

  protected readonly employees = signal<OrgEmployee[]>([]);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly activeType = signal<ServiceTaskType>('MAINTENANCE');
  protected readonly title = signal('');
  protected readonly priority = signal<ServiceTaskPriority>('NORMAL');
  protected readonly assignee = signal('');
  protected readonly notes = signal('');

  constructor() {
    if (this.data.canManage) {
      this.opsApi.getOrgEmployees(this.data.property.org).subscribe({
        next: (list) => this.employees.set(list),
        error: (err: Error) =>
          this.error.set(err.message || 'Failed to load org employees.'),
      });
    }
  }

  protected selectType(type: ServiceTaskType | undefined): void {
    if (!type) return;
    this.activeType.set(type);
    if (type === 'CLEANING' && !this.title().trim()) {
      this.title.set('Turnover cleaning');
    } else if (type === 'MAINTENANCE' && this.title() === 'Turnover cleaning') {
      this.title.set('');
    }
  }

  protected canSubmit(): boolean {
    return !this.saving() && this.title().trim().length > 0;
  }

  protected submit(): void {
    const trimmedTitle = this.title().trim();
    if (!trimmedTitle) return;

    this.saving.set(true);
    this.error.set(null);

    this.opsApi
      .createServiceTask({
        propertyId: this.data.property.id,
        type: this.activeType(),
        title: trimmedTitle,
        priority: this.priority(),
        assignedTo: this.assignee() || null,
        notes: this.notes().trim() || null,
      })
      .subscribe({
        next: () => {
          this.saving.set(false);
          this.dialogRef.close(1);
        },
        error: (err: Error) => {
          this.error.set(err.message || 'Failed to assign service task.');
          this.saving.set(false);
        },
      });
  }
}
