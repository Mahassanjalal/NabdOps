import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { SsoService } from './sso.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { RefreshDto } from './refresh.dto';
import { SsoExchangeDto } from './organizations.dto';
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService, private sso: SsoService) {}
  @Post('register') register(@Body() d: RegisterDto) { return this.auth.register(d); }
  @Post('login') login(@Body() d: LoginDto) { return this.auth.login(d); }
  @Post('refresh') refresh(@Body() d: RefreshDto) { return this.auth.refresh(d.refreshToken); }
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
  @Post('sso/exchange') ssoExchange(@Body() d: SsoExchangeDto) { return this.sso.exchange(d.code); }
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
  @UseGuards(AuthGuard('jwt')) @Get('me') me(@Req() r: any) { return r.user; }
  @UseGuards(AuthGuard('jwt')) @Post('logout') logout(@Req() r: any) { return this.auth.logout(r.user.id); }
}
