import { Global, Module } from '@nestjs/common';
import { RedisService } from './common/redis.service';
import { RateLimitService } from './common/rate-limit.service';
import { CacheService } from './common/cache.service';
import { JobLockService } from './common/job-lock.service';
import { MetricsService } from './common/metrics.service';
import { ExternalHttpService } from './common/external-http.service';

@Global()
@Module({ providers: [RedisService, RateLimitService, CacheService, JobLockService, MetricsService, ExternalHttpService], exports: [RedisService, RateLimitService, CacheService, JobLockService, MetricsService, ExternalHttpService] })
export class InfrastructureModule {}
