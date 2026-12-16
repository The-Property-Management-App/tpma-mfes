import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { PropertyListing } from '../catalog-api.service';
import { Organization, StatementApiService, StatementRecord } from '../statement-api.service';

@Component({
  selector: 'tpma-statements',
  imports: [CurrencyPipe, DatePipe, RouterLink, TpmaBadge, TpmaButton],
  templateUrl: './statements.html',
})
export class Statements implements OnInit {
  private readonly api = inject(StatementApiService);
  private readonly theme = inject(OrgThemeService);

  private readonly organizations = signal<Organization[]>([]);
  private readonly properties = signal<PropertyListing[]>([]);
  private readonly statements = signal<StatementRecord[]>([]);

  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);
  protected readonly selectedOrg = signal<string | null>(null);
  protected readonly expandedId = signal<string | null>(null);
  protected readonly year = new Date().getUTCFullYear().toString();

  /** Orgs where this owner has a home or a statement, in the API's order. */
  protected readonly sections = computed(() => {
    const used = new Set([
      ...this.properties().map((p) => p.org),
      ...this.statements().map((s) => s.org),
    ]);
    return this.organizations().filter((o) => used.has(o.id));
  });

  protected readonly current = computed(() => {
    const list = this.sections();
    return list.find((o) => o.id === this.selectedOrg()) ?? list[0] ?? null;
  });

  protected readonly currentStatements = computed(() =>
    this.statements().filter((s) => s.org === this.current()?.id),
  );

  protected readonly currentProperties = computed(() =>
    this.properties().filter((p) => p.org === this.current()?.id),
  );

  protected readonly yearTotals = computed(() => {
    const rows = this.currentStatements().filter((s) => s.period.startsWith(this.year));
    const sum = (pick: (s: StatementRecord) => number) => rows.reduce((t, s) => t + pick(s), 0);
    return {
      gross: sum((s) => s.grossCents),
      fees: sum((s) => s.managementFeeCents),
      net: sum((s) => s.netCents),
    };
  });

  constructor() {
    effect(() => {
      const org = this.current()?.id;
      if (org) this.theme.setOrg(org);
    });
  }

  ngOnInit(): void {
    this.api.getOwnerStatements().subscribe({
      next: ({ organizations, properties, statements }) => {
        this.organizations.set(organizations);
        this.properties.set(properties);
        this.statements.set(statements);
        this.loaded.set(true);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loaded.set(true);
      },
    });
  }

  protected toggleDetails(id: string): void {
    this.expandedId.update((current) => (current === id ? null : id));
  }
}
