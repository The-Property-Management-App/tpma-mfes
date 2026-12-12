import { Component, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { OrgThemeService, TpmaBadge, TpmaButton, TpmaCard } from '@tpma/ui';
import { DEMO_LISTINGS } from '../catalog-data';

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
  imports: [RouterLink, TpmaCard, TpmaBadge, TpmaButton],
  templateUrl: './catalog-home.html',
})
export class CatalogHome {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly theme = inject(OrgThemeService);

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

  protected readonly listings = computed(() => {
    const o = this.org();
    return o ? DEMO_LISTINGS.filter((p) => p.org === o) : [];
  });

  constructor() {
    effect(() => {
      const o = this.org();
      if (o) {
        this.theme.setOrg(o);
      } else {
        this.router.navigateByUrl('/catalog');
      }
    });
  }
}
