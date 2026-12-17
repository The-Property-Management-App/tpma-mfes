import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { CatalogApiService, PROPERTY_FIELDS, PropertyListing } from './catalog-api.service';

describe('CatalogApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: CatalogApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'https://img.test' } },
      ],
    });
    service = TestBed.inject(CatalogApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should export every PropertyListing field for the other queries to reuse', () => {
    const fields = PROPERTY_FIELDS.trim().split(/\s+/).sort();
    expect(fields).toEqual(
      ['id', 'org', 'name', 'location', 'type', 'rateLabel', 'ratePeriod', 'beds', 'baths', 'sqft', 'available', 'imageUrl', 'summary'].sort(),
    );
  });

  it('should query properties by org', async () => {
    const listing = { id: 'h1' } as PropertyListing;
    const result = firstValueFrom(service.getProperties('havenwood'));
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.body.query).toContain('properties(org: $org)');
    expect(req.request.body.variables).toEqual({ org: 'havenwood' });
    req.flush({ data: { properties: [listing] } });
    expect(await result).toEqual([listing]);
  });

  it('should return no properties when data is missing', async () => {
    const result = firstValueFrom(service.getProperties('havenwood'));
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toEqual([]);
  });

  it('should query one property by id', async () => {
    const listing = { id: 'h1' } as PropertyListing;
    const result = firstValueFrom(service.getProperty('h1'));
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.body.query).toContain('property(id: $id)');
    expect(req.request.body.variables).toEqual({ id: 'h1' });
    req.flush({ data: { property: listing } });
    expect(await result).toEqual(listing);
  });

  it('should return null for a missing property', async () => {
    const result = firstValueFrom(service.getProperty('nope'));
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toBeNull();
  });
});
