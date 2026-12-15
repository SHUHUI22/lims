import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';
import { getFrontendUrls } from './common/config/app-urls';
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

   app.enableCors({
      origin: getFrontendUrls(),
      credentials: true,
   });

   await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
