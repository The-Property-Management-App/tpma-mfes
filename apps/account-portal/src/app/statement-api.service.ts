import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';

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

interface MyStatementsResponse {
  data?: { myStatements?: StatementRecord[] };
  errors?: { message: string }[];
}

@Injectable({ providedIn: 'root' })
export class StatementApiService {
  private readonly http = inject(HttpClient);
  private readonly graphqlUrl = inject(TPMA_API_CONFIG).graphqlUrl;

  getMyStatements(): Observable<StatementRecord[]> {
    return this.http
      .post<MyStatementsResponse>(this.graphqlUrl, {
        query: `query { myStatements { id org period status grossCents managementFeeCents netCents lines { kind sourceId propertyId propertyName nights grossCents feeCents } } }`,
      })
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.myStatements ?? [];
        }),
      );
  }
}
