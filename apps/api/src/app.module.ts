import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma.module';
import { AuthModule } from './auth.module';
import { OrganizationsModule } from './organizations.module';
import { ProjectsModule } from './projects.module';
import { IntegrationsModule } from './integrations.module';
import { DeliveryHealthModule } from './delivery-health.module';
import { TeamCapacityModule } from './team-capacity.module';
import { ReportsModule } from './reports.module';
import { AssistantModule } from './assistant.module';
import { EmailModule } from './email.module';
import { HealthController } from './health.controller';
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), EmailModule, PrismaModule, AuthModule, OrganizationsModule, ProjectsModule, IntegrationsModule, DeliveryHealthModule, TeamCapacityModule, ReportsModule, AssistantModule], controllers: [HealthController] })
export class AppModule {}
