import { IsDateString, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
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
export class UpdateCapacityAllocationDto {
  @IsOptional() @IsNumber() @Min(0.5) @Max(80) weeklyHours?: number;
  @IsOptional() @IsDateString() startDate?: string;
  @IsOptional() @IsDateString() endDate?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
}
