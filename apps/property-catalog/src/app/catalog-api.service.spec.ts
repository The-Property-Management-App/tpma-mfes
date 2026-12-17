import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { CatalogApiService, PropertyListing } from './catalog-api.service';

describe('CatalogApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: CatalogApiService;
  let http: HttpTestingController;

  const listing: PropertyListing = {
    id: 'p1',
    org: 'havenwood',
    name: '412 Oakridge Trail',
    location: 'Alpharetta, GA',
    type: 'Single-Family',
    rateLabel: '$2,450 / mo',
    beds: 4,
    baths: 2.5,
    sqft: 2200,
    available: true,
    imageUrl: 'https://img.test/p1.webp',
    summary: 'Quiet cul-de-sac.',
    ratePeriod: 'MONTH',
  };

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

  describe('getProperties', () => {
    it('should POST a properties query for the org', async () => {
      const result = firstValueFrom(service.getProperties('havenwood'));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.query).toContain('properties(org: $org)');
      expect(req.request.body.variables).toEqual({ org: 'havenwood' });
      req.flush({ data: { properties: [listing] } });
      expect(await result).toEqual([listing]);
    });

    it('should request every field the listing UI needs', () => {
      service.getProperties('havenwood').subscribe();
      const req = http.expectOne(GRAPHQL_URL);
      for (const field of ['id', 'org', 'name', 'location', 'rateLabel', 'beds', 'baths', 'sqft', 'available', 'imageUrl', 'summary', 'ratePeriod']) {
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

  describe('getProperty', () => {
    it('should POST a property query for the id', async () => {
      const result = firstValueFrom(service.getProperty('p1'));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.body.query).toContain('property(id: $id)');
      expect(req.request.body.variables).toEqual({ id: 'p1' });
      req.flush({ data: { property: listing } });
      expect(await result).toEqual(listing);
    });

    it('should return null when the property is missing', async () => {
      const result = firstValueFrom(service.getProperty('nope'));
      http.expectOne(GRAPHQL_URL).flush({ data: { property: null } });
      expect(await result).toBeNull();
    });

    it('should return null when data is missing', async () => {
      const result = firstValueFrom(service.getProperty('nope'));
      http.expectOne(GRAPHQL_URL).flush({});
      expect(await result).toBeNull();
    });
  });
});
