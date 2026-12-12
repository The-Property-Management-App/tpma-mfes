import { Component, computed, inject, OnInit } from '@angular/core';
import { AuthService } from '@tpma/auth';
import { OrgThemeService, TpmaBadge, TpmaCard } from '@tpma/ui';

interface OwnerStatement {
  id: string;
  org: 'palmetto-pearl' | 'havenwood';
  period: string;
  property: string;
  grossIncome: string;
  netPayout: string;
  status: 'Paid' | 'Pending';
}

const DEMO_STATEMENTS: OwnerStatement[] = [
  {
    id: 'st-1',
    org: 'palmetto-pearl',
    period: 'November 2026',
    property: 'Emerald Dune Villa',
    grossIncome: '$6,800.00',
    netPayout: '$5,440.00',
    status: 'Paid',
  },
  {
    id: 'st-2',
    org: 'palmetto-pearl',
    period: 'December 2026',
    property: 'Emerald Dune Villa',
    grossIncome: '$4,760.00',
    netPayout: '$3,808.00',
    status: 'Pending',
  },
  {
    id: 'st-3',
    org: 'havenwood',
    period: 'November 2026',
    property: '118 Maple Hollow Ct',
    grossIncome: '$2,150.00',
    netPayout: '$1,935.00',
    status: 'Paid',
  },
  {
    id: 'st-4',
    org: 'havenwood',
    period: 'December 2026',
    property: '118 Maple Hollow Ct',
    grossIncome: '$2,150.00',
    netPayout: '$1,935.00',
    status: 'Pending',
  },
];

@Component({
  selector: 'tpma-statements',
  imports: [TpmaCard, TpmaBadge],
  templateUrl: './statements.html',
})
export class Statements implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly theme = inject(OrgThemeService);

  protected readonly statements = computed(() => {
    const orgs = this.auth.user()?.orgs ?? [];
    return DEMO_STATEMENTS.filter((s) => orgs.includes(s.org));
  });

  ngOnInit(): void {
    const userOrg = this.auth.user()?.orgs?.[0] ?? null;
    if (userOrg) {
      this.theme.setOrg(userOrg);
    }
  }
}
