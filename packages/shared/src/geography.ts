export interface StateRegion {
  code: string;
  name: string;
  cities: string[];
}

export interface CountryMarket {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  lat: number;
  lng: number;
  states: StateRegion[];
}

export const SUPPORTED_COUNTRIES: CountryMarket[] = [
  {
    code: 'IN',
    name: 'India',
    lat: 20.5937,
    lng: 78.9629,
    states: [
      { code: 'MH', name: 'Maharashtra', cities: ['Mumbai', 'Pune', 'Nagpur'] },
      { code: 'KA', name: 'Karnataka', cities: ['Bengaluru', 'Mysuru', 'Mangaluru'] },
      { code: 'DL', name: 'Delhi', cities: ['New Delhi'] },
      { code: 'TG', name: 'Telangana', cities: ['Hyderabad'] },
      { code: 'TN', name: 'Tamil Nadu', cities: ['Chennai', 'Coimbatore'] },
      { code: 'GJ', name: 'Gujarat', cities: ['Ahmedabad', 'Surat'] },
    ],
  },
  {
    code: 'US',
    name: 'United States',
    lat: 37.0902,
    lng: -95.7129,
    states: [
      { code: 'CA', name: 'California', cities: ['San Francisco', 'Los Angeles', 'San Diego'] },
      { code: 'NY', name: 'New York', cities: ['New York City', 'Buffalo'] },
      { code: 'TX', name: 'Texas', cities: ['Austin', 'Dallas', 'Houston'] },
      { code: 'WA', name: 'Washington', cities: ['Seattle', 'Bellevue'] },
      { code: 'FL', name: 'Florida', cities: ['Miami', 'Orlando', 'Tampa'] },
      { code: 'IL', name: 'Illinois', cities: ['Chicago'] },
    ],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    lat: 55.3781,
    lng: -3.436,
    states: [
      { code: 'ENG', name: 'England', cities: ['London', 'Manchester', 'Birmingham', 'Bristol'] },
      { code: 'SCT', name: 'Scotland', cities: ['Edinburgh', 'Glasgow'] },
      { code: 'WLS', name: 'Wales', cities: ['Cardiff'] },
    ],
  },
  {
    code: 'CA',
    name: 'Canada',
    lat: 56.1304,
    lng: -106.3468,
    states: [
      { code: 'ON', name: 'Ontario', cities: ['Toronto', 'Ottawa', 'Waterloo'] },
      { code: 'BC', name: 'British Columbia', cities: ['Vancouver', 'Victoria'] },
      { code: 'QC', name: 'Quebec', cities: ['Montreal', 'Quebec City'] },
      { code: 'AB', name: 'Alberta', cities: ['Calgary', 'Edmonton'] },
    ],
  },
  {
    code: 'AU',
    name: 'Australia',
    lat: -25.2744,
    lng: 133.7751,
    states: [
      { code: 'NSW', name: 'New South Wales', cities: ['Sydney', 'Newcastle'] },
      { code: 'VIC', name: 'Victoria', cities: ['Melbourne'] },
      { code: 'QLD', name: 'Queensland', cities: ['Brisbane', 'Gold Coast'] },
      { code: 'WA', name: 'Western Australia', cities: ['Perth'] },
    ],
  },
  {
    code: 'DE',
    name: 'Germany',
    lat: 51.1657,
    lng: 10.4515,
    states: [
      { code: 'BE', name: 'Berlin', cities: ['Berlin'] },
      { code: 'BY', name: 'Bavaria', cities: ['Munich', 'Nuremberg'] },
      { code: 'HH', name: 'Hamburg', cities: ['Hamburg'] },
      { code: 'HE', name: 'Hesse', cities: ['Frankfurt'] },
      { code: 'NW', name: 'North Rhine-Westphalia', cities: ['Cologne', 'Dusseldorf'] },
    ],
  },
  {
    code: 'AE',
    name: 'UAE',
    lat: 23.4241,
    lng: 53.8478,
    states: [
      { code: 'DU', name: 'Dubai', cities: ['Dubai'] },
      { code: 'AZ', name: 'Abu Dhabi', cities: ['Abu Dhabi'] },
      { code: 'SH', name: 'Sharjah', cities: ['Sharjah'] },
    ],
  },
  {
    code: 'SG',
    name: 'Singapore',
    lat: 1.3521,
    lng: 103.8198,
    states: [{ code: 'SG', name: 'Singapore', cities: ['Singapore'] }],
  },
  {
    code: 'FR',
    name: 'France',
    lat: 46.2276,
    lng: 2.2137,
    states: [
      { code: 'IDF', name: 'Ile-de-France', cities: ['Paris'] },
      { code: 'ARA', name: 'Auvergne-Rhone-Alpes', cities: ['Lyon'] },
    ],
  },
  {
    code: 'NL',
    name: 'Netherlands',
    lat: 52.1326,
    lng: 5.2913,
    states: [
      { code: 'NH', name: 'North Holland', cities: ['Amsterdam'] },
      { code: 'ZH', name: 'South Holland', cities: ['Rotterdam', 'The Hague'] },
    ],
  },
  {
    code: 'JP',
    name: 'Japan',
    lat: 36.2048,
    lng: 138.2529,
    states: [
      { code: '13', name: 'Tokyo', cities: ['Tokyo'] },
      { code: '27', name: 'Osaka', cities: ['Osaka'] },
    ],
  },
  {
    code: 'BR',
    name: 'Brazil',
    lat: -14.235,
    lng: -51.9253,
    states: [
      { code: 'SP', name: 'Sao Paulo', cities: ['Sao Paulo'] },
      { code: 'RJ', name: 'Rio de Janeiro', cities: ['Rio de Janeiro'] },
    ],
  },
];

export function findCountryByNameOrCode(input: string): CountryMarket | undefined {
  const normalized = input.trim().toLowerCase();
  return SUPPORTED_COUNTRIES.find(
    (c) => c.code.toLowerCase() === normalized || c.name.toLowerCase() === normalized
  );
}

export interface CountryLeadStat {
  country: string;
  countryCode: string | null;
  totalLeads: number;
  qualifiedLeads: number;
  companiesCount: number;
}
