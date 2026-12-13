import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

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
}

const API_URL = 'http://localhost:3000/graphql';

const PROPERTY_FIELDS = `
  id org name location type rateLabel beds baths sqft available imageUrl summary
`;

@Injectable({ providedIn: 'root' })
export class CatalogApiService {
  private readonly http = inject(HttpClient);

  getProperties(org: string): Observable<PropertyListing[]> {
    return this.http
      .post<{ data?: { properties?: PropertyListing[] } }>(API_URL, {
        query: `query ($org: String!) { properties(org: $org) { ${PROPERTY_FIELDS} } }`,
        variables: { org },
      })
      .pipe(map((res) => res.data?.properties ?? []));
  }

  getProperty(id: string): Observable<PropertyListing | null> {
    return this.http
      .post<{ data?: { property?: PropertyListing | null } }>(API_URL, {
        query: `query ($id: ID!) { property(id: $id) { ${PROPERTY_FIELDS} } }`,
        variables: { id },
      })
      .pipe(map((res) => res.data?.property ?? null));
  }
}
