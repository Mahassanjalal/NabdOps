import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OrganizationsService } from './organizations.service';
import { ReportsService } from './reports.service';
@Component({selector:'nabops-workspace-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./workspace-page.component.html'})
export class WorkspacePageComponent implements OnInit {
  orgs=inject(OrganizationsService);reports=inject(ReportsService);route=inject(ActivatedRoute);router=inject(Router);page='overview';
  members=signal<any[]>([]);exec=signal<any>(null);loading=signal(false);error=signal('');inviteOpen=signal(false);inviteResult=signal('');saved=signal('');
  inviteEmail='';inviteRole='MEMBER';search='';roles=['ADMIN','MANAGER','ANALYST','MEMBER'];orgForm:any={name:'',description:'',industry:'',size:'',website:'',timezone:'Asia/Riyadh'};
  firstName=(sessionStorage.getItem('nabops.displayName')||'there').split(' ')[0];
  private sync=effect(()=>{const org=this.orgs.active();if(org){if(this.page==='team')this.loadMembers(org.id);if(this.page==='organization')this.orgForm={...org};if(this.page==='overview'&&!this.exec())this.loadOverview(org.id);}});
  ngOnInit(){this.route.data.subscribe(d=>{this.page=d['page']||'overview';const org=this.orgs.active();if(org){if(this.page==='team')this.loadMembers(org.id);if(this.page==='organization')this.orgForm={...org};if(this.page==='overview'&&!this.exec())this.loadOverview(org.id);}});}
  loadOverview(id:string){this.loading.set(true);this.error.set('');this.reports.executive(id).subscribe({next:d=>{this.exec.set(d);this.loading.set(false);},error:e=>{this.error.set(e.error?.message||'Unable to load workspace overview');this.loading.set(false);}});}
  get overviewMetrics(){const d=this.exec();if(!d)return[];const p=d.portfolio||{},del=d.delivery||{},cap=d.capacity?.summary||{};return[
    {label:'Active projects',value:String(p.activeProjects??0),detail:`${p.projectCount??0} in portfolio`,icon:'▦'},
    {label:'Delivery confidence',value:del.averageConfidence===null||del.averageConfidence===undefined?'—':del.averageConfidence+'%',detail:`${del.onTrack??0} on track · ${del.atRisk??0} at risk`,icon:'◉'},
    {label:'Open blockers',value:String(del.openBlockers??0),detail:`${del.ageingBlockers??0} ageing 5+ days`,icon:'⚑'},
    {label:'Team utilisation',value:(cap.currentUtilization??0)+'%',detail:`${cap.overallocatedMembers??0} members over capacity`,icon:'♧'}];}
  get healthCounts(){const p=this.exec()?.portfolio||{};return{onTrack:p.onTrack??0,atRisk:p.atRisk??0,offTrack:p.offTrack??0};}
  get overviewProjects(){return(this.exec()?.projects||[]).slice().sort((a:any,b:any)=>(a.healthScore??101)-(b.healthScore??101)).slice(0,5);}
  get overviewRisks(){return(this.exec()?.risks||[]).slice(0,4);}
  loadMembers(id:string){this.orgs.members(id).subscribe(rows=>this.members.set(rows));}
  filteredMembers(){return this.members().filter(m=>(m.user.displayName+' '+m.user.email).toLowerCase().includes(this.search.toLowerCase()));}
  sendInvite(){const org=this.orgs.active();if(org&&this.inviteEmail)this.orgs.invite(org.id,{email:this.inviteEmail,role:this.inviteRole}).subscribe(r=>{this.inviteResult.set('Invitation token: '+r.inviteToken);this.inviteEmail='';});}
  changeRole(m:any,role:string){const org=this.orgs.active();if(org)this.orgs.updateMember(org.id,m.id,role).subscribe(()=>this.loadMembers(org.id));}
  remove(m:any){const org=this.orgs.active();if(org&&confirm('Remove '+m.user.displayName+' from this workspace?'))this.orgs.removeMember(org.id,m.id).subscribe(()=>this.loadMembers(org.id));}
  saveOrganization(){const org=this.orgs.active();if(org)this.orgs.update(org.id,this.orgForm).subscribe(r=>{this.saved.set('Changes saved');this.orgs.active.set({...org,...r});});}
}
