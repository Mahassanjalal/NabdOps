import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IntegrationsService } from './integrations.service';
import { CreateIntegrationDto, UpdateIntegrationDto } from './integrations.dto';
import { parsePagination, setPaginationHeaders } from './common/pagination';
@Controller('organizations/:orgId/integrations') @UseGuards(AuthGuard('jwt'))
export class IntegrationsController {
  constructor(private service: IntegrationsService) {}
  @Get() list(@Param('orgId') id: string, @Req() r: any) { return this.service.list(id, r.user); }
  @Post() create(@Param('orgId') id: string, @Req() r: any, @Body() d: CreateIntegrationDto) { return this.service.create(id, r.user, d); }
  @Post('auto-create-projects') autoCreateProjects(@Param('orgId') id: string, @Req() r: any) { return this.service.autoCreateProjects(id, r.user); }
  @Post('oauth/:provider/start') oauthStart(@Param('orgId') id: string, @Param('provider') provider: string, @Req() r: any, @Body() body: any) { return this.service.oauthStart(id, r.user, provider, body?.baseUrl); }
  @Patch(':integrationId') update(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any, @Body() d: UpdateIntegrationDto) { return this.service.update(oid, id, r.user, d); }
  @Post(':integrationId/test') test(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any) { return this.service.test(oid, id, r.user); }
  @Post(':integrationId/sync') sync(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any) { return this.service.sync(oid, id, r.user); }
  @Get(':integrationId/work-items') async items(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any, @Res({ passthrough: true }) res: any, @Query('search') s?: string, @Query('status') st?: string) { const p = parsePagination(r.query); const { rows, total } = await this.service.workItems(oid, id, r.user, s, st, p); setPaginationHeaders(res, total, p); return rows; }
  @Get(':integrationId/runs') runs(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any) { return this.service.runs(oid, id, r.user); }
  @Delete(':integrationId') remove(@Param('orgId') oid: string, @Param('integrationId') id: string, @Req() r: any) { return this.service.remove(oid, id, r.user); }
}
@Controller('integrations/oauth')
export class OAuthCallbackController {
  constructor(private service: IntegrationsService) {}
  @Get('callback') async callback(@Query('code') code?: string, @Query('state') state?: string, @Query('error') error?: string, @Query('error_description') errorDescription?: string, @Res() res?: any) {
    const base = (process.env.APP_PUBLIC_URL || 'http://localhost:4200').replace(/\/$/, '');
    try {
      await this.service.oauthCallback(code, state, error, errorDescription);
      return res.redirect(`${base}/workspace/integrations?oauth=success`);
    } catch (e: any) {
      const message = encodeURIComponent(String(e?.message || 'OAuth connection failed').slice(0, 180));
      return res.redirect(`${base}/workspace/integrations?oauth=error&message=${message}`);
    }
  }
}
