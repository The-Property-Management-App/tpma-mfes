import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';

export type ServiceTaskType = 'MAINTENANCE' | 'CLEANING';
export type ServiceTaskStatus = 'OPEN' | 'IN_PROGRESS' | 'COMPLETED';
export type ServiceTaskPriority = 'NORMAL' | 'HIGH';
export interface OrgEmployee {
  sub: string;
  name: string;
  email: string;
}
export interface ServiceTask {
  id: string;
  org: string;
  propertyId: string;
  propertyName: string;
  type: ServiceTaskType;
  title: string;
  notes: string | null;
  priority: ServiceTaskPriority;
  status: ServiceTaskStatus;
  assignedTo: string | null;
  assignedToName: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface CreateServiceTaskInput {
  propertyId: string;
  type: ServiceTaskType;
  title: string;
  notes?: string | null;
  priority?: ServiceTaskPriority;
  assignedTo?: string | null;
}
export interface UpdateServiceTaskInput {
  id: string;
  status?: ServiceTaskStatus;
  notes?: string | null;
  assignedTo?: string | null;
}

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

export interface OpsStay {
  id: string;
  property: { id: string; name: string };
  checkIn: string;
  checkOut: string;
  nights: number;
  guestCount: number;
  totalCents: number;
  status: string;
}

export interface OpsLease {
  id: string;
  property: { id: string; name: string };
  startDate: string;
  endDate: string;
  rentCents: number;
  depositCents: number;
  status: string;
}

export interface OpsCustomerAccount {
  sub: string;
  username: string;
  name: string;
  email: string | null;
  roles: string[];
  stays: OpsStay[];
  leases: OpsLease[];
}

interface GqlResponse<T> {
  data?: T;
  errors?: Array<{ message: string }>;
}

const PROPERTY_FIELDS = `
  id org name location type rateLabel beds baths sqft available imageUrl
`;
const SERVICE_TASK_FIELDS = `
  id org propertyId propertyName type title notes priority status
  assignedTo assignedToName createdAt updatedAt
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

  private unwrap<T>(res: GqlResponse<T>): T {
    if (res.errors?.length) {
      throw new Error(res.errors[0].message);
    }
    return res.data as T;
  }

  getOrgAccounts(org: string): Observable<OpsCustomerAccount[]> {
    return this.http
      .post<GqlResponse<{ orgAccounts?: OpsCustomerAccount[] }>>(this.graphqlUrl, {
        query: `query ($org: String!) {
          orgAccounts(org: $org) {
            sub username name email roles
            stays { id checkIn checkOut nights guestCount totalCents status property { id name } }
            leases { id startDate endDate rentCents depositCents status property { id name } }
          }
        }`,
        variables: { org },
      })
      .pipe(map((res) => this.unwrap(res)?.orgAccounts ?? []));
  }

  deleteStay(id: string): Observable<boolean> {
    return this.http
      .post<GqlResponse<{ deleteStay?: boolean }>>(this.graphqlUrl, {
        query: `mutation ($id: ID!) { deleteStay(id: $id) }`,
        variables: { id },
      })
      .pipe(map((res) => this.unwrap(res)?.deleteStay ?? false));
  }

  deleteLease(id: string): Observable<boolean> {
    return this.http
      .post<GqlResponse<{ deleteLease?: boolean }>>(this.graphqlUrl, {
        query: `mutation ($id: ID!) { deleteLease(id: $id) }`,
        variables: { id },
      })
      .pipe(map((res) => this.unwrap(res)?.deleteLease ?? false));
  }

  deleteCustomerAccount(org: string, userSub: string): Observable<boolean> {
    return this.http
      .post<GqlResponse<{ deleteCustomerAccount?: boolean }>>(this.graphqlUrl, {
        query: `mutation ($org: String!, $userSub: ID!) { deleteCustomerAccount(org: $org, userSub: $userSub) }`,
        variables: { org, userSub },
      })
      .pipe(map((res) => this.unwrap(res)?.deleteCustomerAccount ?? false));
  }

  getOrgServiceTasks(org: string): Observable<ServiceTask[]> {
    return this.http
      .post<{ data?: { orgServiceTasks?: ServiceTask[] }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `query ($org: String!) { orgServiceTasks(org: $org) { ${SERVICE_TASK_FIELDS} } }`,
          variables: { org },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.orgServiceTasks ?? [];
        }),
      );
  }

  getMyServiceTasks(org?: string): Observable<ServiceTask[]> {
    return this.http
      .post<{ data?: { myServiceTasks?: ServiceTask[] }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `query ($org: String) { myServiceTasks(org: $org) { ${SERVICE_TASK_FIELDS} } }`,
          variables: { org: org ?? null },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.myServiceTasks ?? [];
        }),
      );
  }

  getOrgEmployees(org: string): Observable<OrgEmployee[]> {
    return this.http
      .post<{ data?: { orgEmployees?: OrgEmployee[] }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `query ($org: String!) { orgEmployees(org: $org) { sub name email } }`,
          variables: { org },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          return res.data?.orgEmployees ?? [];
        }),
      );
  }

  createServiceTask(input: CreateServiceTaskInput): Observable<ServiceTask> {
    return this.http
      .post<{ data?: { createServiceTask?: ServiceTask }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `mutation ($input: CreateServiceTaskInput!) { createServiceTask(input: $input) { ${SERVICE_TASK_FIELDS} } }`,
          variables: { input },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          if (!res.data?.createServiceTask) throw new Error('Failed to create service task.');
          return res.data.createServiceTask;
        }),
      );
  }

  updateServiceTask(input: UpdateServiceTaskInput): Observable<ServiceTask> {
    return this.http
      .post<{ data?: { updateServiceTask?: ServiceTask }; errors?: { message: string }[] }>(
        this.graphqlUrl,
        {
          query: `mutation ($input: UpdateServiceTaskInput!) { updateServiceTask(input: $input) { ${SERVICE_TASK_FIELDS} } }`,
          variables: { input },
        },
      )
      .pipe(
        map((res) => {
          if (res.errors?.length) throw new Error(res.errors[0].message);
          if (!res.data?.updateServiceTask) throw new Error('Failed to update service task.');
          return res.data.updateServiceTask;
        }),
      );
  }

  deleteServiceTask(id: string): Observable<boolean> {
    return this.http
      .post<GqlResponse<{ deleteServiceTask?: boolean }>>(this.graphqlUrl, {
        query: `mutation ($id: ID!) { deleteServiceTask(id: $id) }`,
        variables: { id },
      })
      .pipe(map((res) => this.unwrap(res)?.deleteServiceTask ?? false));
  }
}
