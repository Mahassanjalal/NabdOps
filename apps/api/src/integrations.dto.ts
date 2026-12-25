import { IsEmail, IsEnum, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { IntegrationProvider } from '@prisma/client';
export class CreateIntegrationDto {
  @IsEnum(IntegrationProvider) provider!: IntegrationProvider;
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @IsString() @MaxLength(500) baseUrl!: string;
  @IsOptional() @IsEmail() accountEmail?: string;
  @IsString() @MinLength(8) @MaxLength(512) apiToken!: string;
  @IsOptional() @IsInt() @Min(15) @Max(1440) syncIntervalMinutes?: number;
}
export class UpdateIntegrationDto {
  @IsOptional() @IsInt() @Min(15) @Max(1440) syncIntervalMinutes?: number;
  @IsOptional() @IsObject() fieldMapping?: Record<string, any>;
}
