import { Module } from '@nestjs/common';
import { ReportsController, PublicShareController } from './reports.controller';
import { ReportsService } from './reports.service';
import { DeliveryHealthModule } from './delivery-health.module';
import { TeamCapacityModule } from './team-capacity.module';
@Module({ imports: [DeliveryHealthModule, TeamCapacityModule], controllers: [ReportsController, PublicShareController], providers: [ReportsService], exports: [ReportsService] })
export class ReportsModule {}
