import { IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(160) website?: string;
  @IsOptional() @IsString() @MaxLength(80) industry?: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedEmailDomains?: string[];
}
export class UpdateSsoDto {
  @IsOptional() @IsString() @MaxLength(300) issuerUrl?: string;
  @IsOptional() @IsString() @MaxLength(200) clientId?: string;
  @IsOptional() @IsString() @MaxLength(500) clientSecret?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
}
export class SsoExchangeDto {
  @IsString() @MinLength(10) @MaxLength(2000) code!: string;
}
export class InviteMemberDto {
  @IsEmail() email!: string;
  @IsIn(['ADMIN','MANAGER','ANALYST','MEMBER']) role!: 'ADMIN'|'MANAGER'|'ANALYST'|'MEMBER';
}
export class UpdateMemberDto {
  @IsIn(['ADMIN','MANAGER','ANALYST','MEMBER']) role!: 'ADMIN'|'MANAGER'|'ANALYST'|'MEMBER';
}