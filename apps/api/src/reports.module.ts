import { Module } from '@nestjs/common';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { DeliveryHealthModule } from './delivery-health.module';
import { TeamCapacityModule } from './team-capacity.module';
@Module({ imports: [DeliveryHealthModule, TeamCapacityModule], controllers: [ReportsController], providers: [ReportsService], exports: [ReportsService] })
export class ReportsModule {}
