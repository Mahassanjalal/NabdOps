import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { RegisterDto } from './register.dto';
import { RefreshDto } from './refresh.dto';
@Controller('auth')
export class AuthController {
  constructor(private auth:AuthService){}
  @Post('register') register(@Body() d:RegisterDto){return this.auth.register(d);}
  @Post('login') login(@Body() d:LoginDto){return this.auth.login(d);}
  @Post('refresh') refresh(@Body() d:RefreshDto){return this.auth.refresh(d.refreshToken);}
  @UseGuards(AuthGuard('jwt')) @Get('me') me(@Req() r:any){return r.user;}
  @UseGuards(AuthGuard('jwt')) @Post('logout') logout(@Req() r:any){return this.auth.logout(r.user.id);}
}