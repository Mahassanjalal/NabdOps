import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { IntegrationsService } from '../../core/services/integrations.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({selector:'nabops-integrations-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./integrations-page.component.html'})
export class IntegrationsPageComponent implements OnInit {
 orgs=inject(OrganizationsService);api=inject(IntegrationsService);i18n=inject(I18nService);connections=signal<any[]>([]);items=signal<any[]>([]);runs=signal<any[]>([]);selected=signal<any|null>(null);loading=signal(false);saving=signal(false);modal=signal(false);error=signal('');notice=signal('');busy=signal('');
 search='';status='';form:any={provider:'JIRA_CLOUD',name:'',baseUrl:'',accountEmail:'',apiToken:''};
 private watch=effect(()=>{const o=this.orgs.active();if(o)this.load(o.id);});
 ngOnInit(){if(!this.orgs.active())this.orgs.load();}
 load(org:string){this.loading.set(true);this.api.list(org).subscribe({next:r=>{this.connections.set(r);this.loading.set(false);const s=this.selected();if(s){const latest=r.find(x=>x.id===s.id);if(latest)this.selected.set(latest);}},error:e=>{this.error.set(e.error?.message||'Could not load connections');this.loading.set(false);}});}
 open(provider:string){this.form={provider,name:provider==='JIRA_CLOUD'?'Jira Cloud':'Azure DevOps',baseUrl:provider==='JIRA_CLOUD'?'https://your-domain.atlassian.net':'https://dev.azure.com/your-organization',accountEmail:'',apiToken:''};this.error.set('');this.modal.set(true);}
 connect(){const o=this.orgs.active();if(!o)return;this.saving.set(true);this.api.create(o.id,{...this.form,accountEmail:this.form.provider==='JIRA_CLOUD'?this.form.accountEmail:undefined}).subscribe({next:c=>{this.saving.set(false);this.modal.set(false);this.notice.set('Connection saved. Test the credentials to activate it.');this.form.apiToken='';this.load(o.id);this.select(c);},error:e=>{this.saving.set(false);this.error.set(e.error?.message||'Unable to save connection');}});}
 select(c:any){this.selected.set(c);const o=this.orgs.active();if(o){this.api.workItems(o.id,c.id).subscribe(r=>this.items.set(r));this.api.runs(o.id,c.id).subscribe(r=>this.runs.set(r));}}
 test(c:any){const o=this.orgs.active();if(!o)return;this.busy.set(c.id);this.api.test(o.id,c.id).subscribe({next:r=>{this.notice.set(r.message);this.busy.set('');this.load(o.id);},error:e=>{this.error.set(e.error?.message||'Connection test failed');this.busy.set('');this.load(o.id);}});}
 syncNow(c:any){const o=this.orgs.active();if(!o)return;this.busy.set(c.id);this.api.sync(o.id,c.id).subscribe({next:r=>{this.notice.set(`Sync complete: ${r.fetchedCount} fetched, ${r.createdCount} new, ${r.updatedCount} updated.`);this.busy.set('');this.load(o.id);this.select(c);},error:e=>{this.error.set(e.error?.message||'Sync failed');this.busy.set('');this.load(o.id);}});}
 disconnect(c:any){const o=this.orgs.active();if(!o||!confirm(`Disconnect ${c.name}? Its imported work items and sync history will be deleted.`))return;this.api.remove(o.id,c.id).subscribe({next:()=>{this.notice.set('Connection and imported records removed.');if(this.selected()?.id===c.id){this.selected.set(null);this.items.set([]);this.runs.set([]);}this.load(o.id);},error:e=>this.error.set(e.error?.message||'Could not disconnect')});}
 filter(){const o=this.orgs.active(),c=this.selected();if(o&&c)this.api.workItems(o.id,c.id,this.search,this.status).subscribe(r=>this.items.set(r));}
 get connected(){return this.connections().filter(c=>c.status==='CONNECTED').length;}
 get total(){return this.connections().reduce((n,c)=>n+(c._count?.workItems||0),0);}
 badge(s:string){return s==='CONNECTED'?'bg-emerald-50 text-emerald-700':s==='ERROR'?'bg-rose-50 text-rose-700':'bg-amber-50 text-amber-700';}
}