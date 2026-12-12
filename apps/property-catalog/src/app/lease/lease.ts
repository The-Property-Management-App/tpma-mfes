import { Component, inject, OnInit, signal } from '@angular/core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaCard } from '@tpma/ui';
import { FeatureFlagsService } from '@tpma/flags';

@Component({
  selector: 'tpma-lease',
  imports: [TpmaCard, TpmaBadge, TpmaButton],
  templateUrl: './lease.html',
})
export class Lease implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly theme = inject(OrgThemeService);
  protected readonly flags = inject(FeatureFlagsService);
  protected readonly canPayRent = () => this.auth.hasEntitlement('payment:create');
  protected readonly paidThisMonth = signal(false);

  protected readonly lease = {
    property: '118 Maple Hollow Ct',
    location: 'Canton, GA',
    term: 'Jan 1, 2026 – Dec 31, 2026',
    monthlyRent: '$2,150.00',
    nextDueDate: 'Jan 1, 2027',
  };

  ngOnInit(): void {
    const userOrg = this.auth.user()?.orgs?.[0] ?? null;
    if (userOrg) {
      this.theme.setOrg(userOrg);
    }
  }

  protected payRent(): void {
    this.paidThisMonth.set(true);
  }
}
