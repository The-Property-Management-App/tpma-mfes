import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '@tpma/auth';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { CatalogApiService, PropertyListing } from '../catalog-api.service';

interface OwnerStatement {
  id: string;
  period: string;
  grossRevenue: number;
  managementFee: number;
  maintenance: number;
  netPayout: number;
  status: 'Paid' | 'Pending';
  paidDate: string;
  notes: string;
}

const ORG_CONFIG: Record<
  string,
  { label: string; ownedIds: string[]; feeRate: string; statements: OwnerStatement[] }
> = {
  havenwood: {
    label: 'Havenwood',
    ownedIds: ['hw-1', 'hw-3'],
    feeRate: '8% management fee',
    statements: [
      {
        id: 'hw-2026-12',
        period: 'December 2026',
        grossRevenue: 5300,
        managementFee: 424,
        maintenance: 185,
        netPayout: 4691,
        status: 'Pending',
        paidDate: 'Scheduled Dec 15, 2026',
        notes: 'Rent collected on 412 Oakridge Trail ($2,450) and 705 Cedar Brook Ln ($2,850); HVAC filter service ($185).',
      },
      {
        id: 'hw-2026-11',
        period: 'November 2026',
        grossRevenue: 5300,
        managementFee: 424,
        maintenance: 0,
        netPayout: 4876,
        status: 'Paid',
        paidDate: 'Nov 15, 2026',
        notes: 'Full rent collected across 2 leased single-family homes. No maintenance charges.',
      },
      {
        id: 'hw-2026-10',
        period: 'October 2026',
        grossRevenue: 5300,
        managementFee: 424,
        maintenance: 320,
        netPayout: 4556,
        status: 'Paid',
        paidDate: 'Oct 15, 2026',
        notes: 'Full rent collected; gutter cleaning and minor fence gate repair at 705 Cedar Brook Ln ($320).',
      },
    ],
  },
  'palmetto-pearl': {
    label: 'Palmetto & Pearl',
    ownedIds: ['pp-1', 'pp-3'],
    feeRate: '18% full-service vacation fee',
    statements: [
      {
        id: 'pp-2026-12',
        period: 'December 2026',
        grossRevenue: 9850,
        managementFee: 1773,
        maintenance: 260,
        netPayout: 7817,
        status: 'Pending',
        paidDate: 'Scheduled Dec 18, 2026',
        notes: '18 booked nights across Driftwood Point Villa and Emerald Dune House; pool heater check ($260).',
      },
      {
        id: 'pp-2026-11',
        period: 'November 2026',
        grossRevenue: 11400,
        managementFee: 2052,
        maintenance: 145,
        netPayout: 9203,
        status: 'Paid',
        paidDate: 'Nov 18, 2026',
        notes: 'Thanksgiving week peak bookings across both villas; deck hardware touch-up ($145).',
      },
      {
        id: 'pp-2026-10',
        period: 'October 2026',
        grossRevenue: 13200,
        managementFee: 2376,
        maintenance: 410,
        netPayout: 10414,
        status: 'Paid',
        paidDate: 'Oct 18, 2026',
        notes: 'Fall break high occupancy (84%); storm shutter inspection and linen replenishment ($410).',
      },
    ],
  },
};

@Component({
  selector: 'tpma-statements',
  imports: [CurrencyPipe, RouterLink, TpmaBadge, TpmaButton],
  templateUrl: './statements.html',
})
export class Statements {
  private readonly auth = inject(AuthService);
  protected readonly theme = inject(OrgThemeService);
  private readonly api = inject(CatalogApiService);

  protected readonly ownedProperties = signal<PropertyListing[]>([]);
  protected readonly expandedId = signal<string | null>(null);

  protected readonly activeOrg = computed(
    () => this.theme.activeOrg() ?? this.auth.user()?.orgs?.[0] ?? 'havenwood'
  );

  protected readonly config = computed(
    () => ORG_CONFIG[this.activeOrg()] ?? ORG_CONFIG['havenwood']
  );

  protected readonly totals = computed(() => {
    const rows = this.config().statements;
    return {
      gross: rows.reduce((sum, r) => sum + r.grossRevenue, 0),
      fees: rows.reduce((sum, r) => sum + r.managementFee, 0),
      maintenance: rows.reduce((sum, r) => sum + r.maintenance, 0),
      net: rows.reduce((sum, r) => sum + r.netPayout, 0),
    };
  });

  constructor() {
    effect(() => {
      const org = this.activeOrg();
      const ids = new Set(this.config().ownedIds);
      this.expandedId.set(null);

      this.api.getProperties(org).subscribe((items) => {
        this.ownedProperties.set(items.filter((p) => ids.has(p.id)));
      });
    });
  }

  protected toggleDetails(id: string): void {
    this.expandedId.update((current) => (current === id ? null : id));
  }

  protected downloadCsv(): void {
    const org = this.activeOrg();
    const header = 'Period,Gross Revenue,Management Fee,Maintenance,Net Payout,Status,Date';
    const lines = this.config().statements.map(
      (s) =>
        `"${s.period}",${s.grossRevenue},${s.managementFee},${s.maintenance},${s.netPayout},"${s.status}","${s.paidDate}"`
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tpma-statements-${org}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
