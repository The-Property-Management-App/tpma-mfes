import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OpsApiService, OpsCustomerAccount, OpsPropertyListing } from './ops-api.service';

describe('OpsApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: OpsApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'http://api.test/images' } },
      ],
    });
    service = TestBed.inject(OpsApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should POST a properties query for the org to the configured endpoint', async () => {
    const listing = { id: 'hw-1' } as OpsPropertyListing;
    const result = firstValueFrom(service.getProperties('havenwood'));
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.query).toContain('properties(org: $org)');
    expect(req.request.body.variables).toEqual({ org: 'havenwood' });
    req.flush({ data: { properties: [listing] } });
    expect(await result).toEqual([listing]);
  });

  it('should request every field the inventory table needs', () => {
    service.getProperties('havenwood').subscribe();
    const req = http.expectOne(GRAPHQL_URL);
    for (const field of ['id', 'org', 'name', 'location', 'rateLabel', 'beds', 'baths', 'sqft', 'available', 'imageUrl']) {
      expect(req.request.body.query).toMatch(new RegExp(`\\b${field}\\b`));
    }
    req.flush({});
  });

  it('should return an empty list when data is missing', async () => {
    const result = firstValueFrom(service.getProperties('havenwood'));
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toEqual([]);
  });

  describe('getOrgAccounts', () => {
    const account = { sub: 'c1', name: 'Jane' } as OpsCustomerAccount;

    it('should POST an orgAccounts query for the org', async () => {
      const result = firstValueFrom(service.getOrgAccounts('havenwood'));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.query).toContain('orgAccounts(org: $org)');
      expect(req.request.body.variables).toEqual({ org: 'havenwood' });
      req.flush({ data: { orgAccounts: [account] } });
      expect(await result).toEqual([account]);
    });

    it('should request the account, stay and lease fields the page shows', () => {
      service.getOrgAccounts('havenwood').subscribe();
      const req = http.expectOne(GRAPHQL_URL);
      const query: string = req.request.body.query;
      for (const field of ['sub', 'username', 'name', 'email', 'roles']) {
        expect(query).toMatch(new RegExp(`\\b${field}\\b`));
      }
      expect(query).toMatch(/stays \{ id checkIn checkOut nights guestCount totalCents status property \{ id name \} \}/);
      expect(query).toMatch(/leases \{ id startDate endDate rentCents depositCents status property \{ id name \} \}/);
      req.flush({});
    });

    it('should return [] when data or orgAccounts is missing', async () => {
      const a = firstValueFrom(service.getOrgAccounts('havenwood'));
      http.expectOne(GRAPHQL_URL).flush({});
      expect(await a).toEqual([]);

      const b = firstValueFrom(service.getOrgAccounts('havenwood'));
      http.expectOne(GRAPHQL_URL).flush({ data: {} });
      expect(await b).toEqual([]);
    });

    it('should error with the first GraphQL error message', async () => {
      const result = firstValueFrom(service.getOrgAccounts('havenwood'));
      http.expectOne(GRAPHQL_URL).flush({
        data: null,
        errors: [{ message: 'Not authorized to view accounts for this organization.' }, { message: 'second' }],
      });
      await expect(result).rejects.toThrow('Not authorized to view accounts for this organization.');
    });

    it('should ignore an empty errors array', async () => {
      const result = firstValueFrom(service.getOrgAccounts('havenwood'));
      http.expectOne(GRAPHQL_URL).flush({ data: { orgAccounts: [account] }, errors: [] });
      expect(await result).toEqual([account]);
    });

    it('should surface HTTP failures as errors', async () => {
      const result = firstValueFrom(service.getOrgAccounts('havenwood'));
      http.expectOne(GRAPHQL_URL).flush('down', { status: 500, statusText: 'Server Error' });
      await expect(result).rejects.toMatchObject({ status: 500 });
    });
  });

  describe.each([
    ['deleteStay', 'st1', 'mutation ($id: ID!) { deleteStay(id: $id) }', { id: 'st1' }],
    ['deleteLease', 'l1', 'mutation ($id: ID!) { deleteLease(id: $id) }', { id: 'l1' }],
  ] as const)('%s', (method, id, query, variables) => {
    const call = () => service[method](id);

    it('should POST the mutation with the id', async () => {
      const result = firstValueFrom(call());
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ query, variables });
      req.flush({ data: { [method]: true } });
      expect(await result).toBe(true);
    });

    it('should return false when the field is missing', async () => {
      const result = firstValueFrom(call());
      http.expectOne(GRAPHQL_URL).flush({ data: {} });
      expect(await result).toBe(false);
    });

    it('should error with the first GraphQL error message', async () => {
      const result = firstValueFrom(call());
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Not found.' }] });
      await expect(result).rejects.toThrow('Not found.');
    });
  });

  describe('deleteCustomerAccount', () => {
    it('should POST the mutation with the org and user sub', async () => {
      const result = firstValueFrom(service.deleteCustomerAccount('havenwood', 'c1'));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.body.query).toContain('deleteCustomerAccount(org: $org, userSub: $userSub)');
      expect(req.request.body.query).toContain('$userSub: ID!');
      expect(req.request.body.variables).toEqual({ org: 'havenwood', userSub: 'c1' });
      req.flush({ data: { deleteCustomerAccount: true } });
      expect(await result).toBe(true);
    });

    it('should return false when the field is missing', async () => {
      const result = firstValueFrom(service.deleteCustomerAccount('havenwood', 'c1'));
      http.expectOne(GRAPHQL_URL).flush({});
      expect(await result).toBe(false);
    });

    it('should error with the first GraphQL error message', async () => {
      const result = firstValueFrom(service.deleteCustomerAccount('havenwood', 'c1'));
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'You cannot delete your own account.' }] });
      await expect(result).rejects.toThrow('You cannot delete your own account.');
    });
  });
});
