import { Component, computed, effect, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AuthService } from '@tpma/auth';
import { PropertyServiceDialog } from './property-service-dialog';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsPropertyListing } from '../ops-api.service';

type StatusFilter = 'all' | 'available' | 'unavailable';

@Component({
  selector: 'tpma-ops-home',
  imports: [
    FormsModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatPaginatorModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './ops-home.html',
})
export class OpsHome {
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(OpsApiService);
  private readonly auth = inject(AuthService);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly activeOrg = computed(() => this.theme.activeOrg() ?? 'havenwood');
  protected readonly unavailableLabel = computed(() =>
    this.activeOrg() === 'havenwood' ? 'Leased' : 'Booked'
  );

  protected readonly properties = signal<OpsPropertyListing[]>([]);
  protected readonly loading = signal(false);

  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<StatusFilter>('all');
  protected readonly pageIndex = signal(0);
  protected readonly pageSize = signal(10);

  protected readonly displayedColumns = ['property', 'specs', 'rate', 'status'];

  protected readonly kpis = computed(() => {
    const all = this.properties();
    const available = all.filter((p) => p.available).length;
    return {
      total: all.length,
      available,
      unavailable: all.length - available,
    };
  });

  protected openProperty(property: OpsPropertyListing): void {
    const ref = this.dialog.open(PropertyServiceDialog, {
      data: {
        property,
        canManage: this.auth.hasEntitlement('maintenance:manage'),
      },
      maxWidth: '600px',
    });
    ref.afterClosed().subscribe((createdCount) => {
      if (createdCount) {
        const label = createdCount === 1 ? 'service task' : 'service tasks';
        this.snackBar.open(`Assigned ${createdCount} ${label} for ${property.name}.`, 'OK', {
          duration: 4000,
        });
      }
    });
  }

  protected readonly filtered = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const status = this.statusFilter();

    return this.properties().filter((p) => {
      if (status === 'available' && !p.available) return false;
      if (status === 'unavailable' && p.available) return false;
      if (q && !`${p.name} ${p.location} ${p.id}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  protected readonly paged = computed(() => {
    const start = this.pageIndex() * this.pageSize();
    return this.filtered().slice(start, start + this.pageSize());
  });

  constructor() {
    effect(() => {
      const org = this.activeOrg();
      this.searchQuery.set('');
      this.statusFilter.set('all');
      this.pageIndex.set(0);
      this.loading.set(true);

      this.api.getProperties(org).subscribe({
        next: (items) => {
          this.properties.set(items);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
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
}
