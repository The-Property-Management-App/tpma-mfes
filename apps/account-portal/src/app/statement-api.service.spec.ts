import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { StatementApiService } from './statement-api.service';

describe('StatementApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: StatementApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'https://img.test' } },
      ],
    });
    service = TestBed.inject(StatementApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should fetch organizations, owned properties and statements in one query', async () => {
    const result = firstValueFrom(service.getOwnerStatements());
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.query).toContain('organizations { id name }');
    expect(req.request.body.query).toContain('myOwnedProperties');
    expect(req.request.body.query).toMatch(/myStatements \{.*lines \{.*\}/s);
    req.flush({ data: {} });
    await result;
  });

  it('should rename myOwnedProperties/myStatements to properties/statements', async () => {
    const organizations = [{ id: 'havenwood', name: 'Havenwood' }];
    const properties = [{ id: 'h1' }];
    const statements = [{ id: 's1' }];
    const result = firstValueFrom(service.getOwnerStatements());
    http.expectOne(GRAPHQL_URL).flush({ data: { organizations, myOwnedProperties: properties, myStatements: statements } });
    expect(await result).toEqual({ organizations, properties, statements });
  });

  it('should default every list to empty when data is missing', async () => {
    const result = firstValueFrom(service.getOwnerStatements());
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toEqual({ organizations: [], properties: [], statements: [] });
  });

  it('should throw the first GraphQL error message', async () => {
    const result = firstValueFrom(service.getOwnerStatements());
    http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Not an owner' }] });
    await expect(result).rejects.toThrow('Not an owner');
  });
});
