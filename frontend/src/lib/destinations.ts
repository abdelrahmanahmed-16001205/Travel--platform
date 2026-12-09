export type Region = 'Middle East & Africa' | 'Europe' | 'Americas' | 'Asia-Pacific';

export type DestinationInfo = {
  code: string;
  city: string;
  cityId: string;
  country: string;
  countryCode: string;
  region: Region;
  flag: string;
  timeZone: string;
  currency: string;
  language: string;
  bestSeason: string;
  tagline: string;
  description: string;
  highlights: string[];
  cuisine: string[];
  travelTip: string;
  /** Latitude / Longitude for accurate world map projection */
  lat: number;
  lon: number;
  gradient: string;
};

export function projectGeo(lat: number, lon: number): [number, number] {
  const x = ((lon + 180) / 360) * 1000;
  const y = ((90 - lat) / 180) * 500;
  return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
}

export const DESTINATIONS: DestinationInfo[] = [
  {
    code: 'CAI',
    city: 'Cairo',
    cityId: 'cairo',
    country: 'Egypt',
    countryCode: 'EG',
    region: 'Middle East & Africa',
    flag: '🇪🇬',
    timeZone: 'Africa/Cairo',
    currency: 'EGP (Egyptian Pound)',
    language: 'Arabic',
    bestSeason: 'Oct – Apr',
    tagline: 'Pyramids, Nile sunsets & 5,000 years of history',
    description:
      'Where ancient pharaonic wonders meet vibrant Nile-side cafés, bustling Khan el-Khalili bazaars, and the Grand Egyptian Museum.',
    highlights: ['Great Pyramids of Giza', 'Grand Egyptian Museum', 'Nile Felucca Sail', 'Khan el-Khalili Bazaar'],
    cuisine: ['Koshari', 'Ful & Taameya', 'Grilled Kofta', 'Om Ali'],
    travelTip: 'Book Giza visits at sunrise and take a sunset felucca near Zamalek.',
    lat: 30.0444,
    lon: 31.2357,
    gradient: 'from-amber-500 to-orange-600',
  },
  {
    code: 'SSH',
    city: 'Sharm El Sheikh',
    cityId: 'sharm_el_sheikh',
    country: 'Egypt',
    countryCode: 'EG',
    region: 'Middle East & Africa',
    flag: '🇪🇬',
    timeZone: 'Africa/Cairo',
    currency: 'EGP (Egyptian Pound)',
    language: 'Arabic',
    bestSeason: 'Year-round (best Sep – May)',
    tagline: 'Crystal Red Sea reefs & Sinai desert stargazing',
    description:
      'World-famous coral diving in Ras Mohammed National Park paired with sunlit lagoons and Sinai canyon excursions.',
    highlights: ['Ras Mohammed Reef', 'Naama Bay', 'SOHO Square', 'Mount Sinai Dawn Trek'],
    cuisine: ['Red Sea Seafood', 'Bedouin Zarb', 'Mint Lemonade'],
    travelTip: 'Pack reef-safe sunscreen and book a morning boat to Tiran Island.',
    lat: 27.9158,
    lon: 34.3299,
    gradient: 'from-cyan-500 to-teal-600',
  },
  {
    code: 'DXB',
    city: 'Dubai',
    cityId: 'dubai',
    country: 'United Arab Emirates',
    countryCode: 'AE',
    region: 'Middle East & Africa',
    flag: '🇦🇪',
    timeZone: 'Asia/Dubai',
    currency: 'AED (UAE Dirham)',
    language: 'Arabic & English',
    bestSeason: 'Nov – Mar',
    tagline: 'Futuristic skyline, desert dunes & luxury marinas',
    description:
      'A dazzling crossroads of record-breaking architecture, Al Fahidi heritage lanes, golden desert safaris, and world-class dining.',
    highlights: ['Burj Khalifa & Fountain', 'Museum of the Future', 'Al Fahidi Historic District', 'Desert Safari'],
    cuisine: ['Machboos', 'Luqaimat', 'Shawarma', 'Arabic Coffee & Dates'],
    travelTip: 'Use the driverless Dubai Metro Red Line to skip peak-hour Sheikh Zayed traffic.',
    lat: 25.2048,
    lon: 55.2708,
    gradient: 'from-sky-500 to-blue-700',
  },
  {
    code: 'DOH',
    city: 'Doha',
    cityId: 'doha',
    country: 'Qatar',
    countryCode: 'QA',
    region: 'Middle East & Africa',
    flag: '🇶🇦',
    timeZone: 'Asia/Qatar',
    currency: 'QAR (Qatari Riyal)',
    language: 'Arabic & English',
    bestSeason: 'Nov – Mar',
    tagline: 'Museum architecture, Pearl marinas & Souq Waqif',
    description:
      'Discover I. M. Pei’s Museum of Islamic Art, atmospheric spice alleys at Souq Waqif, and desert-meets-sea Khor Al Adaid.',
    highlights: ['Souq Waqif', 'Museum of Islamic Art', 'The Pearl-Qatar', 'Katara Cultural Village'],
    cuisine: ['Majboos', 'Karak Chai', 'Madrouba'],
    travelTip: 'Visit Souq Waqif after 6 PM when the courtyard restaurants and falconry lanes come alive.',
    lat: 25.2854,
    lon: 51.531,
    gradient: 'from-rose-600 to-purple-800',
  },
  {
    code: 'RUH',
    city: 'Riyadh',
    cityId: 'riyadh',
    country: 'Saudi Arabia',
    countryCode: 'SA',
    region: 'Middle East & Africa',
    flag: '🇸🇦',
    timeZone: 'Asia/Riyadh',
    currency: 'SAR (Saudi Riyal)',
    language: 'Arabic',
    bestSeason: 'Oct – Mar',
    tagline: 'Diriyah heritage mud-brick palaces & Edge of the World',
    description:
      'Saudi Arabia’s dynamic capital blends UNESCO-listed At-Turaif in Diriyah with dramatic Tuwaiq escarpment cliffs and modern boulevards.',
    highlights: ['Historic Diriyah (At-Turaif)', 'Kingdom Centre Sky Bridge', 'Edge of the World', 'Boulevard City'],
    cuisine: ['Kabsa', 'Jareesh', 'Saudi Qahwa & Dates'],
    travelTip: 'Plan a 4x4 sunset excursion to Jebel Fihrayn (Edge of the World) outside the city.',
    lat: 24.7136,
    lon: 46.6753,
    gradient: 'from-emerald-600 to-green-800',
  },
  {
    code: 'IST',
    city: 'Istanbul',
    cityId: 'istanbul',
    country: 'Turkey',
    countryCode: 'TR',
    region: 'Europe',
    flag: '🇹🇷',
    timeZone: 'Europe/Istanbul',
    currency: 'TRY (Turkish Lira)',
    language: 'Turkish',
    bestSeason: 'Apr – Jun, Sep – Nov',
    tagline: 'Where Europe meets Asia across the Bosphorus',
    description:
      'Byzantine domes, Ottoman palaces, ferry crossings between continents, and aromatic street food from Sultanahmet to Kadıköy.',
    highlights: ['Hagia Sophia & Blue Mosque', 'Bosphorus Ferry Cruise', 'Galata Tower', 'Grand Bazaar'],
    cuisine: ['Turkish Breakfast', 'Simit & Çay', 'İskender Kebab', 'Pistachio Baklava'],
    travelTip: 'Grab an Istanbulkart at the airport for instant trams, metros, and Bosphorus ferries.',
    lat: 41.0082,
    lon: 28.9784,
    gradient: 'from-red-500 to-rose-700',
  },
  {
    code: 'LHR',
    city: 'London',
    cityId: 'london',
    country: 'United Kingdom',
    countryCode: 'GB',
    region: 'Europe',
    flag: '🇬🇧',
    timeZone: 'Europe/London',
    currency: 'GBP (British Pound)',
    language: 'English',
    bestSeason: 'May – Sep',
    tagline: 'Royal parks, West End theatre & historic Thames bridges',
    description:
      'Explore world-class free museums, Borough Market food stalls, Covent Garden lanes, and centuries of royal heritage.',
    highlights: ['Tower of London', 'British Museum', 'Borough Market', 'West End & Soho'],
    cuisine: ['Fish & Chips', 'Sunday Roast', 'Borough Market Pies', 'Afternoon Tea'],
    travelTip: 'Tap any contactless card or phone directly on Tube gates—no paper tickets needed.',
    lat: 51.5074,
    lon: -0.1278,
    gradient: 'from-emerald-500 to-teal-700',
  },
  {
    code: 'CDG',
    city: 'Paris',
    cityId: 'paris',
    country: 'France',
    countryCode: 'FR',
    region: 'Europe',
    flag: '🇫🇷',
    timeZone: 'Europe/Paris',
    currency: 'EUR (Euro)',
    language: 'French',
    bestSeason: 'Apr – Jun, Sep – Oct',
    tagline: 'Art, riverside bouquinistes & candlelit brasseries',
    description:
      'Stroll along the Seine from Notre-Dame to the Eiffel Tower, linger in Le Marais bakeries, and explore the Louvre’s masterpieces.',
    highlights: ['Eiffel Tower & Trocadéro', 'Louvre Museum', 'Montmartre & Sacré-Cœur', 'Le Marais'],
    cuisine: ['Warm Croissants', 'Steak Frites', 'Crème Brûlée', 'Macarons'],
    travelTip: 'Reserve Louvre and Eiffel Tower timed entries at least a week ahead.',
    lat: 48.8566,
    lon: 2.3522,
    gradient: 'from-indigo-500 to-purple-700',
  },
  {
    code: 'FRA',
    city: 'Frankfurt',
    cityId: 'frankfurt',
    country: 'Germany',
    countryCode: 'DE',
    region: 'Europe',
    flag: '🇩🇪',
    timeZone: 'Europe/Berlin',
    currency: 'EUR (Euro)',
    language: 'German',
    bestSeason: 'May – Sep',
    tagline: 'Römerberg timber houses, Main River & European hub',
    description:
      'Germany’s sleek financial skyline wraps around medieval Römerberg square, museum embankments, and nearby Rhine castle valleys.',
    highlights: ['Römerberg Old Town', 'Main Tower Observation Deck', 'Museumsufer', 'Palmengarten'],
    cuisine: ['Frankfurter Würstchen', 'Grüne Soße', 'Apfelwein', 'Pretzels'],
    travelTip: 'Take a 45-minute regional train from Frankfurt Hbf to Heidelberg or the Rhine Gorge.',
    lat: 50.1109,
    lon: 8.6821,
    gradient: 'from-slate-600 to-blue-800',
  },
  {
    code: 'FCO',
    city: 'Rome',
    cityId: 'rome',
    country: 'Italy',
    countryCode: 'IT',
    region: 'Europe',
    flag: '🇮🇹',
    timeZone: 'Europe/Rome',
    currency: 'EUR (Euro)',
    language: 'Italian',
    bestSeason: 'Apr – Jun, Sep – Oct',
    tagline: 'Ancient amphitheatres, piazzas & artisanal gelato',
    description:
      'Every cobblestone corner reveals two millennia of art—from the Colosseum and Pantheon to lively Trastevere trattorias.',
    highlights: ['Colosseum & Roman Forum', 'Pantheon', 'Trevi Fountain', 'Trastevere Evening Walk'],
    cuisine: ['Cacio e Pepe', 'Carbonara', 'Supplì', 'Artisanal Gelato'],
    travelTip: 'Visit Trevi Fountain before 7:30 AM for peaceful photos without crowds.',
    lat: 41.9028,
    lon: 12.4964,
    gradient: 'from-orange-500 to-red-600',
  },
  {
    code: 'BCN',
    city: 'Barcelona',
    cityId: 'barcelona',
    country: 'Spain',
    countryCode: 'ES',
    region: 'Europe',
    flag: '🇪🇸',
    timeZone: 'Europe/Madrid',
    currency: 'EUR (Euro)',
    language: 'Spanish & Catalan',
    bestSeason: 'May – Jun, Sep – Oct',
    tagline: 'Gaudí architecture, Mediterranean beaches & tapas',
    description:
      'Soak up surreal modernist spires at Sagrada Família, Gothic Quarter alleyways, and golden Barceloneta sea breezes.',
    highlights: ['Sagrada Família', 'Park Güell', 'Gothic Quarter', 'Barceloneta Beach'],
    cuisine: ['Paella', 'Patatas Bravas', 'Jamón Ibérico', 'Churros con Chocolate'],
    travelTip: 'Book morning sunlight slots for Sagrada Família to see the stained glass glow.',
    lat: 41.3874,
    lon: 2.1686,
    gradient: 'from-amber-500 to-rose-600',
  },
  {
    code: 'JFK',
    city: 'New York',
    cityId: 'new_york',
    country: 'United States',
    countryCode: 'US',
    region: 'Americas',
    flag: '🇺🇸',
    timeZone: 'America/New_York',
    currency: 'USD (US Dollar)',
    language: 'English',
    bestSeason: 'Apr – Jun, Sep – Nov',
    tagline: 'Central Park, Broadway lights & iconic skyline',
    description:
      'The city that never sleeps—from Central Park foliage and Statue of Liberty ferries to Brooklyn Bridge walks and SoHo cafés.',
    highlights: ['Central Park', 'Top of the Rock / Edge', 'Brooklyn Bridge', 'Times Square & Broadway'],
    cuisine: ['NY Thin-Crust Pizza', 'Everything Bagels', 'Pastrami on Rye', 'Cheesecake'],
    travelTip: 'Walk the Brooklyn Bridge from Brooklyn toward Manhattan at sunset for skyline views.',
    lat: 40.7128,
    lon: -74.006,
    gradient: 'from-blue-600 to-indigo-800',
  },
  {
    code: 'YYZ',
    city: 'Toronto',
    cityId: 'toronto',
    country: 'Canada',
    countryCode: 'CA',
    region: 'Americas',
    flag: '🇨🇦',
    timeZone: 'America/Toronto',
    currency: 'CAD (Canadian Dollar)',
    language: 'English & French',
    bestSeason: 'May – Oct',
    tagline: 'CN Tower views, island ferries & multicultural food',
    description:
      'Vibrant Lake Ontario metropolis connecting historic Distillery District brick lanes, Kensington Market, and Niagara day trips.',
    highlights: ['CN Tower', 'Distillery District', 'Toronto Islands Ferry', 'St. Lawrence Market'],
    cuisine: ['Peameal Bacon Sandwich', 'Poutine', 'Butter Tarts', 'Global Street Food'],
    travelTip: 'Take the 15-minute ferry to Centre Island for the cleanest panoramic photo of Toronto.',
    lat: 43.6532,
    lon: -79.3832,
    gradient: 'from-red-600 to-rose-800',
  },
  {
    code: 'HND',
    city: 'Tokyo',
    cityId: 'tokyo',
    country: 'Japan',
    countryCode: 'JP',
    region: 'Asia-Pacific',
    flag: '🇯🇵',
    timeZone: 'Asia/Tokyo',
    currency: 'JPY (Japanese Yen)',
    language: 'Japanese',
    bestSeason: 'Mar – May, Oct – Nov',
    tagline: 'Neon Shibuya crossings, ancient shrines & Michelin ramen',
    description:
      'Seamless bullet trains, tranquil Meiji shrines tucked in cedar forests, Shibuya sky decks, and unmatched culinary craftsmanship.',
    highlights: ['Shibuya Sky & Crossing', 'Senso-ji Temple', 'Meiji Shrine', 'Tsukiji Outer Market'],
    cuisine: ['Omakase Sushi', 'Tonkotsu Ramen', 'Matcha Sweets', 'Wagyu Yakiniku'],
    travelTip: 'Add a digital Suica/PASMO card to Apple or Google Wallet before landing at Haneda.',
    lat: 35.6762,
    lon: 139.6503,
    gradient: 'from-fuchsia-500 to-pink-700',
  },
  {
    code: 'SIN',
    city: 'Singapore',
    cityId: 'singapore',
    country: 'Singapore',
    countryCode: 'SG',
    region: 'Asia-Pacific',
    flag: '🇸🇬',
    timeZone: 'Asia/Singapore',
    currency: 'SGD (Singapore Dollar)',
    language: 'English, Malay, Mandarin, Tamil',
    bestSeason: 'Year-round (best Feb – Apr)',
    tagline: 'Gardens by the Bay, hawker legends & Jewel waterfall',
    description:
      'A lush garden city-state famed for futuristic Supertree Groves, heritage Chinatown & Kampong Glam, and UNESCO hawker centres.',
    highlights: ['Gardens by the Bay', 'Marina Bay Sands SkyPark', 'Jewel Changi Vortex', 'Maxwell Food Centre'],
    cuisine: ['Hainanese Chicken Rice', 'Laksa', 'Chilli Crab', 'Kaya Toast'],
    travelTip: 'Catch the free Garden Rhapsody light-and-music show under the Supertrees at 7:45 PM.',
    lat: 1.3521,
    lon: 103.8198,
    gradient: 'from-teal-500 to-emerald-700',
  },
  {
    code: 'SYD',
    city: 'Sydney',
    cityId: 'sydney',
    country: 'Australia',
    countryCode: 'AU',
    region: 'Asia-Pacific',
    flag: '🇦🇺',
    timeZone: 'Australia/Sydney',
    currency: 'AUD (Australian Dollar)',
    language: 'English',
    bestSeason: 'Sep – Nov, Mar – May',
    tagline: 'Opera House sails, Bondi coastal walks & harbour ferries',
    description:
      'Sun-drenched harbour life combining the iconic Opera House, golden surf beaches from Bondi to Coogee, and Blue Mountains cliffs.',
    highlights: ['Sydney Opera House', 'Harbour Bridge Walk', 'Bondi to Coogee Trail', 'Manly Ferry'],
    cuisine: ['Flat White Coffee', 'Barramundi', 'Sydney Rock Oysters', 'Pavlova'],
    travelTip: 'Take the public ferry from Circular Quay to Manly at sunset for unbeatable harbour views.',
    lat: -33.8688,
    lon: 151.2093,
    gradient: 'from-blue-500 to-cyan-700',
  },
];

export function destinationByCode(code?: string | null): DestinationInfo | undefined {
  if (!code) return undefined;
  const upper = code.trim().toUpperCase();
  return DESTINATIONS.find((d) => d.code === upper || d.cityId.toUpperCase() === upper);
}

export function localClock(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return '';
  }
}

export function defaultTravelDate(daysFromNow = 1): string {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  return date.toISOString().slice(0, 10);
}
