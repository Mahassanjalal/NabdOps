import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PrismaService } from './prisma.module';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto } from './organizations.dto';
type Actor = { id: string; email: string; displayName: string };
@Injectable()
export class OrganizationsService {
  constructor(private db: PrismaService) {}
  private slugify(value: string) { return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48) || 'workspace'; }
  private async access(organizationId: string, actorId: string, allowed: string[] = ['OWNER','ADMIN','MANAGER']) {
    const membership = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId, userId: actorId } } });
    if (!membership) throw new NotFoundException('Workspace not found');
    if (!allowed.includes(membership.role)) throw new ForbiddenException('You do not have permission to manage this workspace');
    return membership;
  }
  async list(actor: Actor) {
    const rows = await this.db.membership.findMany({ where: { userId: actor.id }, include: { organization: true }, orderBy: { joinedAt: 'asc' } });
    return rows.map(({ organization, role, id }) => ({ ...organization, membershipId: id, role }));
  }
  async create(actor: Actor, dto: CreateOrganizationDto) {
    const base = this.slugify(dto.name);
    const slug = `${base}-${randomBytes(3).toString('hex')}`;
    const organization = await this.db.organization.create({ data: {
      name: dto.name.trim(), slug, description: dto.description, website: dto.website,
      industry: dto.industry, size: dto.size, timezone: dto.timezone || 'Asia/Riyadh',
      memberships: { create: { userId: actor.id, role: 'OWNER' } },
      auditEvents: { create: { actorId: actor.id, action: 'organization.created', resource: 'organization' } }
    }});
    return { ...organization, role: 'OWNER' };
  }
  async update(actor: Actor, id: string, dto: CreateOrganizationDto) {
    await this.access(id, actor.id, ['OWNER','ADMIN']);
    const organization = await this.db.organization.update({ where: { id }, data: {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(dto.description !== undefined ? { description: dto.description } : {}),
      ...(dto.website !== undefined ? { website: dto.website } : {}),
      ...(dto.industry !== undefined ? { industry: dto.industry } : {}),
      ...(dto.size !== undefined ? { size: dto.size } : {}),
      ...(dto.timezone !== undefined ? { timezone: dto.timezone } : {})
    }});
    await this.audit(id, actor.id, 'organization.updated', 'organization', id);
    return organization;
  }
  async members(actor: Actor, id: string) {
    await this.access(id, actor.id, ['OWNER','ADMIN','MANAGER','ANALYST','MEMBER']);
    const rows = await this.db.membership.findMany({ where: { organizationId: id }, include: { user: { select: { id: true, email: true, displayName: true, isActive: true, createdAt: true } } }, orderBy: { joinedAt: 'asc' } });
    return rows.map(m => ({ id: m.id, role: m.role, title: m.title, joinedAt: m.joinedAt, user: m.user }));
  }
  async invite(actor: Actor, id: string, dto: InviteMemberDto) {
    await this.access(id, actor.id, ['OWNER','ADMIN','MANAGER']);
    const email = dto.email.trim().toLowerCase();
    const existing = await this.db.membership.findFirst({ where: { organizationId: id, user: { email } } });
    if (existing) throw new BadRequestException('This person is already a workspace member');
    const invitation = await this.db.invitation.create({ data: {
      organizationId: id, email, role: dto.role, token: randomBytes(32).toString('hex'),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), createdById: actor.id
    }});
    await this.audit(id, actor.id, 'member.invited', 'invitation', invitation.id, { email, role: dto.role });
    return { id: invitation.id, email, role: invitation.role, status: invitation.status, expiresAt: invitation.expiresAt, inviteToken: invitation.token };
  }
  async updateMember(actor: Actor, id: string, membershipId: string, dto: UpdateMemberDto) {
    const actorMembership = await this.access(id, actor.id, ['OWNER','ADMIN']);
    const target = await this.db.membership.findFirst({ where: { id: membershipId, organizationId: id } });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === 'OWNER') throw new BadRequestException('The workspace owner cannot be changed here');
    if (actorMembership.role === 'ADMIN' && target.role === 'ADMIN') throw new ForbiddenException('Only an owner can change an administrator');
    const updated = await this.db.membership.update({ where: { id: membershipId }, data: { role: dto.role } });
    await this.audit(id, actor.id, 'member.role_updated', 'membership', membershipId, { role: dto.role });
    return updated;
  }
  async removeMember(actor: Actor, id: string, membershipId: string) {
    const actorMembership = await this.access(id, actor.id, ['OWNER','ADMIN']);
    const target = await this.db.membership.findFirst({ where: { id: membershipId, organizationId: id } });
    if (!target) throw new NotFoundException('Member not found');
    if (target.role === 'OWNER' || target.userId === actor.id) throw new BadRequestException('The owner cannot be removed; use leave-workspace for self-removal');
    if (actorMembership.role === 'ADMIN' && target.role === 'ADMIN') throw new ForbiddenException('Only an owner can remove an administrator');
    await this.db.membership.delete({ where: { id: membershipId } });
    await this.audit(id, actor.id, 'member.removed', 'membership', membershipId);
    return { success: true };
  }
  async acceptInvite(actor: Actor, token: string) {
    const invite = await this.db.invitation.findUnique({ where: { token } });
    if (!invite || invite.status !== 'PENDING' || invite.expiresAt < new Date()) throw new NotFoundException('Invitation is invalid or expired');
    if (invite.email !== actor.email.toLowerCase()) throw new ForbiddenException('This invitation belongs to another email address');
    await this.db.$transaction([
      this.db.membership.upsert({ where: { organizationId_userId: { organizationId: invite.organizationId, userId: actor.id } }, create: { organizationId: invite.organizationId, userId: actor.id, role: invite.role }, update: { role: invite.role } }),
      this.db.invitation.update({ where: { id: invite.id }, data: { status: 'ACCEPTED', acceptedAt: new Date() } })
    ]);
    await this.audit(invite.organizationId, actor.id, 'invitation.accepted', 'invitation', invite.id);
    return { success: true, organizationId: invite.organizationId };
  }
  async audit(organizationId: string, actorId: string, action: string, resource: string, resourceId?: string, metadata?: object) {
    return this.db.auditEvent.create({ data: { organizationId, actorId, action, resource, resourceId, metadata } });
  }
}