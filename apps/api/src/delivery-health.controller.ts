import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { DeliveryHealthService } from './delivery-health.service';
@Controller('organizations/:orgId/delivery-health')
@UseGuards(AuthGuard('jwt'))
export class DeliveryHealthController {
  constructor(private readonly service: DeliveryHealthService) {}
  @Get() overview(@Param('orgId') orgId: string, @Req() req: any) { return this.service.overview(orgId, req.user); }
  @Get('anomalies') anomalies(@Param('orgId') orgId: string, @Req() req: any) { return this.service.anomalies(orgId, req.user); }
  @Get('escalations') escalations(@Param('orgId') orgId: string, @Req() req: any) { return this.service.escalations(orgId, req.user); }
  @Post('escalations') createEscalation(@Param('orgId') orgId: string, @Req() req: any, @Body() body: any) { return this.service.createEscalation(orgId, req.user, body); }
  @Patch('escalations/:id') updateEscalation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: any) { return this.service.updateEscalation(orgId, req.user, id, body); }
  @Post('dependencies') addDependency(@Param('orgId') orgId: string, @Req() req: any, @Body() body: any) { return this.service.addDependency(orgId, req.user, body); }
  @Delete('dependencies/:id') removeDependency(@Param('orgId') orgId: string, @Req() req: any, @Param('id') id: string) { return this.service.removeDependency(orgId, req.user, id); }
}
