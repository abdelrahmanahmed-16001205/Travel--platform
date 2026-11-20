import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { ApiExceptionFilter } from './../src/common/filters/api-exception.filter';

describe('Travel Platform API (e2e)', () => {
  let app: INestApplication<App>;
  const future = (offset: number) => {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + offset);
    return date.toISOString().slice(0, 10);
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new ApiExceptionFilter());
    const config = new DocumentBuilder().setTitle('Travel Platform API').setVersion('1.0').addCookieAuth('access_token').build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, config));
    await app.init();
  });

  it('serves the Swagger UI and OpenAPI document', async () => {
    await request(app.getHttpServer()).get('/api/docs').expect(200);
    const spec = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(Object.keys(spec.body.paths).length).toBeGreaterThan(50);
  });

  it('exposes seeded reference data', async () => {
    const airports = await request(app.getHttpServer()).get('/api/reference-data/airports').expect(200);
    expect(Array.isArray(airports.body)).toBe(true);
    expect(airports.body.length).toBeGreaterThan(0);
    await request(app.getHttpServer()).get('/api/reference-data/countries').expect(200);
    await request(app.getHttpServer()).get('/api/reference-data/cities').expect(200);
  });

  it('allows public browsing of flights, hotels, posts and itineraries', async () => {
    await request(app.getHttpServer())
      .get('/api/flights/search')
      .query({ departureAirport: 'CAI', arrivalAirport: 'DXB', date: future(60), passengers: 1 })
      .expect(200);
    await request(app.getHttpServer())
      .get('/api/hotels/search')
      .query({ checkIn: future(60), checkOut: future(63), guests: 2, rooms: 1 })
      .expect(200);
    await request(app.getHttpServer()).get('/api/posts').expect(200);
    await request(app.getHttpServer()).get('/api/itineraries/public').expect(200);
  });

  it('rejects unauthenticated access to protected resources', async () => {
    await request(app.getHttpServer()).get('/api/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/itineraries/mine').expect(401);
    await request(app.getHttpServer()).get('/api/flight-bookings/mine').expect(401);
  });

  afterAll(async () => {
    await app.close();
  });
});
