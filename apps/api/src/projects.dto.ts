import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
export class CreateProjectDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsEnum(['PLANNING','ACTIVE','AT_RISK','BLOCKED','COMPLETED','ARCHIVED']) status?: any;
  @IsOptional() @IsEnum(['LOW','MEDIUM','HIGH','CRITICAL']) priority?: any;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() targetDate?: string;
}
export class UpdateProjectDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsEnum(['PLANNING','ACTIVE','AT_RISK','BLOCKED','COMPLETED','ARCHIVED']) status?: any;
  @IsOptional() @IsEnum(['LOW','MEDIUM','HIGH','CRITICAL']) priority?: any;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() targetDate?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
}
export class CreateMilestoneDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
  @IsOptional() @IsDateString() dueDate?: string;
}
export class UpdateMilestoneDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsEnum(['NOT_STARTED','IN_PROGRESS','COMPLETED','BLOCKED']) status?: any;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsString() @MaxLength(1000) description?: string;
}