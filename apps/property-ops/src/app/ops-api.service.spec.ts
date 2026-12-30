import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OpsApiService, OpsCustomerAccount, OpsPropertyListing, ServiceTask } from './ops-api.service';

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
    ['deleteServiceTask', 't1', 'mutation ($id: ID!) { deleteServiceTask(id: $id) }', { id: 't1' }],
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

    it('should surface HTTP failures', async () => {
      const result = firstValueFrom(call());
      http.expectOne(GRAPHQL_URL).flush('down', { status: 500, statusText: 'Server Error' });
      await expect(result).rejects.toMatchObject({ status: 500 });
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

  describe('service tasks', () => {
    const TASK_FIELDS = [
      'id', 'org', 'propertyId', 'propertyName', 'type', 'title', 'notes', 'priority', 'status',
      'assignedTo', 'assignedToName', 'createdAt', 'updatedAt',
    ];
    const task = { id: 't1', title: 'Fix sink' } as ServiceTask;
    const expectTaskFields = (query: string) => {
      for (const f of TASK_FIELDS) expect(query).toMatch(new RegExp(`\\b${f}\\b`));
    };

    describe('getOrgServiceTasks', () => {
      it('should POST an orgServiceTasks query for the org with every task field', async () => {
        const result = firstValueFrom(service.getOrgServiceTasks('havenwood'));
        const req = http.expectOne(GRAPHQL_URL);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.query).toContain('query ($org: String!) { orgServiceTasks(org: $org)');
        expectTaskFields(req.request.body.query);
        expect(req.request.body.variables).toEqual({ org: 'havenwood' });
        req.flush({ data: { orgServiceTasks: [task] } });
        expect(await result).toEqual([task]);
      });

      it('should return [] when data is missing', async () => {
        const result = firstValueFrom(service.getOrgServiceTasks('havenwood'));
        http.expectOne(GRAPHQL_URL).flush({});
        expect(await result).toEqual([]);
      });

      it('should error with the first GraphQL error message', async () => {
        const result = firstValueFrom(service.getOrgServiceTasks('havenwood'));
        http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Forbidden resource' }, { message: 'x' }] });
        await expect(result).rejects.toThrow('Forbidden resource');
      });
    });

    describe('getMyServiceTasks', () => {
      it('should POST a myServiceTasks query with an optional org', async () => {
        const result = firstValueFrom(service.getMyServiceTasks('havenwood'));
        const req = http.expectOne(GRAPHQL_URL);
        expect(req.request.body.query).toContain('query ($org: String) { myServiceTasks(org: $org)');
        expectTaskFields(req.request.body.query);
        expect(req.request.body.variables).toEqual({ org: 'havenwood' });
        req.flush({ data: { myServiceTasks: [task] } });
        expect(await result).toEqual([task]);
      });

      it('should send org: null when no org is given', () => {
        service.getMyServiceTasks().subscribe();
        const req = http.expectOne(GRAPHQL_URL);
        expect(req.request.body.variables).toEqual({ org: null });
        req.flush({});
      });

      it('should return [] when data is missing and error on GraphQL errors', async () => {
        const empty = firstValueFrom(service.getMyServiceTasks());
        http.expectOne(GRAPHQL_URL).flush({ data: {} });
        expect(await empty).toEqual([]);

        const failed = firstValueFrom(service.getMyServiceTasks());
        http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'nope' }] });
        await expect(failed).rejects.toThrow('nope');
      });
    });

    describe('getOrgEmployees', () => {
      it('should POST an orgEmployees query for sub, name and email', async () => {
        const employee = { sub: 'e1', name: 'Al', email: 'al@x.test' };
        const result = firstValueFrom(service.getOrgEmployees('havenwood'));
        const req = http.expectOne(GRAPHQL_URL);
        expect(req.request.body).toEqual({
          query: 'query ($org: String!) { orgEmployees(org: $org) { sub name email } }',
          variables: { org: 'havenwood' },
        });
        req.flush({ data: { orgEmployees: [employee] } });
        expect(await result).toEqual([employee]);
      });

      it('should return [] when data is missing and error on GraphQL errors', async () => {
        const empty = firstValueFrom(service.getOrgEmployees('havenwood'));
        http.expectOne(GRAPHQL_URL).flush({});
        expect(await empty).toEqual([]);

        const failed = firstValueFrom(service.getOrgEmployees('havenwood'));
        http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'keycloak down' }] });
        await expect(failed).rejects.toThrow('keycloak down');
      });
    });

    describe.each([
      [
        'createServiceTask',
        'CreateServiceTaskInput!',
        { propertyId: 'hw-1', type: 'CLEANING', title: 'Clean', assignedTo: null, notes: null, priority: 'HIGH' },
        'Failed to create service task.',
      ],
      ['updateServiceTask', 'UpdateServiceTaskInput!', { id: 't1', status: 'COMPLETED' }, 'Failed to update service task.'],
    ] as const)('%s', (method, inputType, input, missingMessage) => {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const call = () => (service[method] as (i: any) => ReturnType<OpsApiService['createServiceTask']>)(input);

      it('should POST the mutation with the input and return the task', async () => {
        const result = firstValueFrom(call());
        const req = http.expectOne(GRAPHQL_URL);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.query).toContain(`mutation ($input: ${inputType}) { ${method}(input: $input)`);
        expectTaskFields(req.request.body.query);
        expect(req.request.body.variables).toEqual({ input });
        req.flush({ data: { [method]: task } });
        expect(await result).toEqual(task);
      });

      it('should error when the task is missing from the response', async () => {
        const result = firstValueFrom(call());
        http.expectOne(GRAPHQL_URL).flush({ data: {} });
        await expect(result).rejects.toThrow(missingMessage);
      });

      it('should prefer the GraphQL error message', async () => {
        const result = firstValueFrom(call());
        http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Title is required.' }] });
        await expect(result).rejects.toThrow('Title is required.');
      });

      it('should surface HTTP failures', async () => {
        const result = firstValueFrom(call());
        http.expectOne(GRAPHQL_URL).flush('down', { status: 503, statusText: 'Unavailable' });
        await expect(result).rejects.toMatchObject({ status: 503 });
      });
    });
  });
});
