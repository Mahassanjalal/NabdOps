import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { Prisma } from '@prisma/client';
import { PrismaService } from './prisma.module';
import { EmailService } from './email.service';
import { WorkspaceAccessService, WorkspacePermission } from './common/workspace-access.service';
import { assertPublicHttpsUrl } from './common/outbound-url';
import { Pagination, parsePagination } from './common/pagination';
import { CreateOrganizationDto, InviteMemberDto, UpdateMemberDto, UpdateSsoDto } from './organizations.dto';
type Actor = { id: string; email: string; displayName: string };
@Injectable()
export class OrganizationsService {
  constructor(private db: PrismaService, private email: EmailService, private guard: WorkspaceAccessService) {}
  private slug(value: string) { return (value.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,48)||'workspace')+'-'+randomBytes(3).toString('hex'); }
  private permissionFor(roles: string[]): WorkspacePermission {
    if (roles.includes('MEMBER')) return 'read';
    if (roles.includes('MANAGER')) return 'manage';
    if (roles.includes('ADMIN')) return 'admin';
    return 'owner';
  }
  private async access(orgId: string, userId: string, roles: string[] = ['OWNER','ADMIN','MANAGER']) {
    return this.guard.require(orgId, userId, this.permissionFor(roles), 'Insufficient workspace permissions');
  }
  async list(actor: Actor) {
    const rows = await this.db.membership.findMany({where:{userId:actor.id},include:{organization:true},orderBy:{joinedAt:'asc'}});
    return rows.map(m=>({...m.organization,membershipId:m.id,role:m.role}));
  }
  private domains(values?: string[]) {
    return [...new Set((values || []).map(v => String(v || '').trim().toLowerCase().replace(/^@/, '')).filter(Boolean))].slice(0, 20);
  }
  private validateDomains(values?: string[]) {
    const domains = this.domains(values);
    for (const d of domains) if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)) throw new BadRequestException('Enter valid email domains, for example company.com');
    return domains;
  }
  private ssoKey() {
    const v = process.env.INTEGRATION_ENCRYPTION_KEY || '';
    if (!/^[a-fA-F0-9]{64}$/.test(v)) throw new InternalServerErrorException('Set INTEGRATION_ENCRYPTION_KEY to 32 random bytes encoded as 64 hexadecimal characters');
    return Buffer.from(v, 'hex');
  }
  private encryptSso(v: string) {
    const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', this.ssoKey(), iv), data = Buffer.concat([c.update(v, 'utf8'), c.final()]);
    return [iv.toString('hex'), c.getAuthTag().toString('hex'), data.toString('hex')].join('.');
  }
  private decryptSso(v: string) {
    const [iv, tag, data] = v.split('.');
    const d = createDecipheriv('aes-256-gcm', this.ssoKey(), Buffer.from(iv, 'hex'));
    d.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([d.update(Buffer.from(data, 'hex')), d.final()]).toString('utf8');
  }
  private safeSso(org: any) {
    const provider = org.ssoProvider || 'OIDC';
    return { enabled: org.ssoEnabled, provider, issuerUrl: org.ssoIssuerUrl || '', clientId: org.ssoClientId || '', clientSecretHint: org.ssoClientSecretHint || '', samlEntryPoint: org.samlEntryPoint || '', samlIssuer: org.samlIssuer || '', samlCertificate: org.samlCertificate || '', configured: provider === 'SAML' ? !!(org.samlEntryPoint && org.samlIssuer && org.samlCertificate) : !!(org.ssoIssuerUrl && org.ssoClientId && org.ssoClientSecretEncrypted), allowedEmailDomains: org.allowedEmailDomains || [] };
  }
  async create(actor: Actor, dto: CreateOrganizationDto) {
    const allowedEmailDomains = this.validateDomains(dto.allowedEmailDomains);
    return this.db.organization.create({data:{
      name:dto.name.trim(),slug:this.slug(dto.name),description:dto.description,website:dto.website,industry:dto.industry,size:dto.size,timezone:dto.timezone||'Asia/Riyadh',allowedEmailDomains,staleDataHours:dto.staleDataHours??24,
      memberships:{create:{userId:actor.id,role:'OWNER'}},
      auditEvents:{create:{actorId:actor.id,action:'organization.created',resource:'organization'}}
    }});
  }
  async update(actor: Actor, id: string, dto: CreateOrganizationDto) {
    await this.access(id,actor.id,['OWNER','ADMIN']);
    const allowedEmailDomains = dto.allowedEmailDomains === undefined ? undefined : this.validateDomains(dto.allowedEmailDomains);
    const result=await this.db.organization.update({where:{id},data:{name:dto.name.trim(),description:dto.description,website:dto.website,industry:dto.industry,size:dto.size,timezone:dto.timezone,allowedEmailDomains,staleDataHours:dto.staleDataHours}});
    await this.audit(id,actor.id,'organization.updated','organization',id);
    return result;
  }
  async members(actor: Actor,id: string, pagination: Pagination = parsePagination({})) {
    await this.access(id,actor.id,['OWNER','ADMIN','MANAGER','ANALYST','MEMBER']);
    const where = { organizationId: id };
    const [rows, total] = await this.db.$transaction([
      this.db.membership.findMany({where,include:{user:{select:{id:true,email:true,displayName:true,isActive:true,createdAt:true}}},orderBy:{joinedAt:'asc'},skip:pagination.skip,take:pagination.limit}),
      this.db.membership.count({ where })
    ]);
    return { rows: rows.map(m=>({id:m.id,role:m.role,title:m.title,joinedAt:m.joinedAt,user:m.user})), total };
  }
  async invite(actor: Actor,id: string,dto: InviteMemberDto) {
    const actorRole=await this.access(id,actor.id,['OWNER','ADMIN','MANAGER']);
    if(actorRole.role==='MANAGER' && ['ADMIN','MANAGER'].includes(dto.role)) throw new ForbiddenException('Managers may invite only analysts and members');
    const email=dto.email.trim().toLowerCase();
    const org=await this.db.organization.findUnique({where:{id},select:{allowedEmailDomains:true,name:true}});
    const allowed=org?.allowedEmailDomains||[];
    if(allowed.length&&!allowed.includes(email.split('@')[1]||''))throw new BadRequestException('This workspace only allows invitations to these domains: '+allowed.join(', '));
    if(await this.db.membership.findFirst({where:{organizationId:id,user:{email}}})) throw new BadRequestException('This person is already a workspace member');
    const inv=await this.db.invitation.create({data:{organizationId:id,email,role:dto.role,token:randomBytes(32).toString('hex'),expiresAt:new Date(Date.now()+7*86400000),createdById:actor.id}});
    await this.audit(id,actor.id,'member.invited','invitation',inv.id,{email,role:dto.role});
    const inviteLink=`${(process.env.APP_PUBLIC_URL||'http://localhost:4200').replace(/\/$/,'')}/invite/${inv.token}`;
    const emailDelivery=await this.email.sendInvitation({to:email,organizationName:org?.name||'workspace',role:inv.role,inviteLink});
    return {id:inv.id,email,role:inv.role,status:inv.status,expiresAt:inv.expiresAt,inviteToken:inv.token,inviteLink,emailDelivery};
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
  async invitations(actor: Actor, id: string) {
    await this.access(id, actor.id, ['OWNER','ADMIN','MANAGER']);
    return this.db.invitation.findMany({ where: { organizationId: id }, select: { id: true, email: true, role: true, status: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 100 });
  }
  async revokeInvitation(actor: Actor, id: string, invitationId: string) {
    await this.access(id, actor.id, ['OWNER','ADMIN','MANAGER']);
    const invite = await this.db.invitation.findFirst({ where: { id: invitationId, organizationId: id } });
    if (!invite) throw new NotFoundException('Invitation not found');
    if (invite.status !== 'PENDING') throw new BadRequestException('Only pending invitations can be revoked');
    const result = await this.db.invitation.update({ where: { id: invitationId }, data: { status: 'REVOKED' } });
    await this.audit(id, actor.id, 'invitation.revoked', 'invitation', invitationId, { email: invite.email });
    return { success: true, id: result.id };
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
    const org=await this.db.organization.findUnique({where:{id:invite.organizationId},select:{name:true}});
    return {success:true,organizationId:invite.organizationId,organizationName:org?.name||''};
  }
  async ssoConfig(actor: Actor, id: string) {
    await this.access(id, actor.id, ['OWNER', 'ADMIN']);
    const org = await this.db.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Workspace not found');
    return this.safeSso(org);
  }
  async updateSso(actor: Actor, id: string, dto: UpdateSsoDto) {
    await this.access(id, actor.id, ['OWNER', 'ADMIN']);
    const org = await this.db.organization.findUnique({ where: { id } });
    if (!org) throw new NotFoundException('Workspace not found');
    const provider = dto.provider || org.ssoProvider || 'OIDC';
    if (provider === 'SAML') {
      const entryPoint = dto.samlEntryPoint === undefined ? org.samlEntryPoint : dto.samlEntryPoint.trim();
      const samlIssuer = dto.samlIssuer === undefined ? org.samlIssuer : dto.samlIssuer.trim();
      const samlCertificate = dto.samlCertificate === undefined ? org.samlCertificate : this.normalizeCertificate(dto.samlCertificate);
      const enabled = dto.enabled ?? org.ssoEnabled;
      if (entryPoint) { try { assertPublicHttpsUrl(entryPoint, 'SAML sign-in URL'); } catch (e: any) { throw new BadRequestException(e?.message || 'Enter a valid SAML sign-in URL'); } }
      if (samlCertificate && !/^[A-Za-z0-9+/=\s-]+$/.test(samlCertificate.replace(/-----[A-Z ]+-----/g, ''))) throw new BadRequestException('Enter a valid X.509 certificate');
      if (enabled && (!entryPoint || !samlIssuer || !samlCertificate)) throw new BadRequestException('SAML sign-in URL, IdP issuer and X.509 certificate are required to enable SAML SSO');
      const result = await this.db.organization.update({ where: { id }, data: { ssoProvider: 'SAML', samlEntryPoint: entryPoint || null, samlIssuer: samlIssuer || null, samlCertificate: samlCertificate || null, ssoEnabled: enabled } });
      await this.audit(id, actor.id, 'organization.sso_updated', 'organization', id, { enabled, provider: 'SAML', entryPoint, issuer: samlIssuer });
      return this.safeSso(result);
    }
    const issuerUrl = dto.issuerUrl === undefined ? org.ssoIssuerUrl : this.validIssuer(dto.issuerUrl);
    const clientId = dto.clientId === undefined ? org.ssoClientId : dto.clientId.trim();
    const encrypted = dto.clientSecret ? this.encryptSso(dto.clientSecret.trim()) : org.ssoClientSecretEncrypted;
    const hint = dto.clientSecret ? '••••' + dto.clientSecret.trim().slice(-4) : org.ssoClientSecretHint;
    const enabled = dto.enabled ?? org.ssoEnabled;
    if (enabled && (!issuerUrl || !clientId || !encrypted)) throw new BadRequestException('Issuer URL, client ID and client secret are required to enable SSO');
    const result = await this.db.organization.update({ where: { id }, data: { ssoProvider: 'OIDC', ssoIssuerUrl: issuerUrl || null, ssoClientId: clientId || null, ssoClientSecretEncrypted: encrypted || null, ssoClientSecretHint: hint || null, ssoEnabled: enabled } });
    await this.audit(id, actor.id, 'organization.sso_updated', 'organization', id, { enabled, issuerUrl, clientId });
    return this.safeSso(result);
  }
  async disableSso(actor: Actor, id: string) {
    await this.access(id, actor.id, ['OWNER', 'ADMIN']);
    const result = await this.db.organization.update({ where: { id }, data: { ssoEnabled: false } });
    await this.audit(id, actor.id, 'organization.sso_disabled', 'organization', id);
    return this.safeSso(result);
  }
  private normalizeCertificate(value: string) {
    const raw = (value || '').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
    if (!raw) return '';
    const lines = raw.match(/.{1,64}/g) || [];
    return ['-----BEGIN CERTIFICATE-----', ...lines, '-----END CERTIFICATE-----'].join('\n');
  }
  private validIssuer(value: string) {
    try {
      return assertPublicHttpsUrl(value, 'SSO issuer URL').toString().replace(/\/$/, '');
    } catch (e: any) {
      throw new BadRequestException(e?.message || 'Enter a valid SSO issuer URL');
    }
  }
  async auditEvents(actor: Actor, id: string, query: { format?: string; from?: string; to?: string; action?: string; page?: string; limit?: string }) {
    await this.access(id, actor.id, ['OWNER', 'ADMIN']);
    const where: any = { organizationId: id };
    if (query.action?.trim()) where.action = { contains: query.action.trim(), mode: 'insensitive' };
    if (query.from && !Number.isNaN(Date.parse(query.from))) where.createdAt = { ...(where.createdAt || {}), gte: new Date(query.from) };
    if (query.to && !Number.isNaN(Date.parse(query.to))) where.createdAt = { ...(where.createdAt || {}), lte: new Date(query.to) };
    if ((query.format || '').toLowerCase() === 'csv') {
      const rows = await this.db.auditEvent.findMany({ where, include: { actor: { select: { email: true, displayName: true } } }, orderBy: { createdAt: 'desc' }, take: 5000 });
      const cell = (v: any) => { if (v === null || v === undefined) return ''; const t = v instanceof Date ? v.toISOString() : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
      const lines: any[][] = [['Created at', 'Actor email', 'Actor name', 'Action', 'Resource', 'Resource ID', 'Metadata']];
      for (const r of rows) lines.push([r.createdAt, r.actor?.email || '', r.actor?.displayName || '', r.action, r.resource, r.resourceId || '', r.metadata]);
      const stamp = new Date().toISOString().slice(0, 10);
      return { filename: `signeva-audit-${stamp}.csv`, mimeType: 'text/csv; charset=utf-8', content: lines.map(line => line.map(cell).join(',')).join('\r\n') };
    }
    const pagination = parsePagination(query, 50, 200);
    const [rows, total] = await this.db.$transaction([
      this.db.auditEvent.findMany({ where, include: { actor: { select: { email: true, displayName: true } } }, orderBy: { createdAt: 'desc' }, skip: pagination.skip, take: pagination.limit }),
      this.db.auditEvent.count({ where })
    ]);
    return { count: total, events: rows, page: pagination.page, limit: pagination.limit, totalPages: Math.max(0, Math.ceil(total / pagination.limit)) };
  }
  private audit(organizationId:string,actorId:string,action:string,resource:string,resourceId?:string,metadata?:Prisma.InputJsonValue) {
    return this.db.auditEvent.create({data:{organizationId,actorId,action,resource,resourceId,metadata}});
  }
}