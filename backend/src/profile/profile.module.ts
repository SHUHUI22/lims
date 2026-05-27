import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';
import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

@Module({
   imports: [PrismaModule, PassportModule, AuthModule],
   controllers: [ProfileController],
   providers: [ProfileService],
})
export class ProfileModule {}
