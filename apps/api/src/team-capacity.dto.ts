import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class UpsertCapacityProfileDto {
  @IsNumber() @Min(1) @Max(80) weeklyCapacityHours!: number;
  @IsOptional() @IsString() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(1000) skills?: string;
}
export class CreateCapacityAllocationDto {
  @IsString() @MinLength(1) @MaxLength(191) membershipId!: string;
  @IsString() @MinLength(1) @MaxLength(191) projectId!: string;
  @IsNumber() @Min(0.5) @Max(80) weeklyHours!: number;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class CreateSprintDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MinLength(1) @MaxLength(191) projectId!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsOptional() @IsIn(['PLANNED', 'ACTIVE', 'CLOSED']) status?: string;
  @IsOptional() @IsString() @MaxLength(500) goal?: string;
}
export class UpdateSprintDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsIn(['PLANNED', 'ACTIVE', 'CLOSED']) status?: string;
  @IsOptional() @IsString() @MaxLength(500) goal?: string;
}
export class SetSprintCommitmentDto {
  @IsString() @MinLength(1) @MaxLength(191) membershipId!: string;
  @IsNumber() @Min(0) @Max(400) committedHours!: number;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class CreateAllocationRequestDto {
  @IsString() @MinLength(1) @MaxLength(191) membershipId!: string;
  @IsString() @MinLength(1) @MaxLength(191) projectId!: string;
  @IsNumber() @Min(0.5) @Max(80) weeklyHours!: number;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @MaxLength(191) targetAllocationId?: string;
}
export class UpdateCapacityAllocationDto {
  @IsOptional() @IsNumber() @Min(0.5) @Max(80) weeklyHours?: number;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
}
export class CreatePtoDto {
  @IsString() @MinLength(1) @MaxLength(191) membershipId!: string;
  @IsDateString() startDate!: string;
  @IsDateString() endDate!: string;
  @IsOptional() @IsIn(['PTO', 'SICK', 'HOLIDAY', 'OTHER']) type?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class UpdatePtoDto {
  @IsOptional() @IsString() @MaxLength(191) membershipId?: string;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsIn(['PTO', 'SICK', 'HOLIDAY', 'OTHER']) type?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}
export class CapacityWhatIfDto {
  @IsOptional() @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) membershipIds?: string[];
  @IsOptional() @IsNumber() @Min(-100) @Max(100) capacityAdjustmentPercent?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(30) additionalPtoDays?: number;
  @IsOptional() @IsInt() @Min(0) @Max(11) weekIndex?: number;
  @IsOptional() @IsInt() @Min(1) @Max(12) weeks?: number;
}
export class AskWhatIfDto {
  @IsString() @MinLength(2) @MaxLength(500) question!: string;
}
export class CreateHolidayDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsDateString() date!: string;
  @IsOptional() @IsString() @MaxLength(2) region?: string;
}
export class ImportHolidaysDto {
  @IsString() @MinLength(2) @MaxLength(2) region!: string;
  @IsInt() @Min(2000) @Max(2100) year!: number;
}
export class AllocationDecisionDto {
  @IsIn(['APPROVE', 'REJECT']) decision!: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
