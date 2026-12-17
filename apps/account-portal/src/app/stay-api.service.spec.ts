import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { StayApiService, StayRecord } from './stay-api.service';

describe('StayApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: StayApiService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'https://img.test' } },
      ],
    });
    service = TestBed.inject(StayApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should POST a myStays query with cost fields and the property', async () => {
    const result = firstValueFrom(service.getMyStays());
    const req = http.expectOne(GRAPHQL_URL);
    expect(req.request.method).toBe('POST');
    for (const field of ['myStays', 'checkIn', 'checkOut', 'nightlyRateCents', 'cleaningFeeCents', 'totalCents', 'status']) {
      expect(req.request.body.query).toContain(field);
    }
    expect(req.request.body.query).toMatch(/property \{[^}]*\bimageUrl\b[^}]*\}/);
    req.flush({ data: { myStays: [] } });
    await result;
  });

  it('should return the stays', async () => {
    const stays = [{ id: 's1', status: 'UPCOMING' }] as StayRecord[];
    const result = firstValueFrom(service.getMyStays());
    http.expectOne(GRAPHQL_URL).flush({ data: { myStays: stays } });
    expect(await result).toEqual(stays);
  });

  it('should return an empty list when data is missing', async () => {
    const result = firstValueFrom(service.getMyStays());
    http.expectOne(GRAPHQL_URL).flush({});
    expect(await result).toEqual([]);
  });

  it('should throw the first GraphQL error message', async () => {
    const result = firstValueFrom(service.getMyStays());
    http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Forbidden' }] });
    await expect(result).rejects.toThrow('Forbidden');
  });
});
