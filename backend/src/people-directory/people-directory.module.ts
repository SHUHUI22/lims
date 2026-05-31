import { Module } from '@nestjs/common';
import { PeopleDirectoryController } from './people-directory.controller';
import { DirectoryAliasController } from './directory-alias.controller';
import { PeopleDirectoryService } from './people-directory.service';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
   imports: [PrismaModule],
   controllers: [PeopleDirectoryController, DirectoryAliasController],
   providers: [PeopleDirectoryService],
   exports: [PeopleDirectoryService],
})
export class PeopleDirectoryModule {}
