import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { PROPERTY_FIELDS, PropertyListing } from './catalog-api.service';

export type StatementStatus = 'OPEN' | 'CLOSED';
export type StatementLineKind = 'RENT' | 'STAY';

export interface StatementLine {
  kind: StatementLineKind;
  sourceId: string;
  propertyId: string;
  propertyName: string;
  nights: number | null;
  grossCents: number;
  feeCents: number;
}

export interface StatementRecord {
  id: string;
  org: string;
  period: string;
  status: StatementStatus;
  grossCents: number;
  managementFeeCents: number;
  netCents: number;
  lines: StatementLine[];
}

export interface Organization {
  id: string;
  name: string;
}

export interface OwnerStatementsData {
  organizations: Organization[];
  properties: PropertyListing[];
  statements: StatementRecord[];
}

interface OwnerStatementsResponse {
  data?: {
    organizations?: Organization[];
    myOwnedProperties?: PropertyListing[];
    myStatements?: StatementRecord[];
  };
  errors?: { message: string }[];
}

@Injectable({ providedIn: 'root' })
export class StatementApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getOwnerStatements(): Observable<OwnerStatementsData> {
    return this.http
      .post<OwnerStatementsResponse>(this.graphqlUrl, {
        query: `query {
          organizations { id name }
          myOwnedProperties { ${PROPERTY_FIELDS} }
          myStatements { id org period status grossCents managementFeeCents netCents lines { kind sourceId propertyId propertyName nights grossCents feeCents } }
        }`,
      })
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return {
            organizations: res.data?.organizations ?? [],
            properties: res.data?.myOwnedProperties ?? [],
            statements: res.data?.myStatements ?? [],
          };
        }),
      );
  }
}
