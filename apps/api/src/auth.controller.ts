import { Body, Controller, Get, Param, Post, Query, Req, Res, UnauthorizedException, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { SsoService } from './sso.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { RefreshDto } from './refresh.dto';
import { SsoExchangeDto } from './organizations.dto';
import { clearAuthCookies, parseCookies, REFRESH_COOKIE, setAuthCookies } from './common/cookies';

@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private sso: SsoService) {}

  private cookieMode(req: any) {
    return String(req?.headers?.['x-auth-mode'] || '').toLowerCase() === 'cookie';
  }

  private respond(req: any, res: any, result: { accessToken: string; refreshToken: string; user: any }) {
    setAuthCookies(res, result);
    return this.cookieMode(req) ? { user: result.user } : result;
  }

  @Post('register')
  register(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() d: RegisterDto) {
    return this.auth.register(d).then(result => this.respond(req, res, result));
  }

  @Post('login')
  login(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() d: LoginDto) {
    return this.auth.login(d).then(result => this.respond(req, res, result));
  }

  @Post('refresh')
  refresh(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() d: RefreshDto) {
    const cookies = parseCookies(req.headers?.cookie);
    const token = d?.refreshToken || cookies[REFRESH_COOKIE];
    if (!token) throw new UnauthorizedException('Refresh token is required');
    return this.auth.refresh(token).then(result => this.respond(req, res, result));
  }

  @Get('sso/:slug/start') ssoStart(@Param('slug') slug: string) { return this.sso.start(slug); }

  @Get('sso/callback') async ssoCallback(@Query('code') code: string, @Query('state') state: string, @Query('error') error: string, @Res() res: any) {
    try {
      const result = await this.sso.callback(code, state, error);
      return res.redirect(result.redirectUrl);
    } catch (e: any) {
      const message = encodeURIComponent(String(e?.message || 'SSO sign in failed').slice(0, 180));
      return res.redirect(`${(process.env.APP_PUBLIC_URL || 'http://localhost:4200').replace(/\/$/, '')}/login?ssoError=${message}`);
    }
  }

  @Post('sso/exchange')
  ssoExchange(@Req() req: any, @Res({ passthrough: true }) res: any, @Body() d: SsoExchangeDto) {
    return this.sso.exchange(d.code).then(result => this.respond(req, res, result));
  }

  @Get('saml/:slug/metadata') async samlMetadata(@Param('slug') slug: string, @Res() res: any) { const xml = await this.sso.samlMetadata(slug); res.type('application/xml').send(xml); }

  @Post('saml/:slug/acs') async samlAcs(@Param('slug') slug: string, @Body() body: any, @Res() res: any) {
    try {
      const result = await this.sso.samlAcs(slug, body?.SAMLResponse);
      return res.redirect(result.redirectUrl);
    } catch (e: any) {
      const message = encodeURIComponent(String(e?.message || 'SAML sign in failed').slice(0, 180));
      return res.redirect(`${(process.env.APP_PUBLIC_URL || 'http://localhost:4200').replace(/\/$/, '')}/login?ssoError=${message}`);
    }
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('me')
  me(@Req() r: any) { return r.user; }

  @UseGuards(AuthGuard('jwt'))
  @Post('logout')
  async logout(@Req() r: any, @Res({ passthrough: true }) res: any) {
    const result = await this.auth.logout(r.user.id);
    clearAuthCookies(res);
    return result;
  }
}
