import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';

export interface BookableProperty {
  id: string;
  org: string;
  name: string;
  location: string;
  beds: number;
  baths: number;
  sqft: number;
  imageUrl: string;
  ratePeriod: 'MONTH' | 'NIGHT';
  rateCents: number;
  cleaningFeeCents: number | null;
}

export interface BookedRange {
  checkIn: string;
  checkOut: string;
}

export interface BookingContext {
  property: BookableProperty | null;
  bookedDates: BookedRange[];
}

export interface BookStayInput {
  propertyId: string;
  checkIn: string;
  checkOut: string;
  guestCount: number;
}

export interface BookedStayResult {
  id: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  totalCents: number;
  status: string;
}

@Injectable({ providedIn: 'root' })
export class BookingApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getBookingContext(propertyId: string): Observable<BookingContext> {
    return this.http
      .post<{ data?: BookingContext; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `
            query ($id: ID!) {
              property(id: $id) {
                id org name location beds baths sqft imageUrl ratePeriod rateCents cleaningFeeCents
              }
              bookedDates(propertyId: $id) {
                checkIn checkOut
              }
            }
          `,
          variables: { id: propertyId },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return {
            property: res.data?.property ?? null,
            bookedDates: res.data?.bookedDates ?? [],
          };
        }),
      );
  }

  bookStay(input: BookStayInput): Observable<BookedStayResult> {
    return this.http
      .post<{ data?: { bookStay?: BookedStayResult }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `
            mutation ($input: BookStayInput!) {
              bookStay(input: $input) {
                id checkIn checkOut nights totalCents status
              }
            }
          `,
          variables: { input },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          if (!res.data?.bookStay) throw new Error('Booking failed.');
          return res.data.bookStay;
        }),
      );
  }
}
