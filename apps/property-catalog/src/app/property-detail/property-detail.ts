import { Component, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { AuthService } from '@tpma/auth';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaCard } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

@Component({
  selector: 'tpma-property-detail',
  imports: [RouterLink, TpmaBadge, TpmaButton, TpmaCard],
  templateUrl: './property-detail.html',
})
export class PropertyDetail {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(CatalogApiService);
  protected readonly auth = inject(AuthService);

  private readonly params = toSignal(
    this.route.paramMap.pipe(
      map((p) => ({
        org: p.get('org'),
        id: p.get('id'),
      }))
    ),
    { initialValue: { org: null, id: null } }
  );

  protected readonly property = signal<PropertyListing | null>(null);
  protected readonly loading = signal(true);

  constructor() {
    effect(() => {
      const { org, id } = this.params();
      if ((org !== 'havenwood' && org !== 'palmetto-pearl') || !id) {
        this.router.navigateByUrl('/catalog');
        return;
      }

      this.theme.setOrg(org);
      this.loading.set(true);
      this.api.getProperty(id).subscribe({
        next: (item) => {
          this.property.set(item);
          this.loading.set(false);
        },
        error: () => {
          this.property.set(null);
          this.loading.set(false);
        },
      });
    });
  }
}
