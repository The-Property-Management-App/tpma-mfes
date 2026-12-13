import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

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

const API_URL = 'http://localhost:3000/graphql';

const PROPERTY_FIELDS = `
  id org name location type rateLabel beds baths sqft available imageUrl
`;

@Injectable({ providedIn: 'root' })
export class OpsApiService {
  private readonly http = inject(HttpClient);

  getProperties(org: string): Observable<OpsPropertyListing[]> {
    return this.http
      .post<{ data?: { properties?: OpsPropertyListing[] } }>(API_URL, {
        query: `query ($org: String!) { properties(org: $org) { ${PROPERTY_FIELDS} } }`,
        variables: { org },
      })
      .pipe(map((res) => res.data?.properties ?? []));
  }
}
