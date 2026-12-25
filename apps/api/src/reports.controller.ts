import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ReportsService } from './reports.service';
import { CreateReportScheduleDto, CreateReportSnapshotDto, CreateReportViewDto, CreateShareLinkDto, CreateStatusDraftDto, GenerateStatusDraftDto, UpdateReportScheduleDto, UpdateReportViewDto, UpdateStatusDraftDto } from './reports.dto';
@Controller('organizations/:orgId/reports')
@UseGuards(AuthGuard('jwt'))
export class ReportsController {
  constructor(private readonly service: ReportsService) {}
  @Get('executive') executive(@Param('orgId') orgId: string, @Req() req: any) { return this.service.executive(orgId, req.user); }
  @Get('export') export(@Param('orgId') orgId: string, @Req() req: any, @Query('type') type?: string) { return this.service.export(orgId, req.user, type); }
  @Get('snapshots') snapshots(@Param('orgId') orgId: string, @Req() req: any) { return this.service.snapshots(orgId, req.user); }
  @Post('snapshots') createSnapshot(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateReportSnapshotDto) { return this.service.createSnapshot(orgId, req.user, dto.reportType, !!dto.force); }
  @Get('snapshots/:id/file') snapshotFile(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.snapshotFile(orgId, req.user, id); }
  @Get('views') views(@Param('orgId') orgId: string, @Req() req: any) { return this.service.views(orgId, req.user); }
  @Post('views') createView(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateReportViewDto) { return this.service.createView(orgId, req.user, dto); }
  @Patch('views/:id') updateView(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() dto: UpdateReportViewDto) { return this.service.updateView(orgId, req.user, id, dto); }
  @Delete('views/:id') removeView(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.removeView(orgId, req.user, id); }
  @Get('schedules') schedules(@Param('orgId') orgId: string, @Req() req: any) { return this.service.schedules(orgId, req.user); }
  @Post('schedules') createSchedule(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateReportScheduleDto) { return this.service.createSchedule(orgId, req.user, dto); }
  @Patch('schedules/:id') updateSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() dto: UpdateReportScheduleDto) { return this.service.updateSchedule(orgId, req.user, id, dto); }
  @Post('schedules/:id/run') runSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.runScheduleNow(orgId, req.user, id); }
  @Delete('schedules/:id') removeSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.removeSchedule(orgId, req.user, id); }
  @Post('status-drafts/generate') generateStatusDraft(@Param('orgId') orgId: string, @Req() req: any, @Body() body: GenerateStatusDraftDto) { return this.service.generateStatusDraft(orgId, req.user, body); }
  @Get('status-drafts') statusDrafts(@Param('orgId') orgId: string, @Req() req: any) { return this.service.statusDrafts(orgId, req.user); }
  @Post('status-drafts') createStatusDraft(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateStatusDraftDto) { return this.service.createStatusDraft(orgId, req.user, body); }
  @Patch('status-drafts/:id') updateStatusDraft(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdateStatusDraftDto) { return this.service.updateStatusDraft(orgId, req.user, id, body); }
  @Delete('status-drafts/:id') removeStatusDraft(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.removeStatusDraft(orgId, req.user, id); }
  @Get('shares') shares(@Param('orgId') orgId: string, @Req() req: any) { return this.service.shares(orgId, req.user); }
  @Post('shares') createShare(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateShareLinkDto) { return this.service.createShare(orgId, req.user, body); }
  @Delete('shares/:id') revokeShare(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.revokeShare(orgId, req.user, id); }
}
@Controller('share')
export class PublicShareController {
  constructor(private readonly service: ReportsService) {}
  @Get(':token') view(@Param('token') token: string) { return this.service.publicShare(token); }
}
