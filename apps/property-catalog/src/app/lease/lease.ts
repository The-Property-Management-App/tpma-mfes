import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

@Component({
  selector: 'tpma-lease',
  imports: [RouterLink, FormsModule, TpmaBadge, TpmaButton],
  templateUrl: './lease.html',
})
export class Lease implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly flags = inject(FeatureFlagsService);
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(CatalogApiService);

  protected readonly property = signal<PropertyListing | null>(null);
  protected readonly paidThisMonth = signal(false);
  protected readonly showMaintForm = signal(false);
  protected readonly maintText = signal('');
  protected readonly maintSubmitted = signal<string | null>(null);

  protected readonly lease = {
    propertyId: 'hw-2',
    term: 'Jan 1, 2026 – Dec 31, 2026',
    monthlyRent: '$2,150.00',
    nextDueDate: 'Jan 1, 2027',
  };

  ngOnInit(): void {
    const userOrg = this.auth.user()?.orgs?.[0] ?? 'havenwood';
    this.theme.setOrg(userOrg);

    this.api.getProperty(this.lease.propertyId).subscribe((item) => {
      this.property.set(item);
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
