import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';

export interface PropertyListing {
  id: string;
  org: 'palmetto-pearl' | 'havenwood';
  name: string;
  location: string;
  type: string;
  rateLabel: string;
  beds: number;
  baths: number;
  sqft: number;
  available: boolean;
  imageUrl: string;
  summary: string;
  ratePeriod: 'MONTH' | 'NIGHT';
}

export const PROPERTY_FIELDS = `
  id org name location type rateLabel ratePeriod beds baths sqft available imageUrl summary
`;

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getProperties(org: string): Observable<PropertyListing[]> {
    return this.http
      .post<{ data?: { properties?: PropertyListing[] } }>(this.graphqlUrl, {
        query: `query ($org: String!) { properties(org: $org) { ${PROPERTY_FIELDS} } }`,
        variables: { org },
      })
      .pipe(map((res) => res.data?.properties ?? []));
  }

  getProperty(id: string): Observable<PropertyListing | null> {
    return this.http
      .post<{ data?: { property?: PropertyListing | null } }>(this.graphqlUrl, {
        query: `query ($id: ID!) { property(id: $id) { ${PROPERTY_FIELDS} } }`,
        variables: { id },
      })
      .pipe(map((res) => res.data?.property ?? null));
  }
}
