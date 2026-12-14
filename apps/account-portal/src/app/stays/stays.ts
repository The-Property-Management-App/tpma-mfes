import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaCard } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

@Component({
  selector: 'tpma-stays',
  imports: [RouterLink, FormsModule, TpmaCard, TpmaBadge, TpmaButton],
  templateUrl: './stays.html',
})
export class Stays implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly flags = inject(FeatureFlagsService);
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(CatalogApiService);

  protected readonly currentProperty = signal<PropertyListing | null>(null);
  protected readonly pastProperty = signal<PropertyListing | null>(null);

  protected readonly balancePaid = signal(false);
  protected readonly showMaintForm = signal(false);
  protected readonly maintText = signal('');
  protected readonly maintSubmitted = signal<string | null>(null);

  protected readonly reviewRating = signal(5);
  protected readonly reviewText = signal('');
  protected readonly reviewSubmitted = signal<string | null>(null);

  ngOnInit(): void {
    const userOrg = this.auth.user()?.orgs?.[0] ?? 'palmetto-pearl';
    this.theme.setOrg(userOrg);

    this.api.getProperties('palmetto-pearl').subscribe((items) => {
      this.currentProperty.set(items.find((p) => p.id === 'pp-1') ?? items[0] ?? null);
      this.pastProperty.set(items.find((p) => p.id === 'pp-2') ?? items[1] ?? null);
    });
  }

  protected submitMaintenance(): void {
    const note = this.maintText().trim();
    if (!note) return;
    this.maintSubmitted.set(note);
    this.maintText.set('');
    this.showMaintForm.set(false);
  }

  protected submitReview(): void {
    const text = this.reviewText().trim();
    if (!text) return;
    this.reviewSubmitted.set(`${this.reviewRating()}/5 — "${text}"`);
    this.reviewText.set('');
  }
}
