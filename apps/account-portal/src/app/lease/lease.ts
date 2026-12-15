import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { LeaseApiService, LeaseRecord, LeaseStatus } from '../lease-api.service';

@Component({
  selector: 'tpma-lease',
  imports: [RouterLink, FormsModule, DatePipe, CurrencyPipe, TpmaBadge, TpmaButton],
  templateUrl: './lease.html',
})
export class Lease implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly flags = inject(FeatureFlagsService);
  private readonly theme = inject(OrgThemeService);
  private readonly leaseApi = inject(LeaseApiService);

  protected readonly lease = signal<LeaseRecord | null>(null);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly paidThisMonth = signal(false);
  protected readonly showMaintForm = signal(false);
  protected readonly maintText = signal('');
  protected readonly maintSubmitted = signal<string | null>(null);

  protected readonly statusLabel: Record<LeaseStatus, string> = {
    ACTIVE: 'Active Lease',
    UPCOMING: 'Upcoming Lease',
    ENDED: 'Ended Lease',
  };

  protected readonly nextDueDate = computed(() => {
    const l = this.lease();
    if (!l || l.status !== 'ACTIVE') return null;
    const now = new Date();
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
      .toISOString()
      .slice(0, 10);
    return next <= l.endDate ? next : null;
  });

  ngOnInit(): void {
    this.leaseApi.getMyLeases().subscribe({
      next: (leases) => {
        const current = leases.find((l) => l.status === 'ACTIVE') ?? leases[0] ?? null;
        this.lease.set(current);
        if (current) this.theme.setOrg(current.property.org);
        this.loaded.set(true);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loaded.set(true);
      },
    });
  }

  protected payRent(): void {
    this.paidThisMonth.set(true);
  }

  protected submitMaintenance(): void {
    const note = this.maintText().trim();
    if (!note) return;
    this.maintSubmitted.set(note);
    this.maintText.set('');
    this.showMaintForm.set(false);
  }
}
