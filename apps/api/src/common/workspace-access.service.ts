import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma.module';

export type WorkspacePermission = 'read' | 'manage' | 'admin' | 'owner';

/** Central authorization matrix. Every workspace-scoped service checks membership through this policy. */
export const WORKSPACE_ROLE_PERMISSIONS: Record<WorkspacePermission, readonly string[]> = {
  read: ['OWNER', 'ADMIN', 'MANAGER', 'ANALYST', 'MEMBER'],
  manage: ['OWNER', 'ADMIN', 'MANAGER'],
  admin: ['OWNER', 'ADMIN'],
  owner: ['OWNER']
};

@Injectable()
export class WorkspaceAccessService {
  constructor(private readonly db: PrismaService) {}

  can(role: string | undefined | null, permission: WorkspacePermission) {
    return !!role && WORKSPACE_ROLE_PERMISSIONS[permission].includes(role);
  }

  async require(orgId: string, userId: string, permission: WorkspacePermission = 'read', forbiddenMessage = 'Insufficient workspace permissions') {
    const member = await this.db.membership.findUnique({ where: { organizationId_userId: { organizationId: orgId, userId } } });
    if (!member) throw new NotFoundException('Workspace not found');
    if (!this.can(member.role, permission)) throw new ForbiddenException(forbiddenMessage);
    return member;
  }
}
