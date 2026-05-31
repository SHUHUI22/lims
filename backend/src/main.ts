import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import { AppModule } from './app.module';

async function bootstrap() {
   const app = await NestFactory.create<NestExpressApplication>(AppModule);

   app.useStaticAssets(join(process.cwd(), 'uploads'), {
      prefix: '/uploads',
      setHeaders: (res) => {
         res.setHeader('Access-Control-Allow-Origin', 'http://localhost:5173');
      },
   });

   app.enableCors({
      origin: 'http://localhost:5173',
      credentials: true,
   });

   await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
