import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ReportsService } from './reports.service';
import { CreateReportScheduleDto, CreateReportViewDto, UpdateReportScheduleDto, UpdateReportViewDto } from './reports.dto';
@Controller('organizations/:orgId/reports')
@UseGuards(AuthGuard('jwt'))
export class ReportsController {
  constructor(private readonly service: ReportsService) {}
  @Get('executive') executive(@Param('orgId') orgId: string, @Req() req: any) { return this.service.executive(orgId, req.user); }
  @Get('export') export(@Param('orgId') orgId: string, @Req() req: any, @Query('type') type?: string) { return this.service.export(orgId, req.user, type); }
  @Get('views') views(@Param('orgId') orgId: string, @Req() req: any) { return this.service.views(orgId, req.user); }
  @Post('views') createView(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateReportViewDto) { return this.service.createView(orgId, req.user, dto); }
  @Patch('views/:id') updateView(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() dto: UpdateReportViewDto) { return this.service.updateView(orgId, req.user, id, dto); }
  @Delete('views/:id') removeView(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.removeView(orgId, req.user, id); }
  @Get('schedules') schedules(@Param('orgId') orgId: string, @Req() req: any) { return this.service.schedules(orgId, req.user); }
  @Post('schedules') createSchedule(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateReportScheduleDto) { return this.service.createSchedule(orgId, req.user, dto); }
  @Patch('schedules/:id') updateSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() dto: UpdateReportScheduleDto) { return this.service.updateSchedule(orgId, req.user, id, dto); }
  @Post('schedules/:id/run') runSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.runScheduleNow(orgId, req.user, id); }
  @Delete('schedules/:id') removeSchedule(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.removeSchedule(orgId, req.user, id); }
}
