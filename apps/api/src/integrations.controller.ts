import { Body, Controller, Delete, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IntegrationsService } from './integrations.service';
import { CreateIntegrationDto } from './integrations.dto';
@Controller('organizations/:orgId/integrations') @UseGuards(AuthGuard('jwt'))
export class IntegrationsController {
 constructor(private service:IntegrationsService){}
 @Get() list(@Param('orgId') id:string,@Req() r:any){return this.service.list(id,r.user);}
 @Post() create(@Param('orgId') id:string,@Req() r:any,@Body() d:CreateIntegrationDto){return this.service.create(id,r.user,d);}
 @Post(':integrationId/test') test(@Param('orgId') oid:string,@Param('integrationId') id:string,@Req() r:any){return this.service.test(oid,id,r.user);}
 @Post(':integrationId/sync') sync(@Param('orgId') oid:string,@Param('integrationId') id:string,@Req() r:any){return this.service.sync(oid,id,r.user);}
 @Get(':integrationId/work-items') items(@Param('orgId') oid:string,@Param('integrationId') id:string,@Req() r:any,@Query('search') s?:string,@Query('status') st?:string){return this.service.workItems(oid,id,r.user,s,st);}
 @Get(':integrationId/runs') runs(@Param('orgId') oid:string,@Param('integrationId') id:string,@Req() r:any){return this.service.runs(oid,id,r.user);}
 @Delete(':integrationId') remove(@Param('orgId') oid:string,@Param('integrationId') id:string,@Req() r:any){return this.service.remove(oid,id,r.user);}
}