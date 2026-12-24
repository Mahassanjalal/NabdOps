import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { RefreshDto } from './refresh.dto';
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}
  @Post('register') register(@Body() dto: RegisterDto) { return this.auth.register(dto); }
  @Post('login') login(@Body() dto: LoginDto) { return this.auth.login(dto); }
  @Post('refresh') refresh(@Body() dto: RefreshDto) { return this.auth.refresh(dto.refreshToken); }
  @UseGuards(AuthGuard('jwt')) @Get('me') me(@Req() req: any) { return req.user; }
  @UseGuards(AuthGuard('jwt')) @Post('logout') logout(@Req() req: any) { return this.auth.logout(req.user.id); }
}
