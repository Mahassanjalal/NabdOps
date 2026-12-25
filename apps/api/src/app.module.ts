import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { validateEnvironment } from './common/config.validation';
import { InfrastructureModule } from './infrastructure.module';
import { AccessModule } from './access.module';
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
import { MetricsController } from './metrics.controller';
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true, validate: validateEnvironment }), InfrastructureModule, AccessModule, EmailModule, PrismaModule, AuthModule, OrganizationsModule, ProjectsModule, IntegrationsModule, DeliveryHealthModule, TeamCapacityModule, ReportsModule, AssistantModule], controllers: [HealthController, MetricsController] })
export class AppModule {}
