import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { AuthService } from '@tpma/auth';
import { OrgThemeService } from '@tpma/ui';
import { OpsApiService, OpsCustomerAccount } from '../ops-api.service';

type AccountRole = 'OWNER' | 'RESIDENT' | 'GUEST';
type RoleFilter = 'all' | AccountRole;

@Component({
  selector: 'tpma-account-lookup',
  imports: [
    CurrencyPipe,
    FormsModule,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './account-lookup.html',
})
export class AccountLookup {
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(OpsApiService);
  protected readonly auth = inject(AuthService);

  protected readonly activeOrg = computed(() => this.theme.activeOrg() ?? 'havenwood');
  protected readonly accounts = signal<OpsCustomerAccount[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal<string | null>(null);
  protected readonly busyKey = signal<string | null>(null);
  protected readonly confirmKey = signal<string | null>(null);

  protected readonly searchQuery = signal('');
  protected readonly roleFilter = signal<RoleFilter>('all');
  protected readonly selectedSub = signal<string | null>(null);

  protected readonly canDeleteStay = computed(() => this.auth.hasEntitlement('reservation:delete'));
  protected readonly canDeleteLease = computed(() => this.auth.hasEntitlement('lease:delete'));
  protected readonly canDeleteUser = computed(() => this.auth.hasEntitlement('user:delete'));

  protected readonly accountColumns = ['name', 'roles', 'records'];
  protected readonly stayColumns = computed(() =>
    this.canDeleteStay()
      ? ['property', 'dates', 'guests', 'total', 'status', 'actions']
      : ['property', 'dates', 'guests', 'total', 'status'],
  );
  protected readonly leaseColumns = computed(() =>
    this.canDeleteLease()
      ? ['property', 'term', 'rent', 'status', 'actions']
      : ['property', 'term', 'rent', 'status'],
  );

  protected readonly results = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const role = this.roleFilter();

    return this.accounts().filter((a) => {
      if (role !== 'all' && !a.roles.includes(role)) return false;
      if (q && !`${a.name} ${a.username} ${a.email ?? ''}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  protected readonly selected = computed(() => {
    const sub = this.selectedSub();
    return sub ? (this.accounts().find((a) => a.sub === sub) ?? null) : null;
  });

  constructor() {
    effect(() => {
      const org = this.activeOrg();
      this.selectedSub.set(null);
      this.confirmKey.set(null);
      this.loadAccounts(org);
    });
  }

  private loadAccounts(org: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getOrgAccounts(org).subscribe({
      next: (list) => {
        this.accounts.set(list);
        this.loading.set(false);
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Could not load accounts.');
        this.accounts.set([]);
        this.loading.set(false);
      },
    });
  }

  protected select(account: OpsCustomerAccount): void {
    this.selectedSub.set(account.sub);
    this.confirmKey.set(null);
  }

  protected requestConfirm(key: string): void {
    this.confirmKey.set(key);
  }

  protected cancelConfirm(): void {
    this.confirmKey.set(null);
  }

  protected deleteStay(stayId: string): void {
    const key = `stay:${stayId}`;
    this.busyKey.set(key);
    this.error.set(null);
    this.api.deleteStay(stayId).subscribe({
      next: () => {
        this.accounts.update((list) =>
          list.map((a) => ({ ...a, stays: a.stays.filter((s) => s.id !== stayId) })),
        );
        this.confirmKey.set(null);
        this.busyKey.set(null);
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Could not delete stay.');
        this.busyKey.set(null);
      },
    });
  }

  protected deleteLease(leaseId: string): void {
    const key = `lease:${leaseId}`;
    this.busyKey.set(key);
    this.error.set(null);
    this.api.deleteLease(leaseId).subscribe({
      next: () => {
        this.accounts.update((list) =>
          list.map((a) => ({ ...a, leases: a.leases.filter((l) => l.id !== leaseId) })),
        );
        this.confirmKey.set(null);
        this.busyKey.set(null);
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Could not delete lease.');
        this.busyKey.set(null);
      },
    });
  }

  protected deleteAccount(userSub: string): void {
    const key = `user:${userSub}`;
    this.busyKey.set(key);
    this.error.set(null);
    this.api.deleteCustomerAccount(this.activeOrg(), userSub).subscribe({
      next: () => {
        this.accounts.update((list) => list.filter((a) => a.sub !== userSub));
        if (this.selectedSub() === userSub) this.selectedSub.set(null);
        this.confirmKey.set(null);
        this.busyKey.set(null);
      },
      error: (err: unknown) => {
        this.error.set(err instanceof Error ? err.message : 'Could not delete account.');
        this.busyKey.set(null);
      },
    });
  }
}
