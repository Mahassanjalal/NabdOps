import { ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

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
