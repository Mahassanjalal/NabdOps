import { Injectable, ConflictException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'crypto';
import { PrismaService } from './prisma.module';
@Injectable()
export class AuthService {
  constructor(private db:PrismaService,private jwt:JwtService,private cfg:ConfigService){}
  async register(d:any){
    const email=d.email.trim().toLowerCase();
    if(await this.db.user.findUnique({where:{email}})) throw new ConflictException('Email already registered');
    const user=await this.db.user.create({data:{email,passwordHash:await bcrypt.hash(d.password,12),displayName:d.displayName.trim(),role:'OWNER'}});
    const slug=(d.displayName.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,40)||'my')+'-'+randomBytes(3).toString('hex');
    await this.db.organization.create({data:{name:d.displayName.trim()+"'s workspace",slug,memberships:{create:{userId:user.id,role:'OWNER'}},auditEvents:{create:{actorId:user.id,action:'organization.created',resource:'organization'}}}});
    return this.issue(user);
  }
  async login(d:any){const u=await this.db.user.findUnique({where:{email:d.email.trim().toLowerCase()}});if(!u||!u.isActive||!await bcrypt.compare(d.password,u.passwordHash))throw new UnauthorizedException('Invalid email or password');return this.issue(u);}
  async refresh(token:string){let p:any;try{p=await this.jwt.verifyAsync(token,{secret:this.cfg.getOrThrow('JWT_REFRESH_SECRET')});}catch{throw new UnauthorizedException('Invalid refresh token');}const u=await this.db.user.findUnique({where:{id:p.sub}});if(!u?.isActive||!u.refreshTokenHash||!await bcrypt.compare(token,u.refreshTokenHash))throw new UnauthorizedException('Refresh token revoked');return this.issue(u);}
  async logout(id:string){await this.db.user.update({where:{id},data:{refreshTokenHash:null}});return {message:'Signed out'};}
  private async issue(u:any){const p={sub:u.id,email:u.email,role:u.role};const accessToken=await this.jwt.signAsync(p,{secret:this.cfg.getOrThrow('JWT_ACCESS_SECRET'),expiresIn:'15m'});const refreshToken=await this.jwt.signAsync(p,{secret:this.cfg.getOrThrow('JWT_REFRESH_SECRET'),expiresIn:'7d'});await this.db.user.update({where:{id:u.id},data:{refreshTokenHash:await bcrypt.hash(refreshToken,12)}});return {accessToken,refreshToken,user:{id:u.id,email:u.email,displayName:u.displayName,role:u.role}};}
}