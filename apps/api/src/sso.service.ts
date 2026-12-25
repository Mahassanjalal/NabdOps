import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createDecipheriv, createPublicKey, randomBytes, verify as cryptoVerify } from 'crypto';
import { deflateSync } from 'zlib';
import { buildAuthnRequest, buildSpMetadata, verifySamlResponse } from './saml';
import { PrismaService } from './prisma.module';
import { AuthService } from './auth.service';
import { assertSafeExternalUrl } from './common/outbound-url';
import { ExternalHttpService } from './common/external-http.service';

@Injectable()
export class SsoService {
  private discoveryCache = new Map<string, { at: number; data: any }>();
  private jwksCache = new Map<string, { at: number; data: any }>();
  constructor(private db: PrismaService, private jwt: JwtService, private cfg: ConfigService, private auth: AuthService, private http: ExternalHttpService) {}

  private apiBase() { return (process.env.API_PUBLIC_URL || `http://localhost:${process.env.API_PORT ?? 3000}`).replace(/\/$/, ''); }
  private appBase() { return (process.env.APP_PUBLIC_URL || 'http://localhost:4200').replace(/\/$/, ''); }
  private redirectUri() { return `${this.apiBase()}/api/auth/sso/callback`; }

  private decrypt(v: string) {
    const key = process.env.INTEGRATION_ENCRYPTION_KEY || '';
    if (!/^[a-fA-F0-9]{64}$/.test(key)) throw new BadRequestException('Set INTEGRATION_ENCRYPTION_KEY to decrypt SSO credentials');
    const [iv, tag, data] = v.split('.');
    const d = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), Buffer.from(iv, 'hex'));
    d.setAuthTag(Buffer.from(tag, 'hex'));
    return Buffer.concat([d.update(Buffer.from(data, 'hex')), d.final()]).toString('utf8');
  }

  private async discovery(issuerUrl: string) {
    const cached = this.discoveryCache.get(issuerUrl);
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.data;
    try {
      const discoveryUrl = await assertSafeExternalUrl(`${issuerUrl.replace(/\/$/, '')}/.well-known/openid-configuration`, 'SSO issuer URL');
      const res = await this.http.fetch('sso-discovery', discoveryUrl, { redirect: 'error' }, 15000);
      if (!res.ok) throw new Error('Discovery endpoint returned HTTP ' + res.status);
      const data: any = await res.json();
      if (!data.authorization_endpoint || !data.token_endpoint || !data.jwks_uri || !data.issuer) throw new Error('Discovery document is incomplete');
      this.discoveryCache.set(issuerUrl, { at: Date.now(), data });
      return data;
    } catch (error: any) {
      throw new ServiceUnavailableException('Could not load SSO provider configuration: ' + String(error?.message || 'request failed').slice(0, 180));
    }
  }

  private async jwks(jwksUri: string) {
    const cached = this.jwksCache.get(jwksUri);
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) return cached.data;
    const safeUrl = await assertSafeExternalUrl(jwksUri, 'SSO signing key URL');
    const res = await this.http.fetch('sso-jwks', safeUrl, { redirect: 'error' }, 15000);
    if (!res.ok) throw new BadRequestException('Could not load SSO signing keys');
    const data: any = await res.json();
    this.jwksCache.set(jwksUri, { at: Date.now(), data });
    return data;
  }

  private async orgForSso(slug: string) {
    const org = await this.db.organization.findUnique({ where: { slug } });
    const samlOk = !!org && org.ssoProvider === 'SAML' && !!org.samlEntryPoint && !!org.samlIssuer && !!org.samlCertificate;
    const oidcOk = !!org && !!org.ssoIssuerUrl && !!org.ssoClientId && !!org.ssoClientSecretEncrypted;
    if (!org || !org.ssoEnabled || !(samlOk || oidcOk)) throw new NotFoundException('SSO is not enabled for this workspace');
    return org;
  }
  private spEntityId(org: any) { return `${this.apiBase()}/api/auth/saml/${org.slug}/metadata`; }
  private samlAcsUrl(org: any) { return `${this.apiBase()}/api/auth/saml/${org.slug}/acs`; }
  private samlStart(org: any) {
    const id = '_' + randomBytes(16).toString('hex');
    const xml = buildAuthnRequest({ id, destination: org.samlEntryPoint, acsUrl: this.samlAcsUrl(org), spEntityId: this.spEntityId(org) });
    const url = new URL(org.samlEntryPoint);
    url.searchParams.set('SAMLRequest', deflateSync(Buffer.from(xml, 'utf8')).toString('base64'));
    url.searchParams.set('RelayState', org.slug);
    return { url: url.toString() };
  }
  async samlMetadata(slug: string) {
    const org = await this.db.organization.findUnique({ where: { slug } });
    if (!org) throw new NotFoundException('Workspace not found');
    return buildSpMetadata({ entityId: this.spEntityId(org), acsUrl: this.samlAcsUrl(org), name: org.name });
  }
  async samlAcs(slug: string, samlResponse?: string) {
    if (!samlResponse) throw new BadRequestException('SAML response is missing');
    const org = await this.db.organization.findUnique({ where: { slug } });
    if (!org || !org.ssoEnabled || org.ssoProvider !== 'SAML' || !org.samlIssuer || !org.samlCertificate || !org.samlEntryPoint) throw new NotFoundException('SAML SSO is not enabled for this workspace');
    let identity;
    try {
      identity = verifySamlResponse(Buffer.from(samlResponse, 'base64').toString('utf8'), { certificate: org.samlCertificate, issuer: org.samlIssuer, audience: this.spEntityId(org) });
    } catch (e: any) {
      throw new UnauthorizedException(String(e?.message || 'SAML response is invalid'));
    }
    // Each assertion ID is accepted once, until its own expiry. A replay is rejected.
    const now = new Date();
    await this.db.samlUsedAssertion.deleteMany({ where: { organizationId: org.id, expiresAt: { lt: now } } });
    try {
      await this.db.samlUsedAssertion.create({ data: { organizationId: org.id, assertionId: identity.assertionId, expiresAt: identity.expiresAt } });
    } catch (e: any) {
      if (e?.code === 'P2002') throw new UnauthorizedException('SAML assertion has already been used');
      throw e;
    }
    const email = String(identity.email).trim().toLowerCase();
    const allowed = org.allowedEmailDomains || [];
    if (allowed.length && !allowed.includes(email.split('@')[1] || '')) throw new UnauthorizedException('This email domain is not allowed for this workspace');
    let user = await this.db.user.findUnique({ where: { email } });
    if (!user) user = await this.db.user.create({ data: { email, passwordHash: await this.auth.hashPassword(randomBytes(32).toString('hex')), displayName: String(identity.displayName || email.split('@')[0]).slice(0, 80), role: 'MEMBER' } });
    if (!user.isActive) throw new UnauthorizedException('User is inactive');
    await this.db.membership.upsert({ where: { organizationId_userId: { organizationId: org.id, userId: user.id } }, create: { organizationId: org.id, userId: user.id, role: 'MEMBER' }, update: {} });
    await this.db.auditEvent.create({ data: { organizationId: org.id, actorId: user.id, action: 'sso.login', resource: 'user', resourceId: user.id, metadata: { provider: 'SAML' } } });
    const loginCode = await this.jwt.signAsync({ typ: 'sso_login', sub: user.id }, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '2m' });
    return { code: loginCode, redirectUrl: `${this.appBase()}/sso/callback?code=${encodeURIComponent(loginCode)}` };
  }

  async start(slug: string) {
    const org = await this.orgForSso(slug);
    if (org.ssoProvider === 'SAML') return this.samlStart(org);
    const disc = await this.discovery(org.ssoIssuerUrl!);
    const nonce = randomBytes(16).toString('hex');
    const state = await this.jwt.signAsync({ typ: 'sso_state', orgId: org.id, slug: org.slug, nonce }, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '10m' });
    const url = new URL(disc.authorization_endpoint);
    url.searchParams.set('client_id', org.ssoClientId!);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', 'openid email profile');
    url.searchParams.set('redirect_uri', this.redirectUri());
    url.searchParams.set('state', state);
    url.searchParams.set('nonce', nonce);
    return { url: url.toString() };
  }

  private async verifyIdToken(idToken: string, jwksUri: string, expected: { issuer: string; clientId: string; nonce: string }) {
    const parts = idToken.split('.');
    if (parts.length !== 3) throw new UnauthorizedException('Invalid SSO identity token');
    const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    if (header.alg !== 'RS256' || !header.kid) throw new UnauthorizedException('Unsupported SSO identity token signature');
    const keys = await this.jwks(jwksUri);
    const jwk = (keys.keys || []).find((k: any) => k.kid === header.kid);
    if (!jwk) throw new UnauthorizedException('SSO signing key not found');
    const publicKey = createPublicKey({ key: jwk, format: 'jwk' } as any);
    const valid = cryptoVerify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), publicKey, Buffer.from(parts[2], 'base64url'));
    if (!valid) throw new UnauthorizedException('SSO identity token signature is invalid');
    if (payload.iss !== expected.issuer) throw new UnauthorizedException('SSO issuer mismatch');
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!aud.includes(expected.clientId)) throw new UnauthorizedException('SSO audience mismatch');
    if (!payload.exp || payload.exp * 1000 < Date.now()) throw new UnauthorizedException('SSO identity token expired');
    if (payload.nonce !== expected.nonce) throw new UnauthorizedException('SSO nonce mismatch');
    if (!payload.email) throw new UnauthorizedException('SSO provider did not return an email address');
    return payload;
  }

  async callback(code?: string, state?: string, error?: string) {
    if (error) throw new BadRequestException('SSO provider returned an error: ' + String(error).slice(0, 120));
    if (!code || !state) throw new BadRequestException('SSO callback is missing code or state');
    let decoded: any;
    try {
      decoded = await this.jwt.verifyAsync(state, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET') });
    } catch {
      throw new UnauthorizedException('SSO state is invalid or expired');
    }
    if (decoded.typ !== 'sso_state') throw new UnauthorizedException('SSO state is invalid');
    const org = await this.db.organization.findUnique({ where: { id: decoded.orgId } });
    if (!org || !org.ssoEnabled || !org.ssoIssuerUrl || !org.ssoClientId || !org.ssoClientSecretEncrypted) throw new NotFoundException('SSO is not enabled for this workspace');
    const disc = await this.discovery(org.ssoIssuerUrl!);
    const body = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: this.redirectUri(), client_id: org.ssoClientId!, client_secret: this.decrypt(org.ssoClientSecretEncrypted!) });
    let tokenData: any;
    try {
      const tokenEndpoint = await assertSafeExternalUrl(disc.token_endpoint, 'SSO token endpoint');
      const res = await this.http.fetch('sso-token', tokenEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: body.toString(), redirect: 'error' }, 20000);
      tokenData = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(tokenData.error_description || tokenData.error || ('HTTP ' + res.status));
    } catch (e: any) {
      throw new BadRequestException('SSO token exchange failed: ' + String(e?.message || 'provider rejected the request').slice(0, 180));
    }
    if (!tokenData.id_token) throw new UnauthorizedException('SSO provider did not return an identity token');
    const identity = await this.verifyIdToken(tokenData.id_token, disc.jwks_uri, { issuer: disc.issuer, clientId: org.ssoClientId!, nonce: decoded.nonce });
    const email = String(identity.email).trim().toLowerCase();
    const allowed = org.allowedEmailDomains || [];
    if (allowed.length && !allowed.includes(email.split('@')[1] || '')) throw new UnauthorizedException('This email domain is not allowed for this workspace');
    let user = await this.db.user.findUnique({ where: { email } });
    if (!user) {
      user = await this.db.user.create({ data: { email, passwordHash: await this.auth.hashPassword(randomBytes(32).toString('hex')), displayName: String(identity.name || email.split('@')[0]).slice(0, 80), role: 'MEMBER' } });
    }
    if (!user.isActive) throw new UnauthorizedException('User is inactive');
    await this.db.membership.upsert({ where: { organizationId_userId: { organizationId: org.id, userId: user.id } }, create: { organizationId: org.id, userId: user.id, role: 'MEMBER' }, update: {} });
    await this.db.auditEvent.create({ data: { organizationId: org.id, actorId: user.id, action: 'sso.login', resource: 'user', resourceId: user.id, metadata: { provider: 'OIDC' } } });
    const loginCode = await this.jwt.signAsync({ typ: 'sso_login', sub: user.id }, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), expiresIn: '2m' });
    return { code: loginCode, redirectUrl: `${this.appBase()}/sso/callback?code=${encodeURIComponent(loginCode)}` };
  }

  async exchange(code: string) {
    let decoded: any;
    try {
      decoded = await this.jwt.verifyAsync(code, { secret: this.cfg.getOrThrow('JWT_ACCESS_SECRET'), algorithms: ['HS256'] });
    } catch {
      throw new UnauthorizedException('SSO login code is invalid or expired');
    }
    if (decoded.typ !== 'sso_login') throw new UnauthorizedException('SSO login code is invalid');
    const user = await this.db.user.findUnique({ where: { id: decoded.sub } });
    if (!user?.isActive) throw new UnauthorizedException('SSO login code is invalid');
    return this.auth.issue(user);
  }
}
