import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { OpsApiService, ServiceTask } from '../ops-api.service';

@Component({
  selector: 'tpma-delete-service-task-dialog',
  imports: [MatButtonModule, MatDialogModule],
  templateUrl: './delete-service-task-dialog.html',
})
export class DeleteServiceTaskDialog {
  private readonly opsApi = inject(OpsApiService);
  private readonly dialogRef = inject(MatDialogRef<DeleteServiceTaskDialog, boolean>);
  protected readonly task = inject<ServiceTask>(MAT_DIALOG_DATA);

  protected readonly deleting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected confirm(): void {
    this.deleting.set(true);
    this.error.set(null);
    this.opsApi.deleteServiceTask(this.task.id).subscribe({
      next: () => this.dialogRef.close(true),
      error: (err: Error) => {
        this.error.set(err.message || 'Failed to delete assignment.');
        this.deleting.set(false);
      },
    });
  }
}
