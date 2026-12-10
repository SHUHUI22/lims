import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { createValidationPipe } from './common/validation/validation.pipe';

async function bootstrap() {
   const app = await NestFactory.create<NestExpressApplication>(AppModule);
   app.useGlobalFilters(new AllExceptionsFilter());
   app.useGlobalPipes(createValidationPipe());

   app.useStaticAssets(join(process.cwd(), 'uploads'), {
      prefix: '/uploads',
      setHeaders: (res, path) => {
         res.setHeader('Access-Control-Allow-Origin', '*');
         if (path.includes('qrs')) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
         }
      },
   });

   const frontendUrls = process.env.FRONTEND_URL
      ? process.env.FRONTEND_URL.split(',').map(url => url.trim())
      : 'http://localhost:5173';

   app.enableCors({
      origin: frontendUrls,
      credentials: true,
   });

   await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
