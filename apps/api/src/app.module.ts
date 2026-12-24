import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './auth.module';
import { OrganizationsModule } from './organizations.module';
import { ProjectsModule } from './projects.module';
import { IntegrationsModule } from './integrations.module';
import { DeliveryHealthModule } from './delivery-health.module';
import { HealthController } from './health.controller';
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), PrismaModule, AuthModule, OrganizationsModule, ProjectsModule, IntegrationsModule, DeliveryHealthModule], controllers: [HealthController] })
export class AppModule {}
