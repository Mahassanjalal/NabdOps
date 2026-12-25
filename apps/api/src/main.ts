import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/http-exception.filter';
import { LoggingInterceptor } from './common/logging.interceptor';
import { allowedCorsOrigins } from './common/config.validation';
import { requestContextMiddleware, csrfProtectionMiddleware } from './common/security.middleware';
import { IdempotencyInterceptor } from './common/idempotency.interceptor';
import { RateLimitInterceptor } from './common/rate-limit.interceptor';
import { RateLimitService } from './common/rate-limit.service';
import { CacheInvalidationInterceptor } from './common/cache-invalidation.interceptor';
import { CacheService } from './common/cache.service';
import { MetricsService } from './common/metrics.service';
import { PrismaService } from './prisma.module';

const helmet = require('helmet');
const compression = require('compression');

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
  const bodyLimit = process.env.BODY_LIMIT || '1mb';
  app.useBodyParser('json', { limit: bodyLimit });
  app.useBodyParser('urlencoded', { limit: bodyLimit, extended: true });

  const express = app.getHttpAdapter().getInstance();
  if (process.env.TRUST_PROXY) {
    const value = process.env.TRUST_PROXY;
    express.set('trust proxy', /^\d+$/.test(value) ? Number(value) : value === 'true' ? 1 : value);
  }

  app.use(compression({ threshold: 1024 }));
  app.use(helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'same-site' },
    referrerPolicy: { policy: 'no-referrer' }
  }));
  app.use(requestContextMiddleware);
  app.use(csrfProtectionMiddleware);

  app.setGlobalPrefix('api');
  const origins = allowedCorsOrigins();
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      if (!origin || origins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Auth-Mode', 'Idempotency-Key', 'X-Request-Id', 'traceparent'],
    exposedHeaders: ['X-Request-Id', 'X-RateLimit-Limit', 'X-RateLimit-Remaining', 'X-RateLimit-Reset', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset', 'Retry-After', 'X-Total-Count', 'X-Page', 'X-Limit', 'X-Total-Pages']
  });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(
    new LoggingInterceptor(app.get(MetricsService)),
    new RateLimitInterceptor(app.get(RateLimitService)),
    new CacheInvalidationInterceptor(app.get(CacheService)),
    new IdempotencyInterceptor(app.get(PrismaService))
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Signeva API')
    .setDescription('Delivery intelligence and reporting API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();
  const port = Number(process.env.API_PORT ?? 3001);
  await app.listen(port);
  const server = app.getHttpServer();
  server.requestTimeout = Number(process.env.REQUEST_TIMEOUT_MS || 30000);
  server.headersTimeout = Number(process.env.HEADERS_TIMEOUT_MS || 35000);
  server.keepAliveTimeout = Number(process.env.KEEP_ALIVE_TIMEOUT_MS || 5000);
  // eslint-disable-next-line no-console
  console.log(JSON.stringify({ level: 'info', service: 'signeva-api', message: 'API listening', port, timestamp: new Date().toISOString() }));
}

bootstrap().catch(error => {
  // eslint-disable-next-line no-console
  console.error(JSON.stringify({ level: 'error', service: 'signeva-api', message: 'API failed to start', error: String(error?.message || error), timestamp: new Date().toISOString() }));
  process.exit(1);
});
