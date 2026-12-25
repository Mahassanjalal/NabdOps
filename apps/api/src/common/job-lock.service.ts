import { ConflictException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { hostname } from 'os';
import { PrismaService } from '../prisma.module';

/**
 * Database-backed lease for scheduled jobs and syncs.
 * Prevents duplicate work across horizontally scaled API instances.
 */
@Injectable()
export class JobLockService {
  private readonly instanceId = `${process.env.INSTANCE_ID || hostname()}:${process.pid}:${randomBytes(3).toString('hex')}`;

  constructor(private readonly db: PrismaService) {}

  async withLock<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const now = new Date();
    await this.db.jobLock.deleteMany({ where: { key, lockedUntil: { lt: now } } }).catch(() => undefined);
    try {
      await this.db.jobLock.create({ data: { key, owner: this.instanceId, lockedUntil: new Date(now.getTime() + ttlMs) } });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('This job is already running');
      throw error;
    }
    try {
      return await fn();
    } finally {
      await this.db.jobLock.deleteMany({ where: { key, owner: this.instanceId } }).catch(() => undefined);
    }
  }

  async cleanupExpired() {
    return this.db.jobLock.deleteMany({ where: { lockedUntil: { lt: new Date() } } });
  }
}
