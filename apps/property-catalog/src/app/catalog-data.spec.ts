import { DEMO_LISTINGS } from './catalog-data';

describe('DEMO_LISTINGS', () => {
  it('should have unique ids', () => {
    const ids = DEMO_LISTINGS.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('should include listings for both orgs', () => {
    const orgs = new Set(DEMO_LISTINGS.map((l) => l.org));
    expect(orgs).toEqual(new Set(['palmetto-pearl', 'havenwood']));
  });

  it('should list palmetto-pearl properties as vacation rentals', () => {
    const pp = DEMO_LISTINGS.filter((l) => l.org === 'palmetto-pearl');
    expect(pp.length).toBeGreaterThan(0);
    expect(pp.every((l) => l.type === 'Vacation Rental')).toBe(true);
  });

  it('should list havenwood properties as single-family homes', () => {
    const hw = DEMO_LISTINGS.filter((l) => l.org === 'havenwood');
    expect(hw.length).toBeGreaterThan(0);
    expect(hw.every((l) => l.type === 'Single-Family Home')).toBe(true);
  });

  it('should include at least one unavailable listing', () => {
    expect(DEMO_LISTINGS.some((l) => !l.available)).toBe(true);
  });
});
