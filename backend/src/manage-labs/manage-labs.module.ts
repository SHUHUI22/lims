import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { ManageLabsController } from './manage-labs.controller';
import { ManageLabsService } from './manage-labs.service';

@Module({
   imports: [PrismaModule],
   controllers: [ManageLabsController],
   providers: [ManageLabsService],
})
export class ManageLabsModule {}
