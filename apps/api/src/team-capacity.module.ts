import { Module } from '@nestjs/common';
import { TeamCapacityController } from './team-capacity.controller';
import { TeamCapacityService } from './team-capacity.service';
@Module({ controllers: [TeamCapacityController], providers: [TeamCapacityService], exports: [TeamCapacityService] })
export class TeamCapacityModule {}
