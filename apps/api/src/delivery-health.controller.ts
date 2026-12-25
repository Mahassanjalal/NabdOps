import { Body, Controller, Delete, Get, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { parsePagination, setPaginationHeaders } from './common/pagination';
import { AuthGuard } from '@nestjs/passport';
import { DeliveryHealthService } from './delivery-health.service';
import { CreateDependencyDto, CreateEscalationDto, CreateMitigationDto, SnoozeAnomalyDto, UpdateAnomalySettingsDto, UpdateEscalationDto, UpdateMitigationDto } from './delivery-health.dto';
@Controller('organizations/:orgId/delivery-health')
@UseGuards(AuthGuard('jwt'))
export class DeliveryHealthController {
  constructor(private readonly service: DeliveryHealthService) {}
  @Get() overview(@Param('orgId') orgId: string, @Req() req: any) { return this.service.overview(orgId, req.user); }
  @Get('anomalies') anomalies(@Param('orgId') orgId: string, @Req() req: any) {
    return this.service.anomalies(orgId, req.user);
  }
  @Get('anomaly-settings') anomalySettings(@Param('orgId') orgId: string, @Req() req: any) {
    return this.service.anomalySettings(orgId, req.user);
  }
  @Patch('anomaly-settings') updateAnomalySettings(@Param('orgId') orgId: string, @Req() req: any, @Body() body: UpdateAnomalySettingsDto) {
    return this.service.updateAnomalySettings(orgId, req.user, body);
  }
  @Post('anomalies/snooze') snooze(@Param('orgId') orgId: string, @Req() req: any, @Body() body: SnoozeAnomalyDto) {
    return this.service.snoozeAnomaly(orgId, req.user, body);
  }
  @Delete('anomalies/snoozes/:id') unsnooze(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.unsnoozeAnomaly(orgId, req.user, id);
  }
  @Get('mitigations') async mitigations(@Param('orgId') orgId: string, @Req() req: any, @Res({ passthrough: true }) res: any) {
    const p = parsePagination(req.query);
    const { rows, total } = await this.service.mitigations(orgId, req.user, p);
    setPaginationHeaders(res, total, p);
    return rows;
  }
  @Post('mitigations') createMitigation(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateMitigationDto) {
    return this.service.createMitigation(orgId, req.user, body);
  }
  @Patch('mitigations/:id') updateMitigation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdateMitigationDto) {
    return this.service.updateMitigation(orgId, req.user, id, body);
  }
  @Delete('mitigations/:id') removeMitigation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.removeMitigation(orgId, req.user, id);
  }
  @Get('escalations') async escalations(@Param('orgId') orgId: string, @Req() req: any, @Res({ passthrough: true }) res: any) { const p = parsePagination(req.query); const { rows, total } = await this.service.escalations(orgId, req.user, p); setPaginationHeaders(res, total, p); return rows; }
  @Post('escalations') createEscalation(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateEscalationDto) { return this.service.createEscalation(orgId, req.user, body); }
  @Patch('escalations/:id') updateEscalation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdateEscalationDto) { return this.service.updateEscalation(orgId, req.user, id, body); }
  @Post('dependencies') addDependency(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateDependencyDto) { return this.service.addDependency(orgId, req.user, body); }
  @Delete('dependencies/:id') removeDependency(@Param('orgId') orgId: string, @Req() req: any, @Param('id') id: string) { return this.service.removeDependency(orgId, req.user, id); }
}
