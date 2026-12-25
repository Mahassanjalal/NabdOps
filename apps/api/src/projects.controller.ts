import { Body, Controller, Get, Param, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import { parsePagination, setPaginationHeaders } from './common/pagination';
import { AuthGuard } from '@nestjs/passport';
import { ProjectsService } from './projects.service';
import { CreateMilestoneDto, CreateProjectDto, UpdateMilestoneDto, UpdateProjectDto } from './projects.dto';
@Controller('organizations/:orgId/projects') @UseGuards(AuthGuard('jwt'))
export class ProjectsController {
  constructor(private service:ProjectsService){}
  @Get() async list(@Param('orgId') orgId:string,@Req() r:any,@Res({passthrough:true}) res:any){const p=parsePagination(r.query);const {rows,total}=await this.service.list(orgId,r.user,p);setPaginationHeaders(res,total,p);return rows;}
  @Post() create(@Param('orgId') orgId:string,@Req() r:any,@Body() d:CreateProjectDto){return this.service.create(orgId,r.user,d);}
  @Get(':id') get(@Param('orgId') orgId:string,@Param('id') id:string,@Req() r:any){return this.service.get(orgId,id,r.user);}
  @Patch(':id') update(@Param('orgId') orgId:string,@Param('id') id:string,@Req() r:any,@Body() d:UpdateProjectDto){return this.service.update(orgId,id,r.user,d);}
  @Post(':id/archive') archive(@Param('orgId') orgId:string,@Param('id') id:string,@Req() r:any){return this.service.archive(orgId,id,r.user);}
  @Post(':id/milestones') addMilestone(@Param('orgId') orgId:string,@Param('id') id:string,@Req() r:any,@Body() d:CreateMilestoneDto){return this.service.addMilestone(orgId,id,r.user,d);}
  @Patch(':id/milestones/:mid') updateMilestone(@Param('orgId') orgId:string,@Param('id') id:string,@Param('mid') mid:string,@Req() r:any,@Body() d:UpdateMilestoneDto){return this.service.updateMilestone(orgId,id,mid,r.user,d);}
}