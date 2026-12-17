import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { OpsApiService, OpsPropertyListing } from './ops-api.service';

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
});
