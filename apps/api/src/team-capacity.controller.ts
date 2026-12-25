import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { TeamCapacityService } from './team-capacity.service';
import { AllocationDecisionDto, AskWhatIfDto, CapacityWhatIfDto, CreateAllocationRequestDto, CreateCapacityAllocationDto, CreateHolidayDto, CreatePtoDto, CreateSprintDto, ImportHolidaysDto, SetSprintCommitmentDto, UpdateCapacityAllocationDto, UpdatePtoDto, UpdateSprintDto, UpsertCapacityProfileDto } from './team-capacity.dto';
@Controller('organizations/:orgId/capacity')
@UseGuards(AuthGuard('jwt'))
export class TeamCapacityController {
  constructor(private readonly service: TeamCapacityService) {}
  @Get() overview(@Param('orgId') orgId: string, @Req() req: any, @Query('from') from?: string, @Query('weeks') weeks?: string) {
    return this.service.overview(orgId, req.user, from, weeks);
  }
  @Post('members/:membershipId/profile') upsertProfile(@Param('orgId') orgId: string, @Param('membershipId') membershipId: string, @Req() req: any, @Body() body: UpsertCapacityProfileDto) {
    return this.service.upsertProfile(orgId, req.user, membershipId, body);
  }
  @Post('allocations') createAllocation(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateCapacityAllocationDto) {
    return this.service.createAllocation(orgId, req.user, body);
  }
  @Patch('allocations/:id') updateAllocation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdateCapacityAllocationDto) {
    return this.service.updateAllocation(orgId, req.user, id, body);
  }
  @Delete('allocations/:id') removeAllocation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.removeAllocation(orgId, req.user, id);
  }
  @Get('pto') listPto(@Param('orgId') orgId: string, @Req() req: any, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.listPto(orgId, req.user, from, to);
  }
  @Post('pto') createPto(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreatePtoDto) {
    return this.service.createPto(orgId, req.user, body);
  }
  @Patch('pto/:id') updatePto(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdatePtoDto) {
    return this.service.updatePto(orgId, req.user, id, body);
  }
  @Delete('pto/:id') removePto(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.removePto(orgId, req.user, id);
  }
  @Post('what-if') whatIf(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CapacityWhatIfDto) {
    return this.service.whatIf(orgId, req.user, body);
  }
  @Post('what-if/ask') askWhatIf(@Param('orgId') orgId: string, @Req() req: any, @Body() body: AskWhatIfDto) {
    return this.service.askWhatIf(orgId, req.user, body);
  }
  @Get('holidays') listHolidays(@Param('orgId') orgId: string, @Req() req: any, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.listHolidays(orgId, req.user, from, to);
  }
  @Post('holidays') createHoliday(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateHolidayDto) {
    return this.service.createHoliday(orgId, req.user, body);
  }
  @Post('holidays/import') importHolidays(@Param('orgId') orgId: string, @Req() req: any, @Body() body: ImportHolidaysDto) {
    return this.service.importHolidays(orgId, req.user, body);
  }
  @Delete('holidays/:id') removeHoliday(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.removeHoliday(orgId, req.user, id);
  }
  @Get('balancing') balancing(@Param('orgId') orgId: string, @Req() req: any) {
    return this.service.balancing(orgId, req.user);
  }
  @Get('sprints') sprints(@Param('orgId') orgId: string, @Req() req: any, @Query('from') from?: string, @Query('to') to?: string) {
    return this.service.sprints(orgId, req.user, from, to);
  }
  @Post('sprints') createSprint(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateSprintDto) {
    return this.service.createSprint(orgId, req.user, body);
  }
  @Patch('sprints/:id') updateSprint(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: UpdateSprintDto) {
    return this.service.updateSprint(orgId, req.user, id, body);
  }
  @Delete('sprints/:id') removeSprint(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.removeSprint(orgId, req.user, id);
  }
  @Post('sprints/:id/commitments') setSprintCommitment(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: SetSprintCommitmentDto) {
    return this.service.setSprintCommitment(orgId, req.user, id, body);
  }
  @Get('allocation-requests') allocationRequests(@Param('orgId') orgId: string, @Req() req: any) {
    return this.service.allocationRequests(orgId, req.user);
  }
  @Post('allocation-requests') createAllocationRequest(@Param('orgId') orgId: string, @Req() req: any, @Body() body: CreateAllocationRequestDto) {
    return this.service.createAllocationRequest(orgId, req.user, body);
  }
  @Post('allocation-requests/:id/decision') decideAllocationRequest(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any, @Body() body: AllocationDecisionDto) {
    return this.service.decideAllocationRequest(orgId, req.user, id, body);
  }
  @Post('allocation-requests/:id/cancel') cancelAllocationRequest(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) {
    return this.service.cancelAllocationRequest(orgId, req.user, id);
  }
}
