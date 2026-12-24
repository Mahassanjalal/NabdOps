import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class CreateOrganizationDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsString() @MaxLength(160) website?: string;
  @IsOptional() @IsString() @MaxLength(80) industry?: string;
  @IsOptional() @IsString() @MaxLength(40) size?: string;
  @IsOptional() @IsString() timezone?: string;
}
export class InviteMemberDto {
  @IsEmail() email!: string;
  @IsIn(['ADMIN','MANAGER','ANALYST','MEMBER']) role!: 'ADMIN'|'MANAGER'|'ANALYST'|'MEMBER';
}
export class UpdateMemberDto {
  @IsIn(['ADMIN','MANAGER','ANALYST','MEMBER']) role!: 'ADMIN'|'MANAGER'|'ANALYST'|'MEMBER';
}