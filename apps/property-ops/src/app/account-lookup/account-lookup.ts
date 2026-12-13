import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { OrgThemeService } from '@tpma/ui';

type AccountRole = 'OWNER' | 'RESIDENT' | 'GUEST';
type RoleFilter = 'all' | AccountRole;

interface AccountDocument {
  id: string;
  kind: 'Statement' | 'Lease' | 'Rent Payment' | 'Reservation' | 'Stay Payment';
  propertyId: string;
  period: string;
  amount: string;
  status: string;
}

interface CustomerAccount {
  username: string;
  name: string;
  role: AccountRole;
  orgs: string[];
  documents: AccountDocument[];
}

// DEMO DATA: swap usernames to match your Keycloak test users.
const DEMO_ACCOUNTS: CustomerAccount[] = [
  {
    username: 'ramond.stokes',
    name: 'Ramond Stokes',
    role: 'RESIDENT',
    orgs: ['havenwood'],
    documents: [
      { id: 'lease-hw-2-2026', kind: 'Lease', propertyId: 'hw-2', period: 'Jan 2026 – Dec 2026', amount: '$2,150 / mo', status: 'Active' },
      { id: 'rent-hw-2-2026-12', kind: 'Rent Payment', propertyId: 'hw-2', period: 'December 2026', amount: '$2,150', status: 'Paid' },
      { id: 'rent-hw-2-2026-11', kind: 'Rent Payment', propertyId: 'hw-2', period: 'November 2026', amount: '$2,150', status: 'Paid' },
    ],
  },
  {
    username: 'greta.valle',
    name: 'Greta Valle',
    role: 'GUEST',
    orgs: ['palmetto-pearl'],
    documents: [
      { id: 'res-pp-1-2026-12', kind: 'Reservation', propertyId: 'pp-1', period: 'Dec 12 – Dec 19, 2026', amount: '$2,975', status: 'Active' },
      { id: 'pay-pp-1-2026-12', kind: 'Stay Payment', propertyId: 'pp-1', period: 'Deposit', amount: '$1,000', status: 'Paid' },
      { id: 'res-pp-2-2026-07', kind: 'Reservation', propertyId: 'pp-2', period: 'Jul 4 – Jul 11, 2026', amount: '$2,520', status: 'Completed' },
    ],
  },
  {
    username: 'demo.owner',
    name: 'Demo Owner',
    role: 'OWNER',
    orgs: ['havenwood', 'palmetto-pearl'],
    documents: [
      { id: 'hw-2026-12', kind: 'Statement', propertyId: 'hw-1, hw-3', period: 'December 2026', amount: '$4,691', status: 'Pending' },
      { id: 'hw-2026-11', kind: 'Statement', propertyId: 'hw-1, hw-3', period: 'November 2026', amount: '$4,876', status: 'Paid' },
      { id: 'pp-2026-12', kind: 'Statement', propertyId: 'pp-1, pp-3', period: 'December 2026', amount: '$7,817', status: 'Pending' },
      { id: 'pp-2026-11', kind: 'Statement', propertyId: 'pp-1, pp-3', period: 'November 2026', amount: '$9,203', status: 'Paid' },
    ],
  },
];

@Component({
  selector: 'tpma-account-lookup',
  imports: [
    FormsModule,
    MatCardModule,
    MatChipsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatTableModule,
  ],
  templateUrl: './account-lookup.html',
})
export class AccountLookup {
  private readonly theme = inject(OrgThemeService);

  protected readonly activeOrg = computed(() => this.theme.activeOrg() ?? 'havenwood');
  protected readonly searchQuery = signal('');
  protected readonly roleFilter = signal<RoleFilter>('all');
  protected readonly selected = signal<CustomerAccount | null>(null);

  protected readonly accountColumns = ['name', 'role', 'orgs'];
  protected readonly documentColumns = ['kind', 'propertyId', 'period', 'amount', 'status'];

  protected readonly results = computed(() => {
    const org = this.activeOrg();
    const q = this.searchQuery().trim().toLowerCase();
    const role = this.roleFilter();

    return DEMO_ACCOUNTS.filter((a) => {
      if (!a.orgs.includes(org)) return false;
      if (role !== 'all' && a.role !== role) return false;
      if (q && !`${a.name} ${a.username}`.toLowerCase().includes(q)) return false;
      return true;
    });
  });

  // Only show documents that belong to the active org.
  protected readonly selectedDocuments = computed(() => {
    const account = this.selected();
    const prefix = this.activeOrg() === 'havenwood' ? 'hw-' : 'pp-';
    return account ? account.documents.filter((d) => d.propertyId.startsWith(prefix)) : [];
  });

  constructor() {
    effect(() => {
      this.activeOrg();
      this.selected.set(null);
    });
  }

  protected select(account: CustomerAccount): void {
    this.selected.set(account);
  }
}
