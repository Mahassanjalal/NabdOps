import { Component, DestroyRef, OnInit, inject, signal, effect } from '@angular/core';
import { Subject, debounceTime, switchMap, of, catchError, finalize } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { OrganizationsService } from '../../core/services/organizations.service';
import { IntegrationsService } from '../../core/services/integrations.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({selector:'signeva-integrations-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./integrations-page.component.html'})
export class IntegrationsPageComponent implements OnInit {
 orgs=inject(OrganizationsService);api=inject(IntegrationsService);i18n=inject(I18nService);route=inject(ActivatedRoute); connections=signal<any[]>([]);items=signal<any[]>([]);runs=signal<any[]>([]);selected=signal<any|null>(null);loading=signal(false);itemsLoading=signal(false);itemsError=signal('');saving=signal(false);modal=signal(false);error=signal('');notice=signal('');busy=signal('');
 private readonly search$=new Subject<void>();private readonly destroyed=inject(DestroyRef);
 search='';status='';form:any={provider:'JIRA_CLOUD',name:'',baseUrl:'',accountEmail:'',apiToken:''};
 settings:any={syncIntervalMinutes:60,fieldMapping:{statusField:'',priorityField:'',assigneeField:'',dueDateField:''}};
 private watch=effect(()=>{const o=this.orgs.active();if(o)this.load(o.id);});
 ngOnInit(){const q=this.route.snapshot.queryParamMap;if(q.get('oauth')==='success')this.notice.set('OAuth connection created. Run a sync to import work items.');if(q.get('oauth')==='error')this.error.set(q.get('message')||'OAuth connection failed');if(!this.orgs.active())this.orgs.load();
   this.search$.pipe(debounceTime(350),switchMap(()=>{const o=this.orgs.active(),c=this.selected();if(!o||!c){this.itemsLoading.set(false);return of([] as any[]);}this.itemsLoading.set(true);this.itemsError.set('');return this.api.workItems(o.id,c.id,this.search,this.status).pipe(finalize(()=>this.itemsLoading.set(false)),catchError(e=>{this.itemsError.set(e.error?.message||'Could not load work items');return of([] as any[]);}));}),takeUntilDestroyed(this.destroyed)).subscribe(rows=>this.items.set(rows));
 }
 load(org:string){this.loading.set(true);this.api.list(org).subscribe({next:r=>{this.connections.set(r);this.loading.set(false);const s=this.selected();if(s){const latest=r.find(x=>x.id===s.id);if(latest)this.selected.set(latest);}},error:e=>{this.error.set(e.error?.message||'Could not load connections');this.loading.set(false);}});}
 providerLabel(p:string){return p==='JIRA_CLOUD'?'Jira Cloud':p==='AZURE_DEVOPS'?'Azure DevOps':p==='GITHUB_ISSUES'?'GitHub Issues':'Linear';}
 baseUrlLabel(p:string){return p==='JIRA_CLOUD'?'Jira site URL':p==='AZURE_DEVOPS'?'Azure DevOps organization URL':p==='GITHUB_ISSUES'?'GitHub API URL':'Linear API URL';}
 tokenLabel(p:string){return p==='JIRA_CLOUD'?'Jira API token':p==='AZURE_DEVOPS'?'Azure DevOps personal access token':p==='GITHUB_ISSUES'?'GitHub personal access token':'Linear API key';}
 open(provider:string){const base:any={JIRA_CLOUD:['Jira Cloud','https://your-domain.atlassian.net'],AZURE_DEVOPS:['Azure DevOps','https://dev.azure.com/your-organization'],GITHUB_ISSUES:['GitHub Issues','https://api.github.com'],LINEAR:['Linear','https://api.linear.app']}[provider]||['Jira Cloud',''];this.form={provider,name:base[0],baseUrl:base[1],accountEmail:'',apiToken:''};this.error.set('');this.modal.set(true);}
 connect(){const o=this.orgs.active();if(!o)return;this.saving.set(true);this.api.create(o.id,{...this.form,accountEmail:this.form.provider==='JIRA_CLOUD'?this.form.accountEmail:undefined}).subscribe({next:c=>{this.saving.set(false);this.modal.set(false);this.notice.set('Connection saved. Test the credentials to activate it.');this.form.apiToken='';this.load(o.id);this.select(c);},error:e=>{this.saving.set(false);this.error.set(e.error?.message||'Unable to save connection');}});}
 select(c:any){this.selected.set(c);this.settings={syncIntervalMinutes:c.syncIntervalMinutes||60,fieldMapping:{statusField:c.fieldMapping?.statusField||'',priorityField:c.fieldMapping?.priorityField||'',assigneeField:c.fieldMapping?.assigneeField||'',dueDateField:c.fieldMapping?.dueDateField||''}};this.itemsLoading.set(true);this.itemsError.set('');const o=this.orgs.active();if(o){this.api.workItems(o.id,c.id,this.search,this.status).subscribe({next:r=>{this.items.set(r);this.itemsLoading.set(false);},error:e=>{this.itemsError.set(e.error?.message||'Could not load work items');this.itemsLoading.set(false);}});this.api.runs(o.id,c.id).subscribe(r=>this.runs.set(r));}}
 saveSettings(c:any){const o=this.orgs.active();if(!o)return;this.api.update(o.id,c.id,{syncIntervalMinutes:Number(this.settings.syncIntervalMinutes)||60,fieldMapping:this.settings.fieldMapping}).subscribe({next:r=>{this.notice.set('Sync schedule and field mapping saved.');this.selected.set(r);this.load(o.id);},error:e=>this.error.set(e.error?.message||'Could not save sync settings')});}
 startOAuth(c:any){const o=this.orgs.active();if(!o)return;this.api.oauthStart(o.id,c.provider,c.provider==='AZURE_DEVOPS'?c.baseUrl:undefined).subscribe({next:r=>{window.location.href=r.url;},error:e=>this.error.set(e.error?.message||'Could not start OAuth')});}
 autoCreate(){const o=this.orgs.active();if(!o)return;this.busy.set('auto');this.api.autoCreateProjects(o.id).subscribe({next:r=>{this.busy.set('');this.notice.set(`${r.created.length} project(s) created from unmatched work items (${r.matchedCount} already matched).`);},error:e=>{this.busy.set('');this.error.set(e.error?.message||'Could not create projects');}});}
 test(c:any){const o=this.orgs.active();if(!o)return;this.busy.set(c.id);this.api.test(o.id,c.id).subscribe({next:r=>{this.notice.set(r.message);this.busy.set('');this.load(o.id);},error:e=>{this.error.set(e.error?.message||'Connection test failed');this.busy.set('');this.load(o.id);}});}
 syncNow(c:any){const o=this.orgs.active();if(!o)return;this.busy.set(c.id);this.api.sync(o.id,c.id).subscribe({next:r=>{this.notice.set(`${r.mode==='INCREMENTAL'?'Incremental sync':'Full sync'} complete: ${r.fetchedCount} fetched, ${r.createdCount} new, ${r.updatedCount} updated.`);this.busy.set('');this.load(o.id);this.select(c);},error:e=>{this.error.set(e.error?.message||'Sync failed');this.busy.set('');this.load(o.id);}});}
 disconnect(c:any){const o=this.orgs.active();if(!o||!confirm(`Disconnect ${c.name}? Its imported work items and sync history will be deleted.`))return;this.api.remove(o.id,c.id).subscribe({next:()=>{this.notice.set('Connection and imported records removed.');if(this.selected()?.id===c.id){this.selected.set(null);this.items.set([]);this.runs.set([]);}this.load(o.id);},error:e=>this.error.set(e.error?.message||'Could not disconnect')});}
 filter(){this.search$.next();}
 get connected(){return this.connections().filter(c=>c.status==='CONNECTED').length;}
 get total(){return this.connections().reduce((n,c)=>n+(c._count?.workItems||0),0);}
 badge(s:string){return s==='CONNECTED'?'bg-emerald-50 text-emerald-700':s==='ERROR'?'bg-rose-50 text-rose-700':'bg-amber-50 text-amber-700';}
}
