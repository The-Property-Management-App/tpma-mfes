import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { OrgThemeService } from '@tpma/ui';

interface MaintenanceTicket {
  id: string;
  org: 'palmetto-pearl' | 'havenwood';
  property: string;
  issue: string;
  priority: 'High' | 'Normal';
  status: 'Open' | 'Resolved';
}

const INITIAL_TICKETS: MaintenanceTicket[] = [
  { id: 'mt-1', org: 'palmetto-pearl', property: 'Emerald Dune Villa', issue: 'Patio slider lock sticks', priority: 'High', status: 'Open' },
  { id: 'mt-2', org: 'havenwood', property: '118 Maple Hollow Ct', issue: 'Kitchen faucet slow drip', priority: 'Normal', status: 'Open' },
  { id: 'mt-3', org: 'havenwood', property: '118 Maple Hollow Ct', issue: 'Garage keypad battery low', priority: 'Normal', status: 'Open' },
];

@Component({
  selector: 'tpma-maintenance',
  imports: [MatCardModule, MatChipsModule, MatButtonModule],
  templateUrl: './maintenance.html',
})
export class Maintenance {
  private readonly theme = inject(OrgThemeService);

  private readonly tickets = signal<MaintenanceTicket[]>(INITIAL_TICKETS);
  protected readonly activeOrg = this.theme.activeOrg;
  protected readonly visibleTickets = computed(() => {
    const org = this.activeOrg();
    return org ? this.tickets().filter((t) => t.org === org) : this.tickets();
  });

  protected toggleStatus(id: string): void {
    this.tickets.update((list) =>
      list.map((t) =>
        t.id === id ? { ...t, status: t.status === 'Open' ? 'Resolved' : 'Open' } : t
      )
    );
  }
}
