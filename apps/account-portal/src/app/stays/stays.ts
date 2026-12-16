import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService, TpmaBadge, TpmaButton } from '@tpma/ui';
import { StayApiService, StayRecord, StayStatus } from '../stay-api.service';

@Component({
  selector: 'tpma-stays',
  imports: [RouterLink, FormsModule, DatePipe, CurrencyPipe, TpmaBadge, TpmaButton],
  templateUrl: './stays.html',
})
export class Stays implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly flags = inject(FeatureFlagsService);
  private readonly theme = inject(OrgThemeService);
  private readonly stayApi = inject(StayApiService);

  protected readonly stays = signal<StayRecord[]>([]);
  protected readonly loaded = signal(false);
  protected readonly loadFailed = signal(false);

  protected readonly current = computed(
    () => this.stays().find((s) => s.status === 'IN_PROGRESS') ?? null,
  );
  protected readonly upcoming = computed(() =>
    this.stays().filter((s) => s.status === 'UPCOMING').reverse(),
  );
  protected readonly past = computed(() =>
    this.stays().filter((s) => s.status === 'COMPLETED'),
  );

  protected readonly statusLabel: Record<StayStatus, string> = {
    IN_PROGRESS: 'Checked In',
    UPCOMING: 'Upcoming',
    COMPLETED: 'Completed',
  };

  protected readonly balancePaid = signal(false);
  protected readonly showMaintForm = signal(false);
  protected readonly maintText = signal('');
  protected readonly maintSubmitted = signal<string | null>(null);

  protected readonly reviewingId = signal<string | null>(null);
  protected readonly reviewRating = signal(5);
  protected readonly reviewText = signal('');
  protected readonly reviews = signal<Record<string, string>>({});

  ngOnInit(): void {
    this.stayApi.getMyStays().subscribe({
      next: (stays) => {
        this.stays.set(stays);
        const first = this.current() ?? stays[0];
        if (first) this.theme.setOrg(first.property.org);
        this.loaded.set(true);
      },
      error: () => {
        this.loadFailed.set(true);
        this.loaded.set(true);
      },
    });
  }

  protected submitMaintenance(): void {
    const note = this.maintText().trim();
    if (!note) return;
    this.maintSubmitted.set(note);
    this.maintText.set('');
    this.showMaintForm.set(false);
  }

  protected submitReview(stayId: string): void {
    const text = this.reviewText().trim();
    if (!text) return;
    this.reviews.update((r) => ({ ...r, [stayId]: `${this.reviewRating()}/5 — "${text}"` }));
    this.reviewText.set('');
    this.reviewRating.set(5);
    this.reviewingId.set(null);
  }
}
