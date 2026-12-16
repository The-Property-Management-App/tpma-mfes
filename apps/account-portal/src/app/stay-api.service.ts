import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { PROPERTY_FIELDS, PropertyListing } from './catalog-api.service';

export type StayStatus = 'UPCOMING' | 'IN_PROGRESS' | 'COMPLETED';

export interface StayRecord {
  id: string;
  property: PropertyListing;
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  nightlyRateCents: number;
  cleaningFeeCents: number;
  totalCents: number;
  status: StayStatus;
}

interface MyStaysResponse {
  data?: { myStays?: StayRecord[] };
  errors?: { message: string }[];
}

@Injectable({ providedIn: 'root' })
export class StayApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getMyStays(): Observable<StayRecord[]> {
    return this.http
      .post<MyStaysResponse>(this.graphqlUrl, {
        query: `query { myStays { id checkIn checkOut nights guestCount nightlyRateCents cleaningFeeCents totalCents status property { ${PROPERTY_FIELDS} } } }`,
      })
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.myStays ?? [];
        }),
      );
  }
}
