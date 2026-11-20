import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { ApiExceptionFilter } from './../src/common/filters/api-exception.filter';

/**
 * Full e2e sweep: every route advertised by Swagger is called once with an
 * authenticated (non-admin) test user. The goal is to prove that no route is
 * missing and that no route throws an unexpected 500. Business-level expected
 * statuses (400 validation, 401/403 auth, 404 unknown dummy id, 503 Stripe not
 * configured) are all accepted; a "Cannot <METHOD>" response is not.
 */
describe('All documented endpoints (e2e)', () => {
  let app: INestApplication<App>;
  let doc: OpenAPIObject;
  let token: string;
  const dummyId = '6afdb5a8cbc198d7b789eadd';
  const email = `e2e.${Date.now()}@travel.test`;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new ApiExceptionFilter());
    doc = SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('e2e').build());
    await app.init();

    const registered = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'E2E Tester', email, password: 'TestPass123!', termsAccepted: true });
    expect([201, 200, 409]).toContain(registered.status);

    const loggedIn = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email, password: 'TestPass123!' });
    expect(loggedIn.status).toBe(200);
    token = loggedIn.body.accessToken;
    expect(token).toBeTruthy();
  });

  it('exposes every documented route without 500s or missing-route responses', async () => {
    const failures: string[] = [];
    let checked = 0;

    for (const [routePath, pathItem] of Object.entries(doc.paths)) {
      for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
        const operation = pathItem[method];
        if (!operation) continue;
        checked++;

        const url = routePath.replace(/\{[^}]+\}/g, dummyId);
        let req = request(app.getHttpServer())[method](url).set('Authorization', `Bearer ${token}`);
        if (['post', 'put', 'patch', 'delete'].includes(method)) {
          req = req.send({});
        }

        const res = await req;
        const body = typeof res.body === 'string' ? res.body : JSON.stringify(res.body);
        // 503 from payment routes is expected when Stripe is not configured locally.
        if (res.status >= 500 && res.status !== 503) failures.push(`${method.toUpperCase()} ${routePath} -> ${res.status} ${body.slice(0, 120)}`);
        if (/Cannot (GET|POST|PUT|PATCH|DELETE)/i.test(body)) failures.push(`${method.toUpperCase()} ${routePath} -> MISSING ROUTE`);
      }
    }

    expect(checked).toBeGreaterThan(100);
    expect(failures).toEqual([]);
  });

  afterAll(async () => {
    await app.close();
  });
});
