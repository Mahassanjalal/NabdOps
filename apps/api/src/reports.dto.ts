import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

const REPORT_TYPES = ['PORTFOLIO', 'DELIVERY_HEALTH', 'TEAM_CAPACITY', 'RISKS'];
const FREQUENCIES = ['DAILY', 'WEEKLY', 'MONTHLY'];

export class CreateReportSnapshotDto {
  @IsOptional() @IsIn(REPORT_TYPES) reportType?: string;
  @IsOptional() @IsBoolean() force?: boolean;
}

export class CreateReportViewDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsIn(REPORT_TYPES) reportType!: string;
  @IsOptional() @IsObject() filters?: Record<string, any>;
  @IsOptional() @IsBoolean() isShared?: boolean;
}

export class UpdateReportViewDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @IsIn(REPORT_TYPES) reportType?: string;
  @IsOptional() @IsObject() filters?: Record<string, any>;
  @IsOptional() @IsBoolean() isShared?: boolean;
}

export class CreateReportScheduleDto {
  @IsString() @MinLength(2) @MaxLength(120) name!: string;
  @IsIn(REPORT_TYPES) reportType!: string;
  @IsIn(FREQUENCIES) frequency!: string;
  @IsArray() @ArrayMaxSize(10) @IsEmail({}, { each: true }) recipients!: string[];
  @IsOptional() @IsObject() filters?: Record<string, any>;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class UpdateReportScheduleDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsIn(REPORT_TYPES) reportType?: string;
  @IsOptional() @IsIn(FREQUENCIES) frequency?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsEmail({}, { each: true }) recipients?: string[];
  @IsOptional() @IsObject() filters?: Record<string, any>;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

export class GenerateStatusDraftDto {
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
}

export class CreateStatusDraftDto {
  @IsString() @MinLength(1) @MaxLength(180) title!: string;
  @IsString() @MinLength(1) @MaxLength(20000) body!: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(100) evidence?: any[];
  @IsOptional() @IsIn(['DRAFT', 'APPROVED', 'ARCHIVED']) status?: string;
}

export class UpdateStatusDraftDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(180) title?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(20000) body?: string;
  @IsOptional() @IsString() @MaxLength(191) projectId?: string;
  @IsOptional() @IsString() @MaxLength(50) status?: string;
  @IsOptional() @IsDateString() periodStart?: string;
  @IsOptional() @IsDateString() periodEnd?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(100) evidence?: any[];
}

export class CreateShareLinkDto {
  @IsString() @MinLength(1) @MaxLength(120) label!: string;
  @IsOptional() @IsIn(REPORT_TYPES) reportType?: string;
  @IsOptional() @IsInt() @Min(1) @Max(365) expiresInDays?: number;
}
