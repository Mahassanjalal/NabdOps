import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { OrganizationsService } from './organizations.service';
@Component({selector:'nabops-workspace',standalone:true,imports:[CommonModule,RouterLink,RouterOutlet,RouterLinkActive],templateUrl:'./workspace.component.html'})
export class WorkspaceComponent implements OnInit {
  orgs=inject(OrganizationsService); router=inject(Router); switcher=signal(false);
  primary=[{label:'Overview',path:'/workspace',icon:'◫'},{label:'Projects',path:'/workspace/projects',icon:'▦'},{label:'Delivery health',path:'/workspace/health',icon:'◉'},{label:'Team capacity',path:'/workspace/capacity',icon:'♧'}];
  manage=[{label:'Team & access',path:'/workspace/team',icon:'♙'},{label:'Integrations',path:'/workspace/integrations',icon:'⌘'},{label:'Reports',path:'/workspace/reports',icon:'▤'},{label:'Organization',path:'/workspace/organization',icon:'⚙'}];
  displayName=sessionStorage.getItem('nabops.displayName')||'Workspace admin';email=sessionStorage.getItem('nabops.email')||'';initials=this.displayName.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase();
  get pageTitle(){return [...this.primary,...this.manage].find(x=>x.path===this.router.url)?.label||'Workspace';}
  ngOnInit(){this.orgs.load();}
  selectOrg(org:any){this.orgs.active.set(org);this.switcher.set(false);}
  createWorkspace(){const name=prompt('Workspace name');if(!name)return;this.orgs.create({name}).subscribe(org=>{this.orgs.load();this.orgs.active.set(org);this.switcher.set(false);});}
  logout(){sessionStorage.clear();this.router.navigate(['/login']);}
}