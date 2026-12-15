import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { OrgThemeService } from '@tpma/ui';
import { TPMA_API_CONFIG } from '@tpma/api-client';

interface OrgMetrics {
  occupancy: string;
  monthlyRevenue: string;
  openTickets: number;
}

const DEMO_METRICS: Record<'palmetto-pearl' | 'havenwood', OrgMetrics> = {
  'palmetto-pearl': { occupancy: '84%', monthlyRevenue: '$18,420', openTickets: 1 },
  havenwood: { occupancy: '92%', monthlyRevenue: '$12,900', openTickets: 2 },
};

@Component({
  selector: 'tpma-reports',
  imports: [MatCardModule, MatChipsModule, MatButtonModule],
  templateUrl: './reports.html',
})
export class Reports implements OnInit {
  private readonly http = inject(HttpClient);
  protected readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;
  private readonly theme = inject(OrgThemeService);

  protected readonly activeOrg = this.theme.activeOrg;
  protected readonly metrics = computed(() => {
    const org = this.activeOrg();
    return org === 'palmetto-pearl' || org === 'havenwood' ? DEMO_METRICS[org] : null;
  });

  protected readonly apiStatus = signal<string>('Loading from tpma-api...');
  protected readonly apiError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadSummary();
  }

  protected loadSummary(): void {
    this.apiError.set(null);
    this.apiStatus.set('Loading from tpma-api...');

    this.http
      .post<{ data?: { reportsSummary?: string }; errors?: { message: string }[] }>(this.graphqlUrl,{ query: '{ reportsSummary }' }
      )
      .subscribe({
        next: (res) => {
          if (res.errors?.length) {
            this.apiError.set(res.errors[0].message);
            this.apiStatus.set('');
          } else {
            this.apiStatus.set(res.data?.reportsSummary ?? 'No response');
          }
        },
        error: (err) => {
          this.apiError.set(err?.message ?? 'Could not reach tpma-api on :3000');
          this.apiStatus.set('');
        },
      });
  }
}
