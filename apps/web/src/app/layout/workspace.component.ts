import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink, RouterOutlet, RouterLinkActive } from '@angular/router';
import { OrganizationsService } from '../core/services/organizations.service';
import { AuthSessionService } from '../core/auth/auth-session.service';
import { I18nService } from '../core/i18n/i18n.service';
@Component({selector:'signeva-workspace',standalone:true,imports:[CommonModule,RouterLink,RouterOutlet,RouterLinkActive],templateUrl:'./workspace.component.html'})
export class WorkspaceComponent implements OnInit {
  orgs=inject(OrganizationsService); router=inject(Router); i18n=inject(I18nService); session=inject(AuthSessionService); switcher=signal(false); mobileNav=signal(false); dark=signal<boolean>(typeof localStorage !== 'undefined' && localStorage.getItem('signeva.theme') === 'dark');
  primary=[{key:'overview',path:'/workspace',icon:'◫'},{key:'projects',path:'/workspace/projects',icon:'▦'},{key:'health',path:'/workspace/health',icon:'◉'},{key:'capacity',path:'/workspace/capacity',icon:'♧'},{key:'assistant',path:'/workspace/assistant',icon:'✦'}];
  manage=[{key:'team',path:'/workspace/team',icon:'♙'},{key:'integrations',path:'/workspace/integrations',icon:'⌘'},{key:'reports',path:'/workspace/reports',icon:'▤'},{key:'organization',path:'/workspace/organization',icon:'⚙'}];
  get displayName(){return this.session.user()?.displayName||'Workspace admin';}
  get email(){return this.session.user()?.email||'';}
  get initials(){return this.displayName.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase();}
  get pageTitle(){const item=[...this.primary,...this.manage].find(x=>this.router.url===x.path||this.router.url.startsWith(x.path+'/'));return item?this.i18n.t('nav.'+item.key):this.i18n.t('nav.workspace');}
  ngOnInit(){this.orgs.load(); this.applyTheme();}
  toggleTheme(){this.dark.set(!this.dark()); if(typeof localStorage!=='undefined') localStorage.setItem('signeva.theme', this.dark()?'dark':'light'); this.applyTheme();}
  private applyTheme(){ if(typeof document!=='undefined'){ document.documentElement.classList.toggle('dark', this.dark()); } }
  selectOrg(org:any){this.orgs.active.set(org);this.switcher.set(false);}
  createWorkspace(){const name=prompt('Workspace name');if(!name)return;this.orgs.create({name}).subscribe(org=>{this.orgs.load();this.orgs.active.set(org);this.switcher.set(false);});}
  logout(){this.session.logout().subscribe({next:()=>this.finishLogout(),error:()=>this.finishLogout()});}
  private finishLogout(){this.session.clear();this.router.navigate(['/login']);}
}
