import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { PROPERTY_FIELDS, PropertyListing } from './catalog-api.service';
import { TPMA_API_CONFIG } from '@tpma/api-client';

export type LeaseStatus = 'UPCOMING' | 'ACTIVE' | 'ENDED';

export interface LeaseRecord {
  id: string;
  property: PropertyListing;
  startDate: string;
  endDate: string;
  rentCents: number;
  depositCents: number;
  status: LeaseStatus;
}

interface MyLeasesResponse {
  data?: { myLeases?: LeaseRecord[] };
  errors?: { message: string }[];
}

@Injectable({ providedIn: 'root' })
export class LeaseApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getMyLeases(): Observable<LeaseRecord[]> {
    return this.http
      .post<MyLeasesResponse>(this.graphqlUrl, {
        query: `query { myLeases { id startDate endDate rentCents depositCents status property { ${PROPERTY_FIELDS} } } }`,
      })
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.myLeases ?? [];
        }),
      );
  }
}
