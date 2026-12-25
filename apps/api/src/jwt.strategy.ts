import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-jwt';
import { PrismaService } from './prisma.module';
import { ACCESS_COOKIE, parseCookies } from './common/cookies';

function tokenFromRequest(req: any): string | null {
  const header = req?.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) return header.slice(7).trim() || null;
  const cookies = parseCookies(req?.headers?.cookie);
  return cookies[ACCESS_COOKIE] || null;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(cfg: ConfigService, private db: PrismaService) {
    super({
      jwtFromRequest: tokenFromRequest,
      ignoreExpiration: false,
      secretOrKey: cfg.getOrThrow('JWT_ACCESS_SECRET'),
      algorithms: ['HS256']
    });
  }

  async validate(payload: { sub: string; typ?: string }) {
    if (payload?.typ && payload.typ !== 'access') throw new UnauthorizedException();
    const u = await this.db.user.findUnique({ where: { id: payload.sub } });
    if (!u?.isActive) throw new UnauthorizedException();
    return { id: u.id, email: u.email, displayName: u.displayName, role: u.role };
  }
}
