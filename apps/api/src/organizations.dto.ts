import { IsArray, IsBoolean, IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
export class CreateOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(160) website?: string;
  @IsOptional() @IsString() @MaxLength(80) industry?: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string;
  @IsOptional() @IsString() timezone?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) allowedEmailDomains?: string[];
  @IsOptional() @IsInt() @Min(1) @Max(168) staleDataHours?: number;
}
export class UpdateSsoDto {
  @IsOptional() @IsIn(['OIDC', 'SAML']) provider?: string;
  @IsOptional() @IsString() @MaxLength(300) issuerUrl?: string;
  @IsOptional() @IsString() @MaxLength(200) clientId?: string;
  @IsOptional() @IsString() @MaxLength(500) clientSecret?: string;
  @IsOptional() @IsString() @MaxLength(500) samlEntryPoint?: string;
  @IsOptional() @IsString() @MaxLength(300) samlIssuer?: string;
  @IsOptional() @IsString() @MaxLength(8000) samlCertificate?: string;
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