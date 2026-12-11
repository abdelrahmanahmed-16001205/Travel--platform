import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder, OpenAPIObject, SchemaObject } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { join } from 'path';
import { config as loadDotenv } from 'dotenv';
loadDotenv();
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';

/* -------------------------------------------------------------------------- */
/* Swagger request-body backfill                                              */
/* -------------------------------------------------------------------------- */
/* Several endpoints read a body via @Body('field'), Partial<T>, or an inline
 * object type. The Nest Swagger plugin cannot infer a request body for those,
 * so "Try it out" offers no body editor. We inject explicit schemas into the
 * generated OpenAPI document, keyed by operationId, so every body-accepting
 * endpoint is testable from Swagger UI with real data.                        */

function str(example: string, enumValues?: string[]): SchemaObject {
  return enumValues ? { type: 'string', example, enum: enumValues } : { type: 'string', example };
}
function num(example: number): SchemaObject { return { type: 'number', example }; }
function int(example: number): SchemaObject { return { type: 'integer', example }; }
function bool(example = true): SchemaObject { return { type: 'boolean', example }; }
function arr(items: SchemaObject, example: unknown[]): SchemaObject { return { type: 'array', items, example }; }
function obj(properties: Record<string, SchemaObject>, required?: string[]): SchemaObject {
  const schema: SchemaObject = { type: 'object', properties };
  if (required?.length) schema.required = required;
  return schema;
}
const confirmBody = () => obj({ confirm: bool(true) }, ['confirm']);

const BODY_SCHEMAS: Record<string, SchemaObject> = {
  // Airlines
  AirlinesController_update: obj({
    name: str('Nile Horizon Airways Ltd'),
    code: str('NHA'),
    logoUrl: str('https://nilehorizon.example.com/logo-new.png'),
  }),

  // Flights
  FlightsController_cancel: confirmBody(),

  // Flight bookings
  FlightBookingsController_create: obj({
    flightId: str('6afdb5a8cbc198d7b789eadd'),
    cabin: str('Economy', ['Economy', 'Premium Economy', 'Business', 'First']),
    seats: int(1),
    policiesAccepted: bool(true),
    passengers: arr(obj({
      fullName: str('Sarah Chen'),
      dateOfBirth: str('1990-04-12'),
      passportNumber: str('X1234567'),
      extraBags: int(0),
      extraBagWeightKg: num(0),
    }, ['fullName', 'dateOfBirth', 'passportNumber']), []),
  }, ['flightId', 'cabin', 'seats', 'policiesAccepted']),
  FlightBookingsController_cancel: confirmBody(),

  // Hotels
  HotelsController_update: obj({
    name: str('Grand Nile Hotel'),
    address: str('12 Corniche Street'),
    city: str('CAI'),
    country: str('EG'),
    description: str('A comfortable hotel overlooking the Nile.'),
    photos: arr(str('https://example.com/hotel-lobby.jpg'), ['https://example.com/hotel-lobby.jpg']),
    amenities: arr(str('WiFi'), ['WiFi', 'Pool']),
    stars: int(5),
  }),
  HotelsController_updateRoom: obj({
    roomName: str('Deluxe River View'),
    type: str('Double'),
    beds: int(2),
    maxOccupancy: int(3),
    pricePerNight: num(145.5),
    active: bool(true),
  }),
  HotelsController_deleteRoom: confirmBody(),

  // Hotel bookings
  HotelBookingsController_cancel: confirmBody(),

  // Reviews
  ReviewsController_remove: confirmBody(),
  ReviewsController_removeReply: confirmBody(),

  // Itineraries
  ItinerariesController_edit: obj({
    title: str('Egypt Discovery Adventure'),
    countries: arr(str('EG'), ['EG']),
    startDate: str('2027-03-10'),
    visibility: str('Public', ['Private', 'Public']),
  }),
  ItinerariesController_remove: confirmBody(),
  ItinerariesController_addDay: obj({
    city: str('CAI'),
    notes: str('Arrive in Cairo and settle in.'),
  }, ['city']),
  ItinerariesController_removeDay: confirmBody(),
  ItinerariesController_moveDay: obj({ position: int(1) }, ['position']),
  ItinerariesController_updateDay: obj({
    city: str('CAI'),
    notes: str('Visit the Egyptian Museum in the afternoon.'),
  }),
  ItinerariesController_addActivity: obj({
    name: str('Giza Pyramid Tour'),
    description: str('Guided tour of the pyramids and the Sphinx.'),
    time: str('09:00'),
    cost: num(45),
    images: arr(str('https://example.com/giza.jpg'), ['https://example.com/giza.jpg']),
  }, ['name']),
  ItinerariesController_editActivity: obj({
    name: str('Giza Pyramid Tour (Full Day)'),
    description: str('Extended guided tour with lunch included.'),
    time: str('08:30'),
    cost: num(60),
    images: arr(str('https://example.com/giza.jpg'), ['https://example.com/giza.jpg']),
  }),
  ItinerariesController_removeActivity: confirmBody(),
  ItinerariesController_removeActivityImage: confirmBody(),
  ItinerariesController_addBudget: obj({
    category: str('Food', ['Food', 'Accommodation', 'In-city transport', 'Activities']),
    amount: num(35),
    currency: str('EGP'),
  }, ['category', 'amount', 'currency']),
  ItinerariesController_addTransport: obj({
    mode: str('Train'),
    fromCity: str('CAI'),
    toCity: str('LXR'),
    amount: num(25),
    currency: str('EGP'),
  }, ['mode', 'fromCity', 'toCity', 'amount', 'currency']),
  ItinerariesController_removeBudget: confirmBody(),
  ItinerariesController_removeTransport: confirmBody(),
  ItinerariesController_detachBooking: confirmBody(),

  // Posts
  PostsController_edit: obj({
    title: str('My Cairo Travel Guide'),
    body: str('Here are my favourite spots in Cairo after a wonderful week.'),
    tags: arr(str('egypt'), ['egypt', 'cairo']),
    images: arr(str('https://example.com/cairo.jpg'), ['https://example.com/cairo.jpg']),
    status: str('Published', ['Draft', 'Published']),
  }),
  PostsController_remove: confirmBody(),
  PostsController_comment: obj({ body: str('Great tips — thanks for sharing!') }, ['body']),
  PostsController_editComment: obj({ body: str('Updated comment with a few more details.') }, ['body']),
  PostsController_deleteComment: confirmBody(),
  PostsController_detachItinerary: confirmBody(),

  // Reports
  ReportsController_resolve: obj({
    action: str('hide', ['dismiss', 'hide', 'delete']),
  }, ['action']),

  // Favourites
  FavouritesController_remove: confirmBody(),
};

function applyBodySchemas(document: OpenAPIObject): void {
  for (const pathItem of Object.values(document.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete']) {
      const operation = (pathItem as Record<string, any>)[method];
      if (!operation) continue;

      // Fix query params (e.g. FlightSearchQuery page/limit) that the Swagger
      // plugin renders as a required "Object" ref because of @Type(() => Number)
      // combined with a default value. They are really optional numbers.
      // Operations whose query params are all optional in code but which the
      // Swagger plugin marks as required (blocking "Try it out" execution).
      const allQueryOptional = [
        'AdminAnalyticsController_overview',
        'AdminOperationsController_auditLogsList',
        'AdminOperationsController_bookings',
        'AdminReportsController_list',
        'AirportsController_list',
        'ExchangeRatesController_latest',
        'FlightBookingsController_list',
        'HotelsController_search',
        'HotelBookingsController_list',
        'ItinerariesController_getOne',
        'ItinerariesController_list',
        'ItinerariesController_searchPublic',
        'MailController_list',
        'PostsController_browse',
        'ReferenceDataController_airports',
      ].includes(operation.operationId as string);
      for (const param of operation.parameters ?? []) {
        const p = param as Record<string, any>;
        const s = p.schema as Record<string, any> | undefined;
        const ref = s?.allOf?.[0]?.['$ref'] ?? s?.['$ref'];
        if (p.in === 'query' && ref === '#/components/schemas/Object' && s?.default !== undefined) {
          p.required = false;
          p.schema = {
            type: 'number',
            ...(s.minimum !== undefined ? { minimum: s.minimum } : {}),
            ...(s.maximum !== undefined ? { maximum: s.maximum } : {}),
            default: s.default,
          };
        }
        if (allQueryOptional && p.in === 'query') p.required = false;
      }

      if (method === 'get') continue;

      // The file upload endpoint has no @Body() decorator, so the Swagger plugin
      // omits its request body entirely. Document the multipart file field so
      // "Try it out" renders a file picker.
      if (operation.operationId === 'UploadsController_upload') {
        operation.requestBody = {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { file: { type: 'string', format: 'binary' } },
                required: ['file'],
              },
            },
          },
        };
        continue;
      }

      const schema = BODY_SCHEMAS[operation.operationId as string];
      if (!schema || operation.requestBody) continue;
      operation.requestBody = {
        required: true,
        content: { 'application/json': { schema } },
      };
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Swagger auth                                                               */
/* -------------------------------------------------------------------------- */
/* Every protected operation is marked with the bearer scheme, so the Authorize
 * button applies the token to real "Try it out" calls. Public endpoints are
 * listed here and stay open. Cookies keep working on their own for browser
 * sessions produced by POST /api/auth/login.                                  */

const PUBLIC_OPERATIONS = new Set<string>([
  // Authentication
  'AuthController_register',
  'AuthController_login',
  'AuthController_refresh',
  'AuthController_confirmEmail',
  'AuthController_forgotPassword',
  'AuthController_resetPassword',

  // Public catalogues and searches
  'AirlinesController_get',
  'AirportsController_get',
  'AirportsController_list',
  'ExchangeRatesController_convert',
  'ExchangeRatesController_currencies',
  'ExchangeRatesController_latest',
  'FlightsController_calendar',
  'FlightsController_details',
  'FlightsController_search',
  'FlightsController_seatMap',
  'HotelsController_getDetails',
  'HotelsController_search',
  'ReferenceDataController_airports',
  'ReferenceDataController_attractions',
  'ReferenceDataController_cities',
  'ReferenceDataController_countries',
  'ReferenceDataController_currencies',

  // Public community and itinerary reads
  'ItinerariesController_budget',
  'ItinerariesController_exportPdf',
  'ItinerariesController_getOne',
  'ItinerariesController_itineraryFlights',
  'ItinerariesController_itineraryHotels',
  'ItinerariesController_list',
  'ItinerariesController_searchPublic',
  'PostsController_authorPosts',
  'PostsController_authors',
  'PostsController_browse',
  'PostsController_getOne',
  'PostsController_images',
  'PostsController_tags',
  'ReviewsController_listForHotel',
  'UploadsController_serveImage',

  // Provider callback (authenticated by the Stripe signature, not by a JWT)
  'PaymentsController_stripeWebhook',
]);

function applySecurity(document: OpenAPIObject) {
  document.components ??= {};
  document.components.securitySchemes = {
    ...document.components.securitySchemes,
    bearer: {
      type: 'http',
      scheme: 'bearer',
      bearerFormat: 'JWT',
      description: 'Token from POST /api/auth/login. Sign in first, then paste accessToken here.',
    },
  };

  for (const pathItem of Object.values(document.paths)) {
    for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
      const operation = pathItem[method];
      if (!operation?.operationId) continue;
      operation.security = PUBLIC_OPERATIONS.has(operation.operationId) ? [] : [{ bearer: [] }];
    }
  }
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useGlobalFilters(new ApiExceptionFilter());
  const corsOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  // `*` reflects any origin so several evaluation laptops can reach one backend.
  const allowAnyOrigin = corsOrigins.includes('*');
  app.enableCors({ origin: allowAnyOrigin ? true : corsOrigins, credentials: true });

  const config = new DocumentBuilder()
    .setTitle('Travel Platform API')
    .setVersion('1.0')
    .setDescription(
      [
        'Cookie sessions are the primary auth: call **POST /api/auth/login** once from this page and',
        'the browser keeps `access_token` (30 min) and `refresh_token` (7 days). Later "Try it out"',
        'calls send them automatically.',
        '',
        'Outside production the login response also returns `accessToken` and `refreshToken`.',
        'Use **Authorize** with that `accessToken` when cookies are unavailable (another browser,',
        'curl, or a Bearer-only client) - protected endpoints accept `Authorization: Bearer <token>`.',
        '',
        'Public endpoints (register/login, reference data, searches, public itineraries and posts)',
        'need no login. Admin endpoints need an admin account; provider endpoints need the moderator',
        'that owns the airline or hotel.',
      ].join('\n'),
    )
    .build();
  const document = SwaggerModule.createDocument(app, config);
  applyBodySchemas(document);
  applySecurity(document);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: {
      // Keep the Authorize token across page reloads and let evaluators edit
      // parameters immediately instead of hunting for "Try it out".
      persistAuthorization: true,
      tryItOutEnabled: true,
    },
  });

  await app.listen(Number(process.env.PORT) || 3001);
}
void bootstrap();
