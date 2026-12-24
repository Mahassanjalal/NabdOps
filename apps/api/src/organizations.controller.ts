import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto } from './organizations.dto';
@Controller('organizations') @UseGuards(AuthGuard('jwt'))
export class OrganizationsController {
  constructor(private service:OrganizationsService) {}
  @Get() list(@Req() r:any){return this.service.list(r.user);}
  @Post() create(@Req() r:any,@Body() d:CreateOrganizationDto){return this.service.create(r.user,d);}
  @Patch(':id') update(@Req() r:any,@Param('id') id:string,@Body() d:CreateOrganizationDto){return this.service.update(r.user,id,d);}
  @Get(':id/members') members(@Req() r:any,@Param('id') id:string){return this.service.members(r.user,id);}
  @Post(':id/invitations') invite(@Req() r:any,@Param('id') id:string,@Body() d:InviteMemberDto){return this.service.invite(r.user,id,d);}
  @Post('invitations/:token/accept') accept(@Req() r:any,@Param('token') token:string){return this.service.acceptInvite(r.user,token);}
  @Patch(':id/members/:membershipId') updateMember(@Req() r:any,@Param('id') id:string,@Param('membershipId') mid:string,@Body() d:UpdateMemberDto){return this.service.updateMember(r.user,id,mid,d);}
  @Delete(':id/members/:membershipId') removeMember(@Req() r:any,@Param('id') id:string,@Param('membershipId') mid:string){return this.service.removeMember(r.user,id,mid);}
}