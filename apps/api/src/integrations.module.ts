import { Module } from '@nestjs/common';
import { IntegrationsController, OAuthCallbackController } from './integrations.controller';
import { IntegrationsService } from './integrations.service';
@Module({controllers:[IntegrationsController,OAuthCallbackController],providers:[IntegrationsService]}) export class IntegrationsModule {}