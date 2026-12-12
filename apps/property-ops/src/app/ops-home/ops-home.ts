import { Component, computed, inject } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatTableModule } from '@angular/material/table';
import { OrgThemeService } from '@tpma/ui';

interface OpsProperty {
  id: string;
  org: 'palmetto-pearl' | 'havenwood';
  name: string;
  location: string;
  status: 'Occupied' | 'Available' | 'Maintenance';
  openTickets: number;
}

const DEMO_OPS_PROPERTIES: OpsProperty[] = [
  { id: 'pp-1', org: 'palmetto-pearl', name: 'Emerald Dune Villa', location: 'Destin, FL', status: 'Occupied', openTickets: 1 },
  { id: 'pp-2', org: 'palmetto-pearl', name: 'Gulf Breeze Cottage', location: '30A, FL', status: 'Available', openTickets: 0 },
  { id: 'hw-1', org: 'havenwood', name: '412 Oakridge Trail', location: 'Woodstock, GA', status: 'Available', openTickets: 0 },
  { id: 'hw-2', org: 'havenwood', name: '118 Maple Hollow Ct', location: 'Canton, GA', status: 'Occupied', openTickets: 2 },
];

@Component({
  selector: 'tpma-ops-home',
  imports: [MatCardModule, MatTableModule, MatChipsModule],
  templateUrl: './ops-home.html',
})
export class OpsHome {
  private readonly theme = inject(OrgThemeService);

  protected readonly activeOrg = this.theme.activeOrg;
  protected readonly displayedColumns = ['name', 'location', 'status', 'openTickets'];
  protected readonly properties = computed(() => {
    const org = this.activeOrg();
    return org ? DEMO_OPS_PROPERTIES.filter((p) => p.org === org) : DEMO_OPS_PROPERTIES;
  });
}
