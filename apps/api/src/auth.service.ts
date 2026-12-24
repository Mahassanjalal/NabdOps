import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from './prisma.module';
@Injectable()
export class AuthService {
  constructor(private db: PrismaService, private jwt: JwtService, private cfg: ConfigService) {}
  async register(d: any) {
    const email = d.email.trim().toLowerCase();
    if (await this.db.user.findUnique({ where: { email } })) throw new ConflictException('Email already registered');
    const user = await this.db.user.create({ data: {
      email, passwordHash: await bcrypt.hash(d.password, 12), displayName: d.displayName.trim(), role: 'OWNER'
    }});
    const base = (d.displayName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'my').slice(0, 40);
    await this.db.organization.create({ data: {
      name: `${d.displayName.trim()}'s workspace`, slug: `${base}-${randomBytes(3).toString('hex')}`,
      memberships: { create: { userId: user.id, role: 'OWNER' } },
      auditEvents: { create: { actorId: user.id, action: 'organization.created', resource: 'organization' } }
    }});
    return this.issue(user);
  }
  async login(d: any) {
    const user = await this.db.user.findUnique({ where: { email: d.email.trim().toLowerCase() } });
    if (!user || !user.isActive || !await bcrypt.compare(d.password, user.passwordHash)) throw new UnauthorizedException('Invalid email or password');
    return this.issue(user);
  }
  async refresh(token: string) {
    let payload: any;
    try { payload = await this.jwt.verifyAsync(token, { secret: this.cfg.getOrThrow('JWT_REFRESH_SECRET') }); }
    catch { throw new UnauthorizedException('Invalid refresh token'); }
    const user = await this.db.user.findUnique({ where: { id: payload.sub } });
    if (!user?.isActive || !user.refreshTokenHash || !await bcrypt.compare(token, user.refreshTokenHash)) throw new UnauthorizedException('Refresh token revoked');
    return this.issue(user);
  }
  async logout(id: string) {
    await this.db.user.update({ where: { id }, data: { refreshTokenHash: null } });
    return { message: 'Signed out' };
  }
  private async issue(user: any) {
    const payload = { sub: user.id, email: user.email, role: user.role };
    const accessToken = await this.jwt.signAsync(payload, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '15m' });
    const refreshToken = await this.jwt.signAsync(payload, { secret: this.cfg.getOrThrow('JWT_REFRESH_SECRET'), expiresIn: '7d' });
    await this.db.user.update({ where: { id: user.id }, data: { refreshTokenHash: await bcrypt.hash(refreshToken, 12) } });
    return { accessToken, refreshToken, user: { id: user.id, email: user.email, displayName: user.displayName, role: user.role } };
  }
}