import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from './prisma.module';
import { WorkspaceAccessService } from './common/workspace-access.service';
import { CreateMilestoneDto, CreateProjectDto, UpdateMilestoneDto, UpdateProjectDto } from './projects.dto';
import { Pagination, parsePagination } from './common/pagination';
@Injectable()
export class ProjectsService {
  constructor(private db:PrismaService, private guard:WorkspaceAccessService){}
  private async membership(orgId:string,userId:string,write=false){
    return this.guard.require(orgId,userId,write?'manage':'read','You cannot modify projects in this workspace');
  }
  async list(orgId:string,user:any,pagination:Pagination=parsePagination({})){
    await this.membership(orgId,user.id);
    const where={organizationId:orgId};
    const [rows,total]=await this.db.$transaction([
      this.db.project.findMany({where,include:{owner:{select:{id:true,displayName:true,email:true}},_count:{select:{milestones:true}}},orderBy:{updatedAt:'desc'},skip:pagination.skip,take:pagination.limit}),
      this.db.project.count({where})
    ]);
    return {rows,total};
  }
  async get(orgId:string,id:string,user:any){
    await this.membership(orgId,user.id);
    const p=await this.db.project.findFirst({where:{id,organizationId:orgId},include:{owner:{select:{id:true,displayName:true,email:true}},milestones:{orderBy:{dueDate:'asc'}}}});
    if(!p)throw new NotFoundException('Project not found');return p;
  }
  async create(orgId:string,user:any,dto:CreateProjectDto){
    await this.membership(orgId,user.id,true);
    const key=(dto.name.toUpperCase().replace(/[^A-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,8)||'PROJ')+'-'+randomBytes(2).toString('hex').toUpperCase();
    return this.db.project.create({data:{organizationId:orgId,ownerId:user.id,name:dto.name.trim(),key,description:dto.description,status:dto.status||'PLANNING',priority:dto.priority||'MEDIUM',startDate:dto.startDate?new Date(dto.startDate):undefined,targetDate:dto.targetDate?new Date(dto.targetDate):undefined},include:{owner:{select:{id:true,displayName:true,email:true}}}});
  }
  async update(orgId:string,id:string,user:any,dto:UpdateProjectDto){
    await this.membership(orgId,user.id,true);
    const exists=await this.db.project.findFirst({where:{id,organizationId:orgId}});
    if(!exists)throw new NotFoundException('Project not found');
    const start=dto.startDate?new Date(dto.startDate):exists.startDate;
    const target=dto.targetDate?new Date(dto.targetDate):exists.targetDate;
    if(start&&target&&target<start)throw new BadRequestException('Target date cannot be before the start date');
    return this.db.project.update({where:{id},data:{...dto,startDate:dto.startDate?new Date(dto.startDate):undefined,targetDate:dto.targetDate?new Date(dto.targetDate):undefined}});
  }
  async archive(orgId:string,id:string,user:any){
    await this.membership(orgId,user.id,true);
    const p=await this.db.project.findFirst({where:{id,organizationId:orgId}});
    if(!p)throw new NotFoundException('Project not found');
    return this.db.project.update({where:{id},data:{status:'ARCHIVED'}});
  }
  async addMilestone(orgId:string,id:string,user:any,dto:CreateMilestoneDto){
    await this.membership(orgId,user.id,true);
    const p=await this.db.project.findFirst({where:{id,organizationId:orgId}});
    if(!p)throw new NotFoundException('Project not found');
    return this.db.milestone.create({data:{projectId:id,name:dto.name,description:dto.description,dueDate:dto.dueDate?new Date(dto.dueDate):undefined}});
  }
  async updateMilestone(orgId:string,id:string,mid:string,user:any,dto:UpdateMilestoneDto){
    await this.membership(orgId,user.id,true);
    const m=await this.db.milestone.findFirst({where:{id:mid,projectId:id,project:{organizationId:orgId}}});
    if(!m)throw new NotFoundException('Milestone not found');
    const updated=await this.db.milestone.update({where:{id:mid},data:{...dto,dueDate:dto.dueDate?new Date(dto.dueDate):undefined}});
    const counts=await this.db.milestone.groupBy({by:['status'],where:{projectId:id},_count:{_all:true}});
    const total=counts.reduce((n,x)=>n+x._count._all,0);
    const completed=counts.find(x=>x.status==='COMPLETED')?._count._all||0;
    await this.db.project.update({where:{id},data:{progress:total?Math.round(completed/total*100):0}});
    return updated;
  }
}