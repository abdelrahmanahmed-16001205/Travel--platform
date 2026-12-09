import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Hotel } from './hotel.schema';

const OPEN_AVAILABILITY = [
  { start: new Date('2025-01-01T00:00:00.000Z'), end: new Date('2029-12-31T23:59:59.000Z') },
];

const DEFAULT_TIERS = [
  { daysBefore: 7, refundPercent: 100 },
  { daysBefore: 2, refundPercent: 50 },
  { daysBefore: 0, refundPercent: 0 },
];

const PHOTOS = {
  luxuryPool: '/hotel-photos/palace-pool.svg',
  modernLobby: '/hotel-photos/modern-suite.svg',
  citySkyline: '/hotel-photos/skyline-tower.svg',
  resort: '/hotel-photos/beach-resort.svg',
  boutique: '/hotel-photos/boutique-courtyard.svg',
  suite: '/hotel-photos/modern-suite.svg',
  beach: '/hotel-photos/beach-resort.svg',
  classic: '/hotel-photos/heritage-grand.svg',
  nile: '/hotel-photos/nile-terrace.svg',
  harbour: '/hotel-photos/harbour-quay.svg',
};

const PHOTO_CYCLE = [
  [PHOTOS.nile, PHOTOS.luxuryPool, PHOTOS.modernLobby],
  [PHOTOS.luxuryPool, PHOTOS.modernLobby, PHOTOS.classic],
  [PHOTOS.citySkyline, PHOTOS.modernLobby, PHOTOS.harbour],
  [PHOTOS.beach, PHOTOS.luxuryPool, PHOTOS.boutique],
  [PHOTOS.classic, PHOTOS.boutique, PHOTOS.modernLobby],
];

function makeRooms(basePrice: number) {
  return [
    {
      roomName: 'Standard Urban Twin',
      type: 'Twin',
      beds: 2,
      maxOccupancy: 2,
      pricePerNight: basePrice,
      active: true,
      availableRanges: OPEN_AVAILABILITY,
      blockedRanges: [],
    },
    {
      roomName: 'Deluxe Panoramic King',
      type: 'Double',
      beds: 1,
      maxOccupancy: 2,
      pricePerNight: Math.round(basePrice * 1.35),
      active: true,
      availableRanges: OPEN_AVAILABILITY,
      blockedRanges: [],
    },
    {
      roomName: 'Executive Skyline Suite',
      type: 'Suite',
      beds: 2,
      maxOccupancy: 4,
      pricePerNight: Math.round(basePrice * 2.1),
      active: true,
      availableRanges: OPEN_AVAILABILITY,
      blockedRanges: [],
    },
    {
      roomName: 'Grand Family Residence',
      type: 'Family',
      beds: 3,
      maxOccupancy: 6,
      pricePerNight: Math.round(basePrice * 2.6),
      active: true,
      availableRanges: OPEN_AVAILABILITY,
      blockedRanges: [],
    },
  ];
}

const SEED_HOTELS = [
  {
    name: 'Nile Crown Palace',
    address: '14 Corniche El Nil, Garden City',
    city: 'cairo',
    country: 'EG',
    description: 'Overlooking the timeless Nile River with rooftop infinity pool, private felucca dock, and views toward the Giza plateau.',
    photos: [PHOTOS.luxuryPool, PHOTOS.suite, PHOTOS.classic],
    amenities: ['WiFi', 'Pool', 'Spa', 'Airport Shuttle', 'Breakfast Included', 'Nile View'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 142,
    basePrice: 165,
  },
  {
    name: 'Zamalek Boutique Residence',
    address: '28 Hassan Sabry St, Zamalek',
    city: 'cairo',
    country: 'EG',
    description: 'Leafy island sanctuary in Cairo’s art district, walking distance to galleries, cafés, and Cairo Tower.',
    photos: [PHOTOS.boutique, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Breakfast Included', 'Cafe', 'Airport Shuttle', 'Concierge'],
    stars: 4,
    averageRating: 4.6,
    ratingCount: 89,
    basePrice: 95,
  },
  {
    name: 'Red Sea Coral Sanctuary',
    address: 'Naama Bay Promenade, South Sinai',
    city: 'sharm_el_sheikh',
    country: 'EG',
    description: 'Beachfront Red Sea dive resort featuring private coral reef jetty, lagoon pools, and sunset Bedouin lounge.',
    photos: [PHOTOS.beach, PHOTOS.resort],
    amenities: ['WiFi', 'Private Beach', 'Pool', 'Diving Center', 'Spa', 'All Inclusive Option'],
    stars: 5,
    averageRating: 4.9,
    ratingCount: 210,
    basePrice: 185,
  },
  {
    name: 'Burj Horizon Grand Hotel',
    address: 'Sheikh Mohammed bin Rashid Blvd, Downtown',
    city: 'dubai',
    country: 'AE',
    description: 'Architectural icon steps from Dubai Fountain with sky-high infinity deck, Michelin dining, and chauffeur transfers.',
    photos: [PHOTOS.citySkyline, PHOTOS.luxuryPool, PHOTOS.suite],
    amenities: ['WiFi', 'Rooftop Pool', 'Spa', 'Gym', 'Valet Parking', 'Sky Lounge'],
    stars: 5,
    averageRating: 4.9,
    ratingCount: 318,
    basePrice: 280,
  },
  {
    name: 'Marina Pearl Suites Dubai',
    address: 'Dubai Marina Walk, Pier 7',
    city: 'dubai',
    country: 'AE',
    description: 'Sunlit waterfront suites overlooking superyachts and JBR beach with direct tram access across Dubai.',
    photos: [PHOTOS.modernLobby, PHOTOS.resort],
    amenities: ['WiFi', 'Pool', 'Beach Access', 'Gym', 'Kitchenette'],
    stars: 4,
    averageRating: 4.5,
    ratingCount: 127,
    basePrice: 155,
  },
  {
    name: 'Pearl Crescent Doha',
    address: 'West Bay Lagoon, Corniche',
    city: 'doha',
    country: 'QA',
    description: 'Qatari waterfront luxury blending alabaster courtyards, private beach cabanas, and Souq Waqif shuttle.',
    photos: [PHOTOS.resort, PHOTOS.luxuryPool],
    amenities: ['WiFi', 'Private Beach', 'Spa', 'Pool', 'Airport Shuttle', 'Fine Dining'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 94,
    basePrice: 220,
  },
  {
    name: 'Diriyah Oasis Hotel',
    address: 'King Fahd Road, Olaya District',
    city: 'riyadh',
    country: 'SA',
    description: 'Contemporary Najdi-inspired sanctuary in central Riyadh with serene courtyard gardens and wellness hammam.',
    photos: [PHOTOS.classic, PHOTOS.suite],
    amenities: ['WiFi', 'Spa', 'Gym', 'Pool', 'Business Lounge', 'Breakfast Included'],
    stars: 5,
    averageRating: 4.7,
    ratingCount: 76,
    basePrice: 195,
  },
  {
    name: 'Bosphorus Velvet Palace',
    address: 'Çırağan Caddesi, Beşiktaş',
    city: 'istanbul',
    country: 'TR',
    description: 'Historic waterfront mansion bridging Europe and Asia with Turkish hammam, Bosphorus terrace, and ferry pier.',
    photos: [PHOTOS.classic, PHOTOS.luxuryPool],
    amenities: ['WiFi', 'Hammam Spa', 'Bosphorus View', 'Breakfast Included', 'Concierge'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 164,
    basePrice: 175,
  },
  {
    name: 'Galata Rooftop House',
    address: 'Serdar-ı Ekrem Sk, Beyoğlu',
    city: 'istanbul',
    country: 'TR',
    description: 'Design-forward boutique hotel beneath Galata Tower with panoramic Golden Horn breakfast terrace.',
    photos: [PHOTOS.boutique, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Rooftop Terrace', 'Breakfast Included', 'Airport Shuttle'],
    stars: 4,
    averageRating: 4.6,
    ratingCount: 112,
    basePrice: 105,
  },
  {
    name: 'Mayfair Heritage Club',
    address: '42 Mount Street, Mayfair',
    city: 'london',
    country: 'GB',
    description: 'Timeless Georgian townhouse elegance steps from Hyde Park, Bond Street, and West End theatres.',
    photos: [PHOTOS.classic, PHOTOS.suite],
    amenities: ['WiFi', 'Afternoon Tea', 'Concierge', 'Gym', '24h Room Service'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 205,
    basePrice: 290,
  },
  {
    name: 'Soho Brickhouse Hotel',
    address: '19 Wardour Street, Soho',
    city: 'london',
    country: 'GB',
    description: 'Vibrant industrial-chic rooms in the heart of central London with vinyl listening lounge and espresso bar.',
    photos: [PHOTOS.boutique, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Cafe', 'Bar', 'Express Check-in'],
    stars: 4,
    averageRating: 4.5,
    ratingCount: 141,
    basePrice: 175,
  },
  {
    name: 'Maison Lumière Champs-Élysées',
    address: '18 Avenue Marceau, 8th Arr.',
    city: 'paris',
    country: 'FR',
    description: 'Haussmannian luxury suites featuring wrought-iron balconies, Eiffel Tower glimpses, and patisserie mornings.',
    photos: [PHOTOS.suite, PHOTOS.classic],
    amenities: ['WiFi', 'Eiffel View', 'Spa', 'Breakfast Included', 'Concierge'],
    stars: 5,
    averageRating: 4.9,
    ratingCount: 260,
    basePrice: 310,
  },
  {
    name: 'Le Marais Atelier Stay',
    address: '9 Rue des Archives, Le Marais',
    city: 'paris',
    country: 'FR',
    description: 'Intimate courtyard hotel tucked inside historic Le Marais, moments from the Seine and Louvre.',
    photos: [PHOTOS.boutique, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Courtyard Garden', 'Breakfast Included', 'Bike Rental'],
    stars: 4,
    averageRating: 4.6,
    ratingCount: 118,
    basePrice: 185,
  },
  {
    name: 'Main Tower Skyline Hotel',
    address: 'Neue Mainzer Str. 52, Innenstadt',
    city: 'frankfurt',
    country: 'DE',
    description: 'Sleek glass-tower stay in Frankfurt’s financial heart with panoramic Taunus mountain views and direct S-Bahn access.',
    photos: [PHOTOS.citySkyline, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Sky Bar', 'Gym', 'Sauna', 'Business Center'],
    stars: 5,
    averageRating: 4.7,
    ratingCount: 92,
    basePrice: 170,
  },
  {
    name: 'Villa Borghese Grand',
    address: 'Via Veneto 74, Centro Storico',
    city: 'rome',
    country: 'IT',
    description: 'Renaissance marble palazzo with lemon-tree rooftop dining, steps from Spanish Steps and Trevi Fountain.',
    photos: [PHOTOS.classic, PHOTOS.resort],
    amenities: ['WiFi', 'Rooftop Dining', 'Spa', 'Breakfast Included', 'Airport Shuttle'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 179,
    basePrice: 245,
  },
  {
    name: 'Eixample Terrace Barcelona',
    address: 'Passeig de Gràcia 88',
    city: 'barcelona',
    country: 'ES',
    description: 'Modernist Catalan hotel near Gaudí landmarks featuring rooftop plunge pool and tapas veranda.',
    photos: [PHOTOS.luxuryPool, PHOTOS.boutique],
    amenities: ['WiFi', 'Rooftop Pool', 'Tapas Bar', 'Breakfast Included', 'Bike Rental'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 156,
    basePrice: 215,
  },
  {
    name: 'Midtown Hudson Observatory',
    address: '350 W 42nd Street, Manhattan',
    city: 'new_york',
    country: 'US',
    description: 'Floor-to-ceiling Manhattan skyline views, rooftop glass lounge, and instant subway access to Broadway and SoHo.',
    photos: [PHOTOS.citySkyline, PHOTOS.suite],
    amenities: ['WiFi', 'Rooftop Lounge', 'Gym', 'Concierge', 'Pet Friendly'],
    stars: 5,
    averageRating: 4.7,
    ratingCount: 289,
    basePrice: 295,
  },
  {
    name: 'SoHo Loft House NYC',
    address: '112 Mercer Street, SoHo',
    city: 'new_york',
    country: 'US',
    description: 'Cast-iron loft suites in cobblestone SoHo surrounded by flagship boutiques and acclaimed bistros.',
    photos: [PHOTOS.modernLobby, PHOTOS.boutique],
    amenities: ['WiFi', 'Art Gallery', 'Espresso Bar', 'Gym'],
    stars: 4,
    averageRating: 4.5,
    ratingCount: 134,
    basePrice: 210,
  },
  {
    name: 'Harbourfront CN Suites',
    address: '215 Bremner Blvd, Downtown',
    city: 'toronto',
    country: 'CA',
    description: 'Lake Ontario waterfront tower next to CN Tower and Union Station Express with indoor heated sky pool.',
    photos: [PHOTOS.citySkyline, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Indoor Pool', 'Gym', 'Lake View', 'Restaurant'],
    stars: 5,
    averageRating: 4.7,
    ratingCount: 115,
    basePrice: 205,
  },
  {
    name: 'Ginza Lantern Sanctuary',
    address: '6-10-1 Ginza, Chuo-ku',
    city: 'tokyo',
    country: 'JP',
    description: 'Serene Japanese minimalism high above Tokyo’s Ginza district with hinoki cedar onsen baths and omakase dining.',
    photos: [PHOTOS.suite, PHOTOS.modernLobby],
    amenities: ['WiFi', 'Onsen Spa', 'Tea Lounge', 'Breakfast Included', 'Concierge'],
    stars: 5,
    averageRating: 4.9,
    ratingCount: 243,
    basePrice: 265,
  },
  {
    name: 'Shibuya Pulse Boutique',
    address: '2-24-12 Shibuya, Shibuya-ku',
    city: 'tokyo',
    country: 'JP',
    description: 'Ultra-connected urban base overlooking Shibuya Crossing with automated check-in and midnight ramen bar.',
    photos: [PHOTOS.boutique, PHOTOS.citySkyline],
    amenities: ['WiFi', 'Sky Bar', '24h Reception', 'Laundry'],
    stars: 4,
    averageRating: 4.6,
    ratingCount: 162,
    basePrice: 155,
  },
  {
    name: 'Marina Bay Emerald Tower',
    address: '8 Marina View, Marina Bay',
    city: 'singapore',
    country: 'SG',
    description: 'Biophilic sky-garden hotel overlooking Gardens by the Bay with suspended infinity pool and hawker-inspired dining.',
    photos: [PHOTOS.luxuryPool, PHOTOS.citySkyline],
    amenities: ['WiFi', 'Infinity Pool', 'Sky Garden', 'Spa', 'Gym'],
    stars: 5,
    averageRating: 4.9,
    ratingCount: 224,
    basePrice: 275,
  },
  {
    name: 'Harbour Opera Quay Hotel',
    address: '71 Circular Quay West, The Rocks',
    city: 'sydney',
    country: 'AU',
    description: 'Direct views of Sydney Opera House and Harbour Bridge with sandstone courtyard dining and ferry access.',
    photos: [PHOTOS.beach, PHOTOS.luxuryPool],
    amenities: ['WiFi', 'Harbour View', 'Pool', 'Spa', 'Breakfast Included'],
    stars: 5,
    averageRating: 4.8,
    ratingCount: 188,
    basePrice: 240,
  },
];

@Injectable()
export class HotelSeedService implements OnModuleInit {
  private readonly logger = new Logger(HotelSeedService.name);

  constructor(@InjectModel(Hotel.name) private readonly hotels: Model<Hotel>) {}

  async onModuleInit() {
    try {
      const existingHotels = await this.hotels.find().select('name photos').lean();
      const existingNames = new Set(existingHotels.map((h) => h.name));
      const seededPhotoMap = new Map(SEED_HOTELS.map((h) => [h.name, h.photos]));

      const missing = SEED_HOTELS.filter((h) => !existingNames.has(h.name)).map((h) => ({
        name: h.name,
        address: h.address,
        city: h.city,
        country: h.country,
        description: h.description,
        photos: h.photos,
        amenities: h.amenities,
        stars: h.stars,
        checkInTime: '14:00',
        checkOutTime: '11:00',
        active: true,
        averageRating: h.averageRating,
        ratingCount: h.ratingCount,
        acceptedPayments: ['Visa', 'Mastercard', 'American Express'],
        policyNotes: 'Photo ID and credit card required at check-in. Early check-in subject to availability.',
        cancellationTiers: DEFAULT_TIERS,
        rooms: makeRooms(h.basePrice),
      }));

      if (missing.length > 0) {
        await this.hotels.insertMany(missing, { ordered: false });
        this.logger.log(`Seeded ${missing.length} signature hotel(s) across world destinations`);
      }

      // Ensure every existing hotel in DB has reliable working photos
      let fallbackIdx = 0;
      const updates: Array<{ updateOne: { filter: { _id: unknown }; update: { $set: { photos: string[] } } } }> = [];
      for (const h of existingHotels) {
        const list = h.photos ?? [];
        const needsRepair =
          list.length === 0 ||
          list.some((url) => /example\.com|images\.unsplash\.com/i.test(url));
        if (needsRepair) {
          const replacement = seededPhotoMap.get(h.name) ?? PHOTO_CYCLE[fallbackIdx % PHOTO_CYCLE.length];
          fallbackIdx += 1;
          updates.push({
            updateOne: {
              filter: { _id: h._id },
              update: { $set: { photos: replacement } },
            },
          });
        }
      }
      if (updates.length > 0) {
        await this.hotels.bulkWrite(updates, { ordered: false });
        this.logger.log(`Updated reliable hotel gallery photos for ${updates.length} hotel(s)`);
      }
    } catch (err) {
      this.logger.warn(`Could not seed hotels: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}
