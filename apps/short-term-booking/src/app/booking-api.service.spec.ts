import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom } from 'rxjs';
import { TPMA_API_CONFIG } from '@tpma/api-client';
import { BookableProperty, BookingApiService, BookStayInput } from './booking-api.service';

describe('BookingApiService', () => {
  const GRAPHQL_URL = 'http://api.test/graphql';
  let service: BookingApiService;
  let http: HttpTestingController;

  const property: BookableProperty = {
    id: 'p1',
    org: 'palmetto-pearl',
    name: 'Emerald Dune Villa',
    location: 'Santa Rosa Beach, FL',
    beds: 3,
    baths: 2,
    sqft: 1800,
    imageUrl: 'https://img.test/p1.webp',
    ratePeriod: 'NIGHT',
    rateCents: 25000,
    cleaningFeeCents: 15000,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: TPMA_API_CONFIG, useValue: { graphqlUrl: GRAPHQL_URL, imageBaseUrl: 'https://img.test' } },
      ],
    });
    service = TestBed.inject(BookingApiService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  describe('getBookingContext', () => {
    it('should POST the property id to the configured GraphQL endpoint', async () => {
      const result = firstValueFrom(service.getBookingContext('p1'));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.variables).toEqual({ id: 'p1' });
      expect(req.request.body.query).toContain('property(id: $id)');
      expect(req.request.body.query).toContain('bookedDates(propertyId: $id)');
      req.flush({ data: { property, bookedDates: [] } });
      await result;
    });

    it('should return the property and its booked dates', async () => {
      const bookedDates = [{ checkIn: '2026-07-01', checkOut: '2026-07-05' }];
      const result = firstValueFrom(service.getBookingContext('p1'));
      http.expectOne(GRAPHQL_URL).flush({ data: { property, bookedDates } });
      expect(await result).toEqual({ property, bookedDates });
    });

    it('should default to a null property and no booked dates when data is missing', async () => {
      const result = firstValueFrom(service.getBookingContext('p1'));
      http.expectOne(GRAPHQL_URL).flush({});
      expect(await result).toEqual({ property: null, bookedDates: [] });
    });

    it('should throw the first GraphQL error message', async () => {
      const result = firstValueFrom(service.getBookingContext('p1'));
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Not allowed' }, { message: 'Second' }] });
      await expect(result).rejects.toThrow('Not allowed');
    });
  });

  describe('bookStay', () => {
    const input: BookStayInput = { propertyId: 'p1', checkIn: '2026-07-10', checkOut: '2026-07-13', guestCount: 2 };
    const booked = { id: 's1', checkIn: '2026-07-10', checkOut: '2026-07-13', nights: 3, totalCents: 90000, status: 'UPCOMING' };

    it('should send the booking input as mutation variables', async () => {
      const result = firstValueFrom(service.bookStay(input));
      const req = http.expectOne(GRAPHQL_URL);
      expect(req.request.method).toBe('POST');
      expect(req.request.body.query).toContain('mutation');
      expect(req.request.body.variables).toEqual({ input });
      req.flush({ data: { bookStay: booked } });
      expect(await result).toEqual(booked);
    });

    it('should throw the first GraphQL error message', async () => {
      const result = firstValueFrom(service.bookStay(input));
      http.expectOne(GRAPHQL_URL).flush({ errors: [{ message: 'Dates unavailable' }] });
      await expect(result).rejects.toThrow('Dates unavailable');
    });

    it('should throw a generic error when no booking comes back', async () => {
      const result = firstValueFrom(service.bookStay(input));
      http.expectOne(GRAPHQL_URL).flush({ data: {} });
      await expect(result).rejects.toThrow('Booking failed.');
    });
  });
});
