import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes, timingSafeEqual } from 'crypto';
import { PrismaService } from './prisma.module';

function argonOptions() {
  const num = (value: string | undefined, fallback: number, min: number, max: number) => {
    const n = Number(value);
    return Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  };
  return {
    type: argon2.argon2id as any,
    memoryCost: num(process.env.ARGON2_MEMORY_KB, 19456, 8192, 262144),
    timeCost: num(process.env.ARGON2_TIME_COST, 2, 1, 10),
    parallelism: num(process.env.ARGON2_PARALLELISM, 1, 1, 8)
  };
}

export type PasswordCheck = { valid: boolean; needsRehash: boolean };

@Injectable()
export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(private db: PrismaService, private jwt: JwtService, private cfg: ConfigService) {}

  async hashPassword(password: string) {
    return argon2.hash(password, argonOptions());
  }

  async verifyPassword(password: string, stored: string): Promise<PasswordCheck> {
    if (!stored) return { valid: false, needsRehash: false };
    try {
      if (stored.startsWith('$argon2')) {
        const valid = await argon2.verify(stored, password);
        return { valid, needsRehash: false };
      }
      if (stored.startsWith('$2')) {
        // Legacy bcrypt hashes are accepted once and upgraded to Argon2id after a successful login.
        const valid = await bcrypt.compare(password, stored);
        return { valid, needsRehash: valid };
      }
    } catch { /* malformed hash */ }
    return { valid: false, needsRehash: false };
  }

  private dummyPasswordHash() {
    if (!this.dummyHash) this.dummyHash = argon2.hash(randomBytes(32).toString('hex'), argonOptions());
    return this.dummyHash;
  }

  hashRefreshToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async refreshHashMatches(token: string, stored: string) {
    if (!stored) return false;
    if (stored.startsWith('$2')) {
      try { return await bcrypt.compare(token, stored); } catch { return false; }
    }
    const expected = Buffer.from(this.hashRefreshToken(token), 'hex');
    let actual: Buffer;
    try { actual = Buffer.from(stored, 'hex'); } catch { return false; }
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  async register(d: any) {
    const email = d.email.trim().toLowerCase();
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('Email already registered');
    const passwordHash = await this.hashPassword(d.password);
    const displayName = d.displayName.trim();
    const slug = (displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my') + '-' + randomBytes(3).toString('hex');
    let user: any;
    try {
      user = await this.db.$transaction(async tx => {
        const created = await tx.user.create({ data: { email, passwordHash, displayName, role: 'OWNER' } });
        await tx.organization.create({
          data: {
            name: displayName + "'s workspace",
            slug,
            memberships: { create: { userId: created.id, role: 'OWNER' } },
            auditEvents: { create: { actorId: created.id, action: 'organization.created', resource: 'organization' } }
          }
        });
        return created;
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('Email already registered');
      throw error;
    }
    return this.issue(user);
  }

  async login(d: any) {
    const u = await this.db.user.findUnique({ where: { email: d.email.trim().toLowerCase() } });
    if (!u || !u.isActive) {
      await this.verifyPassword(d.password, await this.dummyPasswordHash());
      throw new UnauthorizedException('Invalid email or password');
    }
    const check = await this.verifyPassword(d.password, u.passwordHash);
    if (!check.valid) throw new UnauthorizedException('Invalid email or password');
    if (check.needsRehash) {
      await this.db.user.update({ where: { id: u.id }, data: { passwordHash: await this.hashPassword(d.password) } });
    }
    return this.issue(u);
  }

  async refresh(token: string) {
    let p: any;
    try {
      p = await this.jwt.verifyAsync(token, { secret: this.cfg.getOrThrow('JWT_REFRESH_SECRET'), algorithms: ['HS256'] });
    } catch { throw new UnauthorizedException('Invalid refresh token'); }
    if (p?.typ && p.typ !== 'refresh') throw new UnauthorizedException('Invalid refresh token');
    const u = await this.db.user.findUnique({ where: { id: p.sub } });
    if (!u?.isActive || !u.refreshTokenHash || !(await this.refreshHashMatches(token, u.refreshTokenHash))) throw new UnauthorizedException('Refresh token revoked');
    return this.issue(u);
  }

  async logout(id: string) {
    await this.db.user.update({ where: { id }, data: { refreshTokenHash: null } });
    return { message: 'Signed out' };
  }

  async issue(u: any) {
    const jti = randomBytes(8).toString('hex');
    const accessToken = await this.jwt.signAsync(
      { sub: u.id, email: u.email, role: u.role, typ: 'access', jti },
      { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: (process.env.JWT_ACCESS_TTL || '15m') as any, algorithm: 'HS256' }
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: u.id, email: u.email, role: u.role, typ: 'refresh', jti },
      { secret: this.cfg.getOrThrow('JWT_REFRESH_SECRET'), expiresIn: (process.env.JWT_REFRESH_TTL || '7d') as any, algorithm: 'HS256' }
    );
    await this.db.user.update({ where: { id: u.id }, data: { refreshTokenHash: this.hashRefreshToken(refreshToken) } });
    return { accessToken, refreshToken, user: { id: u.id, email: u.email, displayName: u.displayName, role: u.role } };
  }
}
