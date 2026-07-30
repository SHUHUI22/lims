import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { CreditConfigController } from './credit-config.controller';
import { CreditConfigService } from './credit-config.service';

@Module({
   imports: [PrismaModule],
   controllers: [CreditConfigController],
   providers: [CreditConfigService],
   exports: [CreditConfigService],
})
export class CreditConfigModule {}
