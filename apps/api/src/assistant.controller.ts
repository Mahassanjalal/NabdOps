import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AssistantService } from './assistant.service';
import { AskAssistantDto } from './assistant.dto';
@Controller('organizations/:orgId/assistant')
@UseGuards(AuthGuard('jwt'))
export class AssistantController {
  constructor(private readonly service: AssistantService) {}
  @Get('suggestions') suggestions(@Param('orgId') orgId: string, @Req() req: any) { return this.service.suggestions(orgId, req.user); }
  @Post('ask') ask(@Param('orgId') orgId: string, @Req() req: any, @Body() dto: AskAssistantDto) { return this.service.ask(orgId, req.user, dto.question); }
  @Get('actions') actions(@Param('orgId') orgId: string, @Req() req: any) { return this.service.actions(orgId, req.user); }
  @Post('actions/:id/approve') approve(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.approve(orgId, req.user, id); }
  @Post('actions/:id/reject') reject(@Param('orgId') orgId: string, @Param('id') id: string, @Req() req: any) { return this.service.reject(orgId, req.user, id); }
}
