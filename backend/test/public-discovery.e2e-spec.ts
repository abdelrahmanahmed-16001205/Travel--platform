import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { ApiExceptionFilter } from './../src/common/filters/api-exception.filter';

/**
 * Public discovery endpoints used by the world explorer and the flights page:
 * airports, on-demand flight search, the fare calendar and the seat-map preview.
 * They must work without an authenticated session.
 */
describe('Public flight discovery (e2e)', () => {
  let app: INestApplication<App>;
  // A route and date no other suite uses, inside the configured demo network.
  const route = { from: 'CAI', to: 'DXB', date: '2030-02-10' };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.init();
  });

  afterAll(async () => { await app.close(); });

  it('lists the seeded airport dataset with coordinates', async () => {
    const res = await request(app.getHttpServer()).get('/api/airports').expect(200);
    const codes = (res.body as Array<{ code: string }>).map((airport) => airport.code);
    expect(codes).toEqual(expect.arrayContaining(['CAI', 'SIN', 'SYD']));
    const cairo = (res.body as Array<{ code: string; latitude?: number; longitude?: number }>)
      .find((airport) => airport.code === 'CAI');
    expect(cairo?.latitude).toBeCloseTo(30.1219, 3);
    expect(cairo?.longitude).toBeCloseTo(31.4056, 3);
  });

  it('generates bookable flights for a served network route and date, then previews fares and seats', async () => {
    const search = await request(app.getHttpServer())
      .get('/api/flights/search')
      .query({ departureAirport: route.from, arrivalAirport: route.to, date: route.date, passengers: 1 })
      .expect(200);

    const items = (search.body as { items: Array<{ _id: string; cabins: Array<{ category: string }> }> }).items;
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].cabins.map((cabin) => cabin.category)).toEqual(
      expect.arrayContaining(['Economy', 'Business']),
    );

    const calendar = await request(app.getHttpServer())
      .get('/api/flights/calendar')
      .query({ departureAirport: route.from, arrivalAirport: route.to, startDate: route.date, days: 3 })
      .expect(200);

    const days = (calendar.body as { days: Array<{ date: string; flightCount: number; lowestPrice: number | null }> }).days;
    expect(days).toHaveLength(3);
    for (const day of days) {
      expect(day.flightCount).toBeGreaterThan(0);
      expect(day.lowestPrice).toBeGreaterThan(0);
    }
    // Fares move from day to day instead of repeating one flat price.
    expect(new Set(days.map((day) => day.lowestPrice)).size).toBeGreaterThan(1);

    const seatMap = await request(app.getHttpServer())
      .get(`/api/flights/${items[0]._id}/seat-map`)
      .expect(200);

    const cabins = (seatMap.body as {
      cabins: Array<{ seats: number; taken: string[]; available: string[] }>;
    }).cabins;
    expect(cabins.length).toBeGreaterThan(0);
    for (const cabin of cabins) {
      expect(cabin.taken.length + cabin.available.length).toBe(cabin.seats);
    }
  });
});
