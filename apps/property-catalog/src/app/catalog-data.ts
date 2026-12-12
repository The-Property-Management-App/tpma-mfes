export interface PropertyListing {
  id: string;
  org: 'palmetto-pearl' | 'havenwood';
  name: string;
  location: string;
  type: 'Vacation Rental' | 'Single-Family Home';
  rateLabel: string;
  beds: number;
  baths: number;
  available: boolean;
}

export const DEMO_LISTINGS: PropertyListing[] = [
  {
    id: 'pp-1',
    org: 'palmetto-pearl',
    name: 'Emerald Dune Villa',
    location: 'Destin, FL',
    type: 'Vacation Rental',
    rateLabel: '$340 / night',
    beds: 3,
    baths: 2,
    available: true,
  },
  {
    id: 'pp-2',
    org: 'palmetto-pearl',
    name: 'Gulf Breeze Cottage',
    location: '30A / Santa Rosa Beach, FL',
    type: 'Vacation Rental',
    rateLabel: '$285 / night',
    beds: 2,
    baths: 2,
    available: true,
  },
  {
    id: 'hw-1',
    org: 'havenwood',
    name: '412 Oakridge Trail',
    location: 'Woodstock, GA',
    type: 'Single-Family Home',
    rateLabel: '$2,450 / mo',
    beds: 4,
    baths: 2.5,
    available: true,
  },
  {
    id: 'hw-2',
    org: 'havenwood',
    name: '118 Maple Hollow Ct',
    location: 'Canton, GA',
    type: 'Single-Family Home',
    rateLabel: '$2,150 / mo',
    beds: 3,
    baths: 2,
    available: false,
  },
];
