import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '@tpma/auth';
import { FeatureFlagsService } from '@tpma/flags';
import { OrgThemeService, TpmaButton, TpmaCard } from '@tpma/ui';
import { BookableProperty, BookedRange, BookingApiService } from '../booking-api.service';

const STAFF_ROLES = new Set(['EMPLOYEE', 'MANAGER', 'ADMIN']);

function todayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

function diffDays(start: string, end: string): number {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  return Math.round(
    (Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000,
  );
}

@Component({
  selector: 'tpma-book-stay',
  imports: [CurrencyPipe, FormsModule, RouterLink, TpmaButton, TpmaCard],
  templateUrl: './book-stay.html',
})
export class BookStay implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(BookingApiService);
  private readonly theme = inject(OrgThemeService);
  protected readonly auth = inject(AuthService);
  private readonly flags = inject(FeatureFlagsService);

  protected readonly today = todayIso();
  protected readonly property = signal<BookableProperty | null>(null);
  protected readonly bookedDates = signal<BookedRange[]>([]);
  protected readonly loading = signal(true);
  protected readonly loadError = signal<string | null>(null);

  protected readonly checkIn = signal('');
  protected readonly checkOut = signal('');
  protected readonly guestCount = signal(2);
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<string | null>(null);

  protected readonly bookingEnabled = computed(() =>
    this.flags.isEnabled('bookings.short_term', true),
  );

  protected readonly minCheckOut = computed(() =>
    this.checkIn() ? addDays(this.checkIn(), 1) : addDays(this.today, 1),
  );

  protected readonly nights = computed(() => {
    const start = this.checkIn();
    const end = this.checkOut();
    if (!start || !end) return 0;
    return Math.max(0, diffDays(start, end));
  });

  protected readonly hasOverlap = computed(() => {
    const start = this.checkIn();
    const end = this.checkOut();
    if (!start || !end || this.nights() <= 0) return false;
    return this.bookedDates().some((r) => start < r.checkOut && end > r.checkIn);
  });

  protected readonly isStaff = computed(() =>
    (this.auth.user()?.roles ?? []).some((r) => STAFF_ROLES.has(r)),
  );

  protected readonly subtotalCents = computed(() => {
    const p = this.property();
    return p ? this.nights() * p.rateCents : 0;
  });

  protected readonly cleaningFeeCents = computed(
    () => this.property()?.cleaningFeeCents ?? 0,
  );

  protected readonly totalCents = computed(
    () => this.subtotalCents() + this.cleaningFeeCents(),
  );

  protected readonly canSubmit = computed(
    () =>
      !!this.property() &&
      this.property()?.ratePeriod === 'NIGHT' &&
      this.nights() > 0 &&
      this.checkIn() >= this.today &&
      !this.hasOverlap() &&
      this.guestCount() >= 1 &&
      this.guestCount() <= 20 &&
      !this.submitting() &&
      !this.isStaff(),
  );

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('propertyId');
    const qp = this.route.snapshot.queryParamMap;
    const checkIn = qp.get('checkIn');
    if (checkIn) this.checkIn.set(checkIn);
    const checkOut = qp.get('checkOut');
    if (checkOut) this.checkOut.set(checkOut);
    const guests = Number(qp.get('guests'));
    if (guests >= 1 && guests <= 20) this.guestCount.set(guests);

    if (!id) {
      void this.router.navigateByUrl('/catalog');
      return;
    }

    this.loadContext(id);
  }

  private loadContext(id: string): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.getBookingContext(id).subscribe({
      next: ({ property, bookedDates }) => {
        this.property.set(property);
        this.bookedDates.set(bookedDates);
        if (property) this.theme.setOrg(property.org);
        this.loading.set(false);
      },
      error: (err) => {
        this.loadError.set(err?.message ?? 'Could not load property.');
        this.loading.set(false);
      },
    });
  }

  protected signInToBook(): void {
    const p = this.property();
    if (!p) return;
    const params = new URLSearchParams();
    if (this.checkIn()) params.set('checkIn', this.checkIn());
    if (this.checkOut()) params.set('checkOut', this.checkOut());
    params.set('guests', String(this.guestCount()));
    const query = params.toString();
    const suffix = query ? `?${query}` : '';
    this.auth.login(`/book/${p.id}${suffix}`);
  }

  protected async confirmBooking(): Promise<void> {
    const p = this.property();
    if (!p || !this.canSubmit()) return;

    this.submitting.set(true);
    this.submitError.set(null);

    try {
      await firstValueFrom(
        this.api.bookStay({
          propertyId: p.id,
          checkIn: this.checkIn(),
          checkOut: this.checkOut(),
          guestCount: this.guestCount(),
        }),
      );
      await firstValueFrom(this.auth.refreshSession()).then(() => this.router.navigateByUrl('/account/stays'))
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Booking failed.';
      this.submitError.set(msg);
      this.loadContext(p.id);
    } finally {
      this.submitting.set(false);
    }
  }
}
