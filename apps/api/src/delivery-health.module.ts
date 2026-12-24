import { Module } from '@nestjs/common';
import { DeliveryHealthController } from './delivery-health.controller';
import { DeliveryHealthService } from './delivery-health.service';
@Module({ controllers: [DeliveryHealthController], providers: [DeliveryHealthService], exports: [DeliveryHealthService] })
export class DeliveryHealthModule {}
