import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.module';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto } from './organizations.dto';
type Actor = { id: string; email: string; displayName: string };
@Injectable()
export class OrganizationsService {
  constructor(private db: PrismaService) {}
  private slug(value: string) { return (value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'workspace')+'-'+randomBytes(3).toString('hex'); }
  private async access(orgId: string, userId: string, roles: string[] = ['OWNER','ADMIN','MANAGER']) {
    const m = await this.db.membership.findUnique({where:{organizationId_userId:{organizationId:orgId,userId}}});
    if (!m) throw new NotFoundException('Workspace not found');
    if (!roles.includes(m.role)) throw new ForbiddenException('Insufficient workspace permissions');
    return m;
  }
  async list(actor: Actor) {
    const rows = await this.db.membership.findMany({where:{userId:actor.id},include:{organization:true},orderBy:{joinedAt:'asc'}});
    return rows.map(m=>({...m.organization,membershipId:m.id,role:m.role}));
  }
  async create(actor: Actor, dto: CreateOrganizationDto) {
    return this.db.organization.create({data:{
      name:dto.name.trim(),slug:this.slug(dto.name),description:dto.description,website:dto.website,industry:dto.industry,size:dto.size,timezone:dto.timezone||'Asia/Riyadh',
      memberships:{create:{userId:actor.id,role:'OWNER'}},
      auditEvents:{create:{actorId:actor.id,action:'organization.created',resource:'organization'}}
    }});
  }
  async update(actor: Actor, id: string, dto: CreateOrganizationDto) {
    await this.access(id,actor.id,['OWNER','ADMIN']);
    const result=await this.db.organization.update({where:{id},data:{name:dto.name.trim(),description:dto.description,website:dto.website,industry:dto.industry,size:dto.size,timezone:dto.timezone}});
    await this.audit(id,actor.id,'organization.updated','organization',id);
    return result;
  }
  async members(actor: Actor,id: string) {
    await this.access(id,actor.id,['OWNER','ADMIN','MANAGER','ANALYST','MEMBER']);
    const rows=await this.db.membership.findMany({where:{organizationId:id},include:{user:{select:{id:true,email:true,displayName:true,isActive:true,createdAt:true}}},orderBy:{joinedAt:'asc'}});
    return rows.map(m=>({id:m.id,role:m.role,title:m.title,joinedAt:m.joinedAt,user:m.user}));
  }
  async invite(actor: Actor,id: string,dto: InviteMemberDto) {
    await this.access(id,actor.id,['OWNER','ADMIN','MANAGER']);
    const actorRole=await this.access(id,actor.id,['OWNER','ADMIN','MANAGER']);
    if(actorRole.role==='MANAGER' && ['ADMIN','MANAGER'].includes(dto.role)) throw new ForbiddenException('Managers may invite only analysts and members');
    const email=dto.email.trim().toLowerCase();
    if(await this.db.membership.findFirst({where:{organizationId:id,user:{email}}})) throw new BadRequestException('This person is already a workspace member');
    const inv=await this.db.invitation.create({data:{organizationId:id,email,role:dto.role,token:randomBytes(32).toString('hex'),expiresAt:new Date(Date.now()+7*86400000),createdById:actor.id}});
    await this.audit(id,actor.id,'member.invited','invitation',inv.id,{email,role:dto.role});
    return {id:inv.id,email,role:inv.role,status:inv.status,expiresAt:inv.expiresAt,inviteToken:inv.token};
  }
  async updateMember(actor: Actor,id: string,membershipId: string,dto: UpdateMemberDto) {
    const actorRole=await this.access(id,actor.id,['OWNER','ADMIN']);
    const target=await this.db.membership.findFirst({where:{id:membershipId,organizationId:id}});
    if(!target) throw new NotFoundException('Member not found');
    if(target.role==='OWNER') throw new BadRequestException('The workspace owner cannot be changed');
    if(actorRole.role==='ADMIN'&&(target.role==='ADMIN'||dto.role==='ADMIN')) throw new ForbiddenException('Only the owner can manage administrator access');
    const result=await this.db.membership.update({where:{id:membershipId},data:{role:dto.role}});
    await this.audit(id,actor.id,'member.role_updated','membership',membershipId,{role:dto.role});
    return result;
  }
  async removeMember(actor: Actor,id: string,membershipId: string) {
    const actorRole=await this.access(id,actor.id,['OWNER','ADMIN']);
    const target=await this.db.membership.findFirst({where:{id:membershipId,organizationId:id}});
    if(!target) throw new NotFoundException('Member not found');
    if(target.role==='OWNER'||target.userId===actor.id) throw new BadRequestException('Owner cannot be removed and self-removal is disabled');
    if(actorRole.role==='ADMIN'&&target.role==='ADMIN') throw new ForbiddenException('Only the owner can remove an administrator');
    await this.db.membership.delete({where:{id:membershipId}});
    await this.audit(id,actor.id,'member.removed','membership',membershipId);
    return {success:true};
  }
  async acceptInvite(actor: Actor,token: string) {
    const invite=await this.db.invitation.findUnique({where:{token}});
    if(!invite||invite.status!=='PENDING'||invite.expiresAt<new Date()) throw new NotFoundException('Invitation is invalid or expired');
    if(invite.email!==actor.email.toLowerCase()) throw new ForbiddenException('Invitation belongs to another email address');
    await this.db.$transaction([
      this.db.membership.upsert({where:{organizationId_userId:{organizationId:invite.organizationId,userId:actor.id}},create:{organizationId:invite.organizationId,userId:actor.id,role:invite.role},update:{role:invite.role}}),
      this.db.invitation.update({where:{id:invite.id},data:{status:'ACCEPTED',acceptedAt:new Date()}})
    ]);
    await this.audit(invite.organizationId,actor.id,'invitation.accepted','invitation',invite.id);
    return {success:true,organizationId:invite.organizationId};
  }
  private audit(organizationId:string,actorId:string,action:string,resource:string,resourceId?:string,metadata?:Prisma.InputJsonValue) {
    return this.db.auditEvent.create({data:{organizationId,actorId,action,resource,resourceId,metadata}});
  }
}