import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpdateAnomalySettingsDto {
  @IsOptional() @IsInt() @Min(1) @Max(50) blockerSpike?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) overdueSurge?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) ageingBlockers?: number;
  @IsOptional() @IsInt() @Min(1) @Max(50) high?: number;
}

export class SnoozeAnomalyDto {
  @IsString() @MinLength(1) @MaxLength(200) key!: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsOptional() @IsInt() @Min(1) @Max(90) days?: number;
}

export class CreateMitigationDto {
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsString() @MinLength(1) @MaxLength(180) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(120) owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsIn(['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED']) status?: string;
  @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
}

export class UpdateMitigationDto {
  @IsOptional() @IsString() @MaxLength(180) title?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(120) owner?: string;
  @IsOptional() @IsDateString() dueDate?: string;
  @IsOptional() @IsIn(['OPEN', 'IN_PROGRESS', 'DONE', 'CANCELLED']) status?: string;
  @IsOptional() @IsString() @MaxLength(2000) outcome?: string;
}

export class CreateEscalationDto {
  @IsString() @MinLength(1) @MaxLength(191) projectId!: string;
  @IsString() @MinLength(1) @MaxLength(180) title!: string;
  @IsOptional() @IsString() @MaxLength(3000) description?: string;
  @IsOptional() @IsIn(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']) severity?: string;
  @IsOptional() @IsString() @MaxLength(191) assignedTo?: string;
}

export class UpdateEscalationDto {
  @IsOptional() @IsIn(['OPEN', 'ACKNOWLEDGED', 'IN_PROGRESS', 'RESOLVED']) status?: string;
  @IsOptional() @IsString() @MaxLength(191) assignedTo?: string;
}

export class CreateDependencyDto {
  @IsString() @MinLength(1) @MaxLength(191) predecessorProjectId!: string;
  @IsString() @MinLength(1) @MaxLength(191) successorProjectId!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}
