import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './auth.module';
import { OrganizationsModule } from './organizations.module';
import { ProjectsModule } from './projects.module';
import { HealthController } from './health.controller';
@Module({imports:[ConfigModule.forRoot({isGlobal:true}),PrismaModule,AuthModule,OrganizationsModule,ProjectsModule],controllers:[HealthController]})
export class AppModule {}