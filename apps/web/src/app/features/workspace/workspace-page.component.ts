import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OrganizationsService } from '../../core/services/organizations.service';
import { ReportsService } from '../../core/services/reports.service';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthSessionService } from '../../core/auth/auth-session.service';
@Component({selector:'signeva-workspace-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./workspace-page.component.html'})
export class WorkspacePageComponent implements OnInit {
  orgs=inject(OrganizationsService);reports=inject(ReportsService);i18n=inject(I18nService);route=inject(ActivatedRoute);router=inject(Router);page='overview';
  members=signal<any[]>([]);exec=signal<any>(null);loading=signal(false);error=signal('');inviteOpen=signal(false);inviteResult=signal('');saved=signal('');
  sso=signal<any>(null);ssoSaved=signal('');auditCount=signal<number|null>(null);invitations=signal<any[]>([]);auditEvents=signal<any[]>([]);
  inviteEmail='';inviteRole='MEMBER';search='';roles=['ADMIN','MANAGER','ANALYST','MEMBER'];
  orgForm:any={name:'',description:'',industry:'',size:'',website:'',timezone:'Asia/Riyadh',allowedDomainsText:''};
  ssoForm:any={provider:'OIDC',issuerUrl:'',clientId:'',clientSecret:'',samlEntryPoint:'',samlIssuer:'',samlCertificate:'',enabled:false};
  private session=inject(AuthSessionService);
  get firstName(){return ((this.session.user()?.displayName||'there').split(' ')[0]);}
  private sync=effect(()=>{const org=this.orgs.active();if(org){if(this.page==='team')this.loadMembers(org.id);if(this.page==='organization')this.openOrganization(org);if(this.page==='overview'&&!this.exec())this.loadOverview(org.id);}});
  ngOnInit(){this.route.data.subscribe(d=>{this.page=d['page']||'overview';const org=this.orgs.active();if(org){if(this.page==='team')this.loadMembers(org.id);if(this.page==='organization')this.openOrganization(org);if(this.page==='overview'&&!this.exec())this.loadOverview(org.id);}});}
  loadOverview(id:string){this.loading.set(true);this.error.set('');this.reports.executive(id).subscribe({next:d=>{this.exec.set(d);this.loading.set(false);},error:e=>{this.error.set(e.error?.message||'Unable to load workspace overview');this.loading.set(false);}});}
  openOrganization(org:any){this.orgForm={...org,allowedDomainsText:(org.allowedEmailDomains||[]).join(', ')};this.ssoSaved.set('');this.auditCount.set(null);this.auditEvents.set([]);this.sso.set(null);if(this.canManageEnterprise())this.orgs.ssoConfig(org.id).subscribe({next:s=>{this.sso.set(s);this.ssoForm={provider:s.provider||'OIDC',issuerUrl:s.issuerUrl||'',clientId:s.clientId||'',clientSecret:'',samlEntryPoint:s.samlEntryPoint||'',samlIssuer:s.samlIssuer||'',samlCertificate:s.samlCertificate||'',enabled:!!s.enabled};},error:()=>{}});}
  canManageEnterprise(){return ['OWNER','ADMIN'].includes(this.orgs.active()?.role||'');}
  get overviewMetrics(){const d=this.exec();if(!d)return[];const p=d.portfolio||{},del=d.delivery||{},cap=d.capacity?.summary||{};return[
    {label:'overview.activeProjects',value:String(p.activeProjects??0),detail:`${p.projectCount??0} in portfolio`,icon:'▦'},
    {label:'overview.confidence',value:del.averageConfidence===null||del.averageConfidence===undefined?'—':del.averageConfidence+'%',detail:`${del.onTrack??0} on track · ${del.atRisk??0} at risk`,icon:'◉'},
    {label:'overview.openBlockers',value:String(del.openBlockers??0),detail:`${del.ageingBlockers??0} ageing 5+ days`,icon:'⚑'},
    {label:'overview.utilisation',value:(cap.currentUtilization??0)+'%',detail:`${cap.overallocatedMembers??0} members over capacity`,icon:'♧'}];}
  get healthCounts(){const p=this.exec()?.portfolio||{};return{onTrack:p.onTrack??0,atRisk:p.atRisk??0,offTrack:p.offTrack??0};}
  get overviewProjects(){return(this.exec()?.projects||[]).slice().sort((a:any,b:any)=>(a.healthScore??101)-(b.healthScore??101)).slice(0,5);}
  get overviewRisks(){return(this.exec()?.risks||[]).slice(0,4);}
  canManageMembers(){return ['OWNER','ADMIN','MANAGER'].includes(this.orgs.active()?.role||'');}
  loadMembers(id:string){this.orgs.members(id).subscribe(rows=>this.members.set(rows));if(this.canManageMembers())this.loadInvitations(id);}
  loadInvitations(id:string){this.orgs.invitations(id).subscribe({next:rows=>this.invitations.set(rows),error:()=>this.invitations.set([])});}
  revokeInvite(inv:any){const org=this.orgs.active();if(org&&confirm('Revoke invitation for '+inv.email+'?'))this.orgs.revokeInvitation(org.id,inv.id).subscribe(()=>this.loadInvitations(org.id));}
  filteredMembers(){return this.members().filter(m=>(m.user.displayName+' '+m.user.email).toLowerCase().includes(this.search.toLowerCase()));}
  sendInvite(){const org=this.orgs.active();if(org&&this.inviteEmail)this.orgs.invite(org.id,{email:this.inviteEmail,role:this.inviteRole}).subscribe({next:r=>{const mail=r.emailDelivery?.sent?'Email sent':('Email not sent: '+(r.emailDelivery?.reason||'email is not configured'));this.inviteResult.set('Invitation link: '+(r.inviteLink||r.inviteToken)+' · '+mail);this.inviteEmail='';this.loadInvitations(org.id);},error:e=>this.inviteResult.set(e.error?.message||'Could not create invitation')});}
  changeRole(m:any,role:string){const org=this.orgs.active();if(org)this.orgs.updateMember(org.id,m.id,role).subscribe(()=>this.loadMembers(org.id));}
  remove(m:any){const org=this.orgs.active();if(org&&confirm('Remove '+m.user.displayName+' from this workspace?'))this.orgs.removeMember(org.id,m.id).subscribe(()=>this.loadMembers(org.id));}
  saveOrganization(){const org=this.orgs.active();if(!org)return;const allowedEmailDomains=String(this.orgForm.allowedDomainsText||'').split(',').map(x=>x.trim()).filter(Boolean);this.orgs.update(org.id,{...this.orgForm,allowedEmailDomains}).subscribe({next:r=>{this.saved.set('Changes saved');this.orgs.active.set({...org,...r});},error:e=>this.saved.set(e.error?.message||'Could not save workspace')});}
  saveSso(){const org=this.orgs.active();if(!org)return;const provider=this.ssoForm.provider||'OIDC';const payload:any={provider,enabled:!!this.ssoForm.enabled};if(provider==='SAML'){payload.samlEntryPoint=(this.ssoForm.samlEntryPoint||'').trim();payload.samlIssuer=(this.ssoForm.samlIssuer||'').trim();payload.samlCertificate=(this.ssoForm.samlCertificate||'').trim();}else{payload.issuerUrl=this.ssoForm.issuerUrl.trim();payload.clientId=this.ssoForm.clientId.trim();if(this.ssoForm.clientSecret.trim())payload.clientSecret=this.ssoForm.clientSecret.trim();}this.orgs.updateSso(org.id,payload).subscribe({next:s=>{this.sso.set(s);this.ssoForm={provider:s.provider||'OIDC',issuerUrl:s.issuerUrl||'',clientId:s.clientId||'',clientSecret:'',samlEntryPoint:s.samlEntryPoint||'',samlIssuer:s.samlIssuer||'',samlCertificate:s.samlCertificate||'',enabled:!!s.enabled};this.ssoSaved.set('SSO settings saved');},error:e=>this.ssoSaved.set(e.error?.message||'Could not save SSO settings')});}
  disableSso(){const org=this.orgs.active();if(org)this.orgs.disableSso(org.id).subscribe({next:s=>{this.sso.set(s);this.ssoForm.enabled=false;this.ssoSaved.set('SSO disabled');},error:e=>this.ssoSaved.set(e.error?.message||'Could not disable SSO')});}
  exportAudit(format:string){const org=this.orgs.active();if(!org)return;if(format==='json'){this.orgs.auditJson(org.id).subscribe({next:r=>{this.auditCount.set(r.count);this.auditEvents.set((r.events||[]).slice(0,15));},error:e=>this.saved.set(e.error?.message||'Could not load audit events')});return;}this.orgs.exportAudit(org.id,'csv').subscribe({next:file=>{const blob=new Blob([file.content],{type:file.mimeType});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download=file.filename;link.click();URL.revokeObjectURL(url);},error:e=>this.saved.set(e.error?.message||'Could not export audit events')});}
}
