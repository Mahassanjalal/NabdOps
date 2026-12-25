import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AssistantService } from './assistant.service';
import { AskAssistantDto, CreateConversationDto } from './assistant.dto';
@Controller('organizations/:orgId/assistant')
@UseGuards(AuthGuard('jwt'))
export class AssistantController {
  constructor(private readonly service: AssistantService) {}
  @Get('suggestions') suggestions(@Param('orgId') orgId: string, @Req() req: any) { return this.service.suggestions(orgId, req.user); }
  @Get('conversations') conversations(@Param('orgId') orgId: string, @Req() req: any) { return this.service.conversations(orgId, req.user); }
  @Post('conversations') createConversation(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: CreateConversationDto) { return this.service.createConversation(orgId, req.user, dto); }
  @Get('conversations/:id') conversation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.conversation(orgId, req.user, id); }
  @Delete('conversations/:id') deleteConversation(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.deleteConversation(orgId, req.user, id); }
  @Post('ask') ask(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: AskAssistantDto) { return this.service.ask(orgId, req.user, dto.question, dto.conversationId); }
  @Get('actions') actions(@Param('orgId') orgId: string, @Req() req: any) { return this.service.actions(orgId, req.user); }
  @Post('actions/:id/approve') approve(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.approve(orgId, req.user, id); }
  @Post('actions/:id/reject') reject(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.reject(orgId, req.user, id); }
  @Post('actions/:id/undo') undo(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.undo(orgId, req.user, id); }
  @Post('evaluate') evaluate(@Param('orgId') orgId: string, @Req() req: any) { return this.service.evaluate(orgId, req.user); }
}
