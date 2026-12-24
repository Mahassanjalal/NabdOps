import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { OrganizationsService } from './organizations.service';
@Component({selector:'nabops-workspace-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./workspace-page.component.html'})
export class WorkspacePageComponent implements OnInit {
  orgs=inject(OrganizationsService);route=inject(ActivatedRoute);router=inject(Router);page='overview';
  members=signal<any[]>([]);inviteOpen=signal(false);inviteResult=signal('');saved=signal('');toast=signal('');
  inviteEmail='';inviteRole='MEMBER';search='';roles=['ADMIN','MANAGER','ANALYST','MEMBER'];orgForm:any={name:'',description:'',industry:'',size:'',website:'',timezone:'Asia/Riyadh'};
  firstName=(sessionStorage.getItem('nabops.displayName')||'there').split(' ')[0];
  private sync=effect(()=>{const org=this.orgs.active();if(org){if(this.page==='team')this.loadMembers(org.id);if(this.page==='organization')this.orgForm={...org};}});
  metrics=[{label:'Active projects',value:'12',delta:'↑ 2 this month',icon:'▦'},{label:'Delivery confidence',value:'84%',delta:'↑ 6% vs last month',icon:'◉'},{label:'Open blockers',value:'7',delta:'3 need escalation',icon:'⚑'},{label:'Team utilisation',value:'78%',delta:'Within healthy range',icon:'♧'}];
  projects=[{name:'Customer platform modernization',progress:82},{name:'Mobile experience revamp',progress:64},{name:'Data platform migration',progress:47},{name:'Identity & access rollout',progress:91}];
  alerts=[{icon:'⚑',title:'3 blockers need escalation',detail:'Two delivery dependencies have been open for more than five days.'},{icon:'◷',title:'Capacity pressure next sprint',detail:'Platform engineering is forecast at 112% allocation.'},{icon:'◎',title:'Delivery confidence changed',detail:'Mobile experience moved from on track to at risk.'}];
  get pageTitle(){return ({projects:'Projects',health:'Delivery health',capacity:'Team capacity',integrations:'Integrations',reports:'Reports'} as any)[this.page]||this.page;}
  get description(){return ({projects:'A shared view of active initiatives, ownership, milestones, and progress.',health:'Understand delivery confidence, emerging blockers, and project-level risks.',capacity:'See workload distribution and upcoming team capacity constraints.',integrations:'Connect the systems your teams already use. NabdOps complements them.',reports:'Portfolio summaries and delivery insights for leadership.'} as any)[this.page]||'';}
  get rows(){return ({projects:[['Customer platform modernization','On track','Sarah Ahmed'],['Mobile experience revamp','At risk','Omar Khan'],['Data platform migration','On track','Lina Chen']],health:[['Mobile experience revamp','At risk','Omar Khan'],['Customer platform modernization','On track','Sarah Ahmed']],capacity:[['Platform engineering','At risk','12 people · 112%'],['Product design','On track','6 people · 76%'],['Data & analytics','On track','8 people · 81%']],integrations:[['Jira Cloud','Pending','Not connected'],['Azure DevOps','Pending','Not connected']],reports:[['Weekly delivery summary','Healthy','Executive team'],['Sprint risk review','Healthy','Engineering']]} as any)[this.page]||[];}
  ngOnInit(){this.route.data.subscribe(d=>{this.page=d['page']||'overview';const org=this.orgs.active();if(org&&this.page==='team')this.loadMembers(org.id);if(org&&this.page==='organization')this.orgForm={...org};});}
  loadMembers(id:string){this.orgs.members(id).subscribe(rows=>this.members.set(rows));}
  filteredMembers(){return this.members().filter(m=>(m.user.displayName+' '+m.user.email).toLowerCase().includes(this.search.toLowerCase()));}
  sendInvite(){const org=this.orgs.active();if(org&&this.inviteEmail)this.orgs.invite(org.id,{email:this.inviteEmail,role:this.inviteRole}).subscribe(r=>{this.inviteResult.set('Invitation token: '+r.inviteToken);this.inviteEmail='';});}
  changeRole(m:any,role:string){const org=this.orgs.active();if(org)this.orgs.updateMember(org.id,m.id,role).subscribe(()=>this.loadMembers(org.id));}
  remove(m:any){const org=this.orgs.active();if(org&&confirm('Remove '+m.user.displayName+' from this workspace?'))this.orgs.removeMember(org.id,m.id).subscribe(()=>this.loadMembers(org.id));}
  saveOrganization(){const org=this.orgs.active();if(org)this.orgs.update(org.id,this.orgForm).subscribe(r=>{this.saved.set('Changes saved');this.orgs.active.set({...org,...r});});}
}