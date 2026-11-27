import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { setupSwagger } from './config/swagger.setup';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const port = configService.get<number>('app.port') || 3000;
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const isProd = nodeEnv === 'production';

  // Tin cậy reverse proxy (Render, Cloudflare, Nginx) để lấy đúng IP thật cho Throttler & Audit Log
  app.set('trust proxy', 1);
  app.enableShutdownHooks();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(cookieParser());

  // Whitelist CORS hỗ trợ custom domain qua biến CORS_ORIGINS (phân tách bằng dấu phẩy) + CLIENT_URL
  const clientUrl = configService.get<string>('CLIENT_URL', 'http://localhost:5173');
  const extraOriginsRaw = configService.get<string>('CORS_ORIGINS', '');
  const allowedOrigins = new Set(
    [clientUrl, ...extraOriginsRaw.split(',')]
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  );

  app.enableCors({
    origin: (origin, callback) => {
      // Cho phép requests không có origin (server-to-server, health check, Postman, mobile app)
      if (!origin) return callback(null, true);

      const normalized = origin.replace(/\/+$/, '');
      const isAllowedExact = allowedOrigins.has(normalized);
      const isLocalDev =
        !isProd &&
        (normalized.startsWith('http://localhost:') ||
          normalized.startsWith('http://127.0.0.1:'));
      const isVercelPreview = normalized.endsWith('.vercel.app');

      if (isAllowedExact || isLocalDev || isVercelPreview) {
        return callback(null, true);
      }

      logger.warn(`CORS blocked origin: ${origin}`);
      return callback(new Error(`Origin ${origin} không nằm trong danh sách CORS được phép`), false);
    },
    methods: 'GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS',
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'x-cache-bypass',
      'x-no-cache',
      'X-Requested-With',
      'Accept',
      'Origin',
    ],
    credentials: true,
  });

  app.use(compression());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Cho phép tắt Swagger trên production qua ENABLE_SWAGGER=false
  const enableSwagger = configService.get<string>('ENABLE_SWAGGER', 'true') !== 'false';
  if (enableSwagger) {
    setupSwagger(app);
  }

  await app.listen(port);
  logger.log(`Application is running on: http://localhost:${port} (NODE_ENV=${nodeEnv})`);
  if (enableSwagger) {
    logger.log(`Swagger Documentation is available at: http://localhost:${port}/docs`);
  }
}
bootstrap();
