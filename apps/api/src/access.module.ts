import { Global, Module } from '@nestjs/common';
import { WorkspaceAccessService } from './common/workspace-access.service';

@Global()
@Module({ providers: [WorkspaceAccessService], exports: [WorkspaceAccessService] })
export class AccessModule {}
