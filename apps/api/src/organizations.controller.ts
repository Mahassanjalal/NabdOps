import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto } from './organizations.dto';
@Controller('organizations')
@UseGuards(AuthGuard('jwt'))
export class OrganizationsController {
  constructor(private organizations: OrganizationsService) {}
  @Get() list(@Req() req: any) { return this.organizations.list(req.user); }
  @Post() create(@Req() req: any, @Body() dto: CreateOrganizationDto) { return this.organizations.create(req.user, dto); }
  @Patch(':id') update(@Req() req: any, @Param('id') id: string, @Body() dto: CreateOrganizationDto) { return this.organizations.update(req.user, id, dto); }
  @Get(':id/members') members(@Req() req: any, @Param('id') id: string) { return this.organizations.members(req.user, id); }
  @Post(':id/invitations') invite(@Req() req: any, @Param('id') id: string, @Body() dto: InviteMemberDto) { return this.organizations.invite(req.user, id, dto); }
  @Post('invitations/:token/accept') accept(@Req() req: any, @Param('token') token: string) { return this.organizations.acceptInvite(req.user, token); }
  @Patch(':id/members/:membershipId') updateMember(@Req() req: any, @Param('id') id: string, @Param('membershipId') membershipId: string, @Body() dto: UpdateMemberDto) { return this.organizations.updateMember(req.user, id, membershipId, dto); }
  @Delete(':id/members/:membershipId') removeMember(@Req() req: any, @Param('id') id: string, @Param('membershipId') membershipId: string) { return this.organizations.removeMember(req.user, id, membershipId); }
}