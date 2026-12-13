import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

type ValidOrg = 'palmetto-pearl' | 'havenwood';
type AvailabilityFilter = 'all' | 'available' | 'unavailable';

const PAGE_SIZE = 12;

// TODO: load orgs from API/tenant config
const ORG_META: Record<ValidOrg, { label: string; subtitle: string; unavailableLabel: string }> = {
  havenwood: {
    label: 'Havenwood',
    subtitle: 'Single-family homes available for lease',
    unavailableLabel: 'Leased',
  },
  'palmetto-pearl': {
    label: 'Palmetto & Pearl',
    subtitle: 'Gulf Coast vacation rentals',
    unavailableLabel: 'Booked',
  },
};

@Component({
  selector: 'tpma-catalog-home',
  imports: [RouterLink, FormsModule, TpmaBadge, TpmaButton],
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

  protected readonly searchQuery = signal('');
  protected readonly availability = signal<AvailabilityFilter>('all');
  protected readonly minBeds = signal(0);
  protected readonly visibleCount = signal(PAGE_SIZE);

  protected readonly hasActiveFilters = computed(
    () =>
      this.searchQuery().trim().length > 0 ||
      this.availability() !== 'all' ||
      this.minBeds() > 0
  );

  protected readonly filteredListings = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const avail = this.availability();
    const beds = this.minBeds();

    return this.listings().filter((item) => {
      if (avail === 'available' && !item.available) return false;
      if (avail === 'unavailable' && item.available) return false;
      if (beds > 0 && item.beds < beds) return false;
      if (query) {
        const haystack = `${item.name} ${item.location} ${item.summary}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  });

  protected readonly visibleListings = computed(() =>
    this.filteredListings().slice(0, this.visibleCount())
  );

  protected readonly remainingCount = computed(() =>
    Math.max(0, this.filteredListings().length - this.visibleListings().length)
  );
  private lastActiveOrg: string | null | undefined = undefined;

  constructor() {
    effect(() => {
      const o = this.org();
      if (!o) {
        this.router.navigateByUrl('/catalog');
        return;
      }
      this.theme.setOrg(o);
      this.clearFilters();
      this.loading.set(true);
      this.api.getProperties(o).subscribe({
        next: (items) => {
          this.listings.set(items);
          this.loading.set(false);
        },
        error: () => this.loading.set(false),
      });
    });
    effect(() => {
      const active = this.theme.activeOrg();
      const previous = this.lastActiveOrg;
      this.lastActiveOrg = active;
      // Skip the first run so a typed or deep-linked URL always wins on page load.
      if (previous === undefined || !active || active === previous) return;
      const routeOrg = untracked(this.org);
      if (routeOrg && routeOrg !== active) {
        this.router.navigate(['/catalog', active]);
      }
    });
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected onAvailabilityChange(value: AvailabilityFilter): void {
    this.availability.set(value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected onMinBedsChange(value: number): void {
    this.minBeds.set(value);
    this.visibleCount.set(PAGE_SIZE);
  }

  protected showMore(): void {
    this.visibleCount.update((n) => n + PAGE_SIZE);
  }

  protected clearFilters(): void {
    this.searchQuery.set('');
    this.availability.set('all');
    this.minBeds.set(0);
    this.visibleCount.set(PAGE_SIZE);
  }
}
