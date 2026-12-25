import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma.module';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async status() {
    let database = 'up';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      database = 'down';
    }
    return {
      status: database === 'up' ? 'ok' : 'degraded',
      service: 'signeva-api',
      database,
      timestamp: new Date().toISOString(),
    };
  }
}