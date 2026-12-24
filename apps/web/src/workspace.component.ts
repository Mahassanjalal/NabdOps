import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, RouterOutlet, Router } from '@angular/router';
import { OrganizationsService } from './organizations.service';
@Component({ selector:'nabops-workspace', standalone:true, imports:[CommonModule,RouterLink,RouterOutlet], template: `
<div class="min-h-screen bg-[#f6f8fb] text-slate-900">
  <aside class="fixed inset-y-0 left-0 z-30 hidden w-[250px] flex-col border-r border-slate-200 bg-white lg:flex">
    <div class="flex h-[76px] items-center gap-3 border-b border-slate-100 px-6"><div class="grid h-9 w-9 place-items-center rounded-xl bg-indigo-600 text-lg font-black text-white">N</div><div><div class="text-lg font-bold tracking-tight">NabdOps</div><div class="text-[10px] font-semibold uppercase tracking-[.18em] text-slate-400">Delivery intelligence</div></div></div>
    <div class="px-4 pt-5"><button (click)="switcher.set(!switcher())" class="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50"><div class="min-w-0"><div class="truncate text-xs text-slate-400">WORKSPACE</div><div class="truncate text-sm font-semibold">{{orgs.active()?.name || 'Select workspace'}}</div></div><span class="text-slate-400">⌄</span></button>
      <div *ngIf="switcher()" class="mt-2 rounded-xl border bg-white p-2 shadow-lg">@for (org of orgs.workspaces(); track org.id) {<button (click)="selectOrg(org)" class="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-50">{{org.name}}</button>}<button (click)="createWorkspace()" class="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-indigo-600 hover:bg-indigo-50">+ Create workspace</button></div>
    </div>
    <nav class="mt-7 flex-1 space-y-1 px-3">
      <div class="px-3 pb-2 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Workspace</div>
      @for (item of primary; track item.path) {<a [routerLink]="item.path" routerLinkActive="bg-indigo-50 text-indigo-700" [routerLinkActiveOptions]="{exact:item.path==='/workspace'}" class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"><span class="w-5 text-center">{{item.icon}}</span>{{item.label}}</a>}
      <div class="px-3 pb-2 pt-7 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Manage</div>
      @for (item of manage; track item.path) {<a [routerLink]="item.path" routerLinkActive="bg-indigo-50 text-indigo-700" class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50"><span class="w-5 text-center">{{item.icon}}</span>{{item.label}}</a>}
    </nav>
    <div class="border-t border-slate-100 p-4"><div class="flex items-center gap-3"><div class="grid h-9 w-9 place-items-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">{{initials}}</div><div class="min-w-0 flex-1"><div class="truncate text-sm font-semibold">{{displayName}}</div><div class="truncate text-xs text-slate-400">{{email}}</div></div><button title="Sign out" (click)="logout()" class="rounded-lg p-2 text-slate-400 hover:bg-slate-100">↗</button></div></div>
  </aside>
  <div class="lg:pl-[250px]"><header class="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur md:px-8"><div><div class="text-xs text-slate-400">NabdOps / {{pageTitle}}</div><div class="text-sm font-semibold">{{orgs.active()?.name || 'Your workspace'}}</div></div><div class="flex items-center gap-3"><span class="hidden rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 sm:inline-flex">● All systems operational</span><button (click)="logout()" class="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium hover:bg-slate-50">Sign out</button></div></header>
  <main class="mx-auto max-w-[1440px] p-5 md:p-8"><router-outlet /></main></div>
</div>` })
export class WorkspaceComponent implements OnInit {
  orgs=inject(OrganizationsService); router=inject(Router); switcher=signal(false);
  primary=[{label:'Overview',path:'/workspace',icon:'◫'},{label:'Projects',path:'/workspace/projects',icon:'▦'},{label:'Delivery health',path:'/workspace/health',icon:'◉'},{label:'Team capacity',path:'/workspace/capacity',icon:'♧'}];
  manage=[{label:'Team & access',path:'/workspace/team',icon:'♙'},{label:'Integrations',path:'/workspace/integrations',icon:'⌘'},{label:'Reports',path:'/workspace/reports',icon:'▤'},{label:'Organization',path:'/workspace/organization',icon:'⚙'}];
  displayName=sessionStorage.getItem('nabops.displayName')||'Workspace admin'; email=sessionStorage.getItem('nabops.email')||'';
  initials=this.displayName.split(' ').map(x=>x[0]).slice(0,2).join('').toUpperCase();
  get pageTitle(){const path=this.router.url;return [...this.primary,...this.manage].find(x=>x.path===path)?.label||'Workspace';}
  ngOnInit(){this.orgs.load();}
  selectOrg(org:any){this.orgs.active.set(org);this.switcher.set(false);}
  createWorkspace(){const name=prompt('Workspace name');if(!name)return;this.orgs.create({name}).subscribe(org=>{this.orgs.load();this.orgs.active.set(org);this.switcher.set(false);});}
  logout(){sessionStorage.clear();this.router.navigate(['/login']);}
}