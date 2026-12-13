import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

type ValidOrg = 'palmetto-pearl' | 'havenwood';

const ORG_META: Record<ValidOrg, { label: string; subtitle: string }> = {
  havenwood: {
    label: 'Havenwood',
    subtitle: 'Single-family homes available for lease',
  },
  'palmetto-pearl': {
    label: 'Palmetto & Pearl',
    subtitle: 'Gulf Coast vacation rentals',
  },
};

@Component({
  selector: 'tpma-catalog-home',
  imports: [RouterLink, TpmaBadge, TpmaButton],
  templateUrl: './catalog-home.html',
})
export class CatalogHome {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly theme = inject(OrgThemeService);
  private readonly api = inject(CatalogApiService);

  protected readonly org = toSignal(
    this.route.paramMap.pipe(
      map((params) => {
        const slug = params.get('org');
        return slug === 'havenwood' || slug === 'palmetto-pearl' ? slug : null;
      })
    ),
    { initialValue: null }
  );

  protected readonly meta = computed(() => {
    const o = this.org();
    return o ? ORG_META[o] : null;
  });

  protected readonly listings = signal<PropertyListing[]>([]);
  protected readonly loading = signal(false);

  constructor() {
    effect(() => {
      const o = this.org();
      if (!o) {
        this.router.navigateByUrl('/catalog');
        return;
      }
      this.theme.setOrg(o);
      this.loading.set(true);
      this.api.getProperties(o).subscribe({
        next: (items) => {
          this.listings.set(items);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
  }
}
