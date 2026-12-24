import { Module } from '@nestjs/common';
import { AssistantController } from './assistant.controller';
import { AssistantService } from './assistant.service';
import { ReportsModule } from './reports.module';
import { DeliveryHealthModule } from './delivery-health.module';
@Module({ imports: [ReportsModule, DeliveryHealthModule], controllers: [AssistantController], providers: [AssistantService] })
export class AssistantModule {}
