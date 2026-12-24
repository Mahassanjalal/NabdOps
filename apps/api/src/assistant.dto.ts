import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class AskAssistantDto {
  @IsString() @MinLength(2) @MaxLength(1000) question!: string;
  @IsOptional() @IsString() conversationId?: string;
}
export class CreateConversationDto {
  @IsOptional() @IsString() @MaxLength(180) title?: string;
}