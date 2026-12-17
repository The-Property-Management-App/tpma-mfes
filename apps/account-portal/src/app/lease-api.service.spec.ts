import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { LeaseApiService, LeaseRecord } from './lease-api.service';

describe('LeaseApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: LeaseApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'https://img.test' } },
      ],
    });
    service = TestBed.inject(LeaseApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should POST a myLeases query including the property fields', async () => {
    const result = firstValueFrom(service.getMyLeases());
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.query).toContain('myLeases');
    expect(req.request.body.query).toMatch(/property \{[^}]*\bimageUrl\b[^}]*\}/);
    req.flush({ data: { myLeases: [] } });
    await result;
  });

  it('should return the leases', async () => {
    const leases = [{ id: 'l1', status: 'ACTIVE' }] as LeaseRecord[];
    const result = firstValueFrom(service.getMyLeases());
    http.expectOne(GRAPHQL_URL).flush({ data: { myLeases: leases } });
    expect(await result).toEqual(leases);
  });

  it('should return an empty list when data is missing', async () => {
    const result = firstValueFrom(service.getMyLeases());
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toEqual([]);
  });

  it('should throw the first GraphQL error message', async () => {
    const result = firstValueFrom(service.getMyLeases());
    http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Unauthorized' }] });
    await expect(result).rejects.toThrow('Unauthorized');
  });
});
