import { Component, OnInit, inject, signal, effect } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { OrganizationsService } from '../../core/services/organizations.service';
import { ProjectsService } from '../../core/services/projects.service';
import { I18nService } from '../../core/i18n/i18n.service';
@Component({selector:'signeva-projects-page',standalone:true,imports:[CommonModule,FormsModule],templateUrl:'./projects-page.component.html'})
export class ProjectsPageComponent implements OnInit {
 orgs=inject(OrganizationsService);api=inject(ProjectsService);i18n=inject(I18nService);projects=signal<any[]>([]);loading=signal(false);modal=signal(false);selected=signal<any|null>(null);error=signal('');
 search='';statusFilter='ALL';form:any={name:'',description:'',priority:'MEDIUM',status:'PLANNING',startDate:'',targetDate:''};milestoneForm:any={name:'',description:'',dueDate:''};
 private sync=effect(()=>{const org=this.orgs.active();if(org)this.load(org.id);});
 ngOnInit(){if(!this.orgs.active())this.orgs.load();}
 load(id:string){this.loading.set(true);this.api.list(id).subscribe({next:r=>{this.projects.set(r);this.loading.set(false);},error:e=>{this.error.set(e.error?.message||'Unable to load projects');this.loading.set(false);}});}
 filtered(){return this.projects().filter(p=>(this.statusFilter==='ALL'||p.status===this.statusFilter)&&(p.name+' '+p.key+' '+(p.owner?.displayName||'')).toLowerCase().includes(this.search.toLowerCase()));}
 openCreate(){this.form={name:'',description:'',priority:'MEDIUM',status:'PLANNING',startDate:'',targetDate:''};this.selected.set(null);this.modal.set(true);}
 create(){const org=this.orgs.active();if(org)this.api.create(org.id,{...this.form,startDate:this.form.startDate||undefined,targetDate:this.form.targetDate||undefined}).subscribe({next:()=>{this.modal.set(false);this.load(org.id);},error:e=>this.error.set(e.error?.message||'Could not create project')});}
 openProject(p:any){const org=this.orgs.active();if(org)this.api.get(org.id,p.id).subscribe(x=>this.selected.set(x));}
 closeDetail(){this.selected.set(null);}
 addMilestone(){const org=this.orgs.active(),p=this.selected();if(org&&p&&this.milestoneForm.name)this.api.addMilestone(org.id,p.id,{...this.milestoneForm,dueDate:this.milestoneForm.dueDate||undefined}).subscribe(()=>{this.milestoneForm={name:'',description:'',dueDate:''};this.openProject(p);this.load(org.id);});}
 milestoneStatus(p:any,m:any,status:string){const org=this.orgs.active();if(!org)return;const before=m.status;this.selected.update(sel=>sel&&sel.id===p.id?{...sel,milestones:(sel.milestones||[]).map((x:any)=>x.id===m.id?{...x,status}:x)}:sel);this.api.updateMilestone(org.id,p.id,m.id,{status}).subscribe({next:()=>this.openProject(p),error:e=>{this.error.set(e.error?.message||'Could not update milestone');this.selected.update(sel=>sel&&sel.id===p.id?{...sel,milestones:(sel.milestones||[]).map((x:any)=>x.id===m.id?{...x,status:before}:x)}:sel);}});}
 updateStatus(p:any,status:string){const org=this.orgs.active();if(!org)return;const before=p.status;this.projects.update(rows=>rows.map(x=>x.id===p.id?{...x,status}:x));this.selected.update(sel=>sel&&sel.id===p.id?{...sel,status}:sel);this.api.update(org.id,p.id,{status}).subscribe({next:()=>this.load(org.id),error:e=>{this.projects.update(rows=>rows.map(x=>x.id===p.id?{...x,status:before}:x));this.selected.update(sel=>sel&&sel.id===p.id?{...sel,status:before}:sel);this.error.set(e.error?.message||'Could not update project status');}});}
 archive(p:any){const org=this.orgs.active();if(org&&confirm('Archive '+p.name+'?'))this.api.archive(org.id,p.id).subscribe(()=>{this.selected.set(null);this.load(org.id);});}
 get activeCount(){return this.projects().filter(p=>['ACTIVE','PLANNING'].includes(p.status)).length;}
 get riskCount(){return this.projects().filter(p=>['AT_RISK','BLOCKED'].includes(p.status)).length;}
}