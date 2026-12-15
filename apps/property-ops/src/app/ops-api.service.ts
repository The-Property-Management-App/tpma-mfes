import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';

export interface OpsPropertyListing {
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
}

const PROPERTY_FIELDS = `
  id org name location type rateLabel beds baths sqft available imageUrl
`;

@Injectable({ providedIn: 'root' })
export class OpsApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getProperties(org: string): Observable<OpsPropertyListing[]> {
    return this.http
      .post<{ data?: { properties?: OpsPropertyListing[] } }>(this.graphqlUrl, {
        query: `query ($org: String!) { properties(org: $org) { ${PROPERTY_FIELDS} } }`,
        variables: { org },
      })
      .pipe(map((res) => res.data?.properties ?? []));
  }
}
