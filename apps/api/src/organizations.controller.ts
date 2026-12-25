import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { parsePagination, setPaginationHeaders } from './common/pagination';
import { AuthGuard } from '@nestjs/passport';
import { OrganizationsService } from './organizations.service';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto, UpdateSsoDto } from './organizations.dto';
@Controller('organizations') @UseGuards(AuthGuard('jwt'))
export class OrganizationsController {
  constructor(private service:OrganizationsService) {}
  @Get() list(@Req() r:any){return this.service.list(r.user);}
  @Post() create(@Req() r:any,@Body() d:CreateOrganizationDto){return this.service.create(r.user,d);}
  @Patch(':id') update(@Req() r:any,@Param('id') id:string,@Body() d:CreateOrganizationDto){return this.service.update(r.user,id,d);}
  @Get(':id/members') async members(@Req() r:any,@Param('id') id:string,@Res({passthrough:true}) res:any){const p=parsePagination(r.query,50,200);const {rows,total}=await this.service.members(r.user,id,p);setPaginationHeaders(res,total,p);return rows;}
  @Get(':id/invitations') invitations(@Req() r:any,@Param('id') id:string){return this.service.invitations(r.user,id);}
  @Post(':id/invitations') invite(@Req() r:any,@Param('id') id:string,@Body() d:InviteMemberDto){return this.service.invite(r.user,id,d);}
  @Delete(':id/invitations/:invitationId') revokeInvitation(@Req() r:any,@Param('id') id:string,@Param('invitationId') invitationId:string){return this.service.revokeInvitation(r.user,id,invitationId);}
  @Post('invitations/:token/accept') accept(@Req() r:any,@Param('token') token:string){return this.service.acceptInvite(r.user,token);}
  @Patch(':id/members/:membershipId') updateMember(@Req() r:any,@Param('id') id:string,@Param('membershipId') mid:string,@Body() d:UpdateMemberDto){return this.service.updateMember(r.user,id,mid,d);}
  @Delete(':id/members/:membershipId') removeMember(@Req() r:any,@Param('id') id:string,@Param('membershipId') mid:string){return this.service.removeMember(r.user,id,mid);}
  @Get(':id/audit-events') async auditEvents(@Req() r:any,@Param('id') id:string,@Res({passthrough:true}) res:any,@Query('format') format?:string,@Query('from') from?:string,@Query('to') to?:string,@Query('action') action?:string){const result:any=await this.service.auditEvents(r.user,id,{format,from,to,action,page:r.query?.page,limit:r.query?.limit});if(result?.events){const p=parsePagination(r.query,50,200);setPaginationHeaders(res,result.count,p);}return result;}
  @Get(':id/sso') ssoConfig(@Req() r:any,@Param('id') id:string){return this.service.ssoConfig(r.user,id);}
  @Put(':id/sso') updateSso(@Req() r:any,@Param('id') id:string,@Body() d:UpdateSsoDto){return this.service.updateSso(r.user,id,d);}
  @Delete(':id/sso') disableSso(@Req() r:any,@Param('id') id:string){return this.service.disableSso(r.user,id);}
}