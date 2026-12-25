import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
export interface Workspace {id:string;name:string;slug:string;role:string;timezone:string;description?:string;website?:string;industry?:string;size?:string;allowedEmailDomains?:string[];}
@Injectable({providedIn:'root'})
export class OrganizationsService {
  private http=inject(HttpClient); workspaces=signal<Workspace[]>([]); active=signal<Workspace|null>(null);
  load(){this.refresh();}
  refresh(activeId?:string){this.http.get<Workspace[]>('/api/organizations').subscribe(rows=>{this.workspaces.set(rows);if(activeId){const found=rows.find(r=>r.id===activeId);if(found)this.active.set(found);}else if((!this.active()||!rows.some(r=>r.id===this.active()?.id))&&rows.length)this.active.set(rows[0]);});}
  members(id:string){return this.http.get<any[]>(`/api/organizations/${id}/members`,{params:new HttpParams().set('limit','200')});}
  invitations(id:string){return this.http.get<any[]>(`/api/organizations/${id}/invitations`);}
  revokeInvitation(id:string,invitationId:string){return this.http.delete<any>(`/api/organizations/${id}/invitations/${invitationId}`);}
  acceptInvite(token:string){return this.http.post<any>(`/api/organizations/invitations/${encodeURIComponent(token)}/accept`,{});}
  create(payload:any){return this.http.post<Workspace>('/api/organizations',payload);}
  invite(id:string,payload:any){return this.http.post<any>(`/api/organizations/${id}/invitations`,payload);}
  update(id:string,payload:any){return this.http.patch<Workspace>(`/api/organizations/${id}`,payload);}
  updateMember(id:string,mid:string,role:string){return this.http.patch(`/api/organizations/${id}/members/${mid}`,{role});}
  removeMember(id:string,mid:string){return this.http.delete(`/api/organizations/${id}/members/${mid}`);}
  ssoConfig(id:string){return this.http.get<any>(`/api/organizations/${id}/sso`);}
  updateSso(id:string,payload:any){return this.http.put<any>(`/api/organizations/${id}/sso`,payload);}
  disableSso(id:string){return this.http.delete<any>(`/api/organizations/${id}/sso`);}
  auditJson(id:string,params:any={}){let p=new HttpParams();for(const [k,v] of Object.entries(params))if(v)p=p.set(k,String(v));return this.http.get<any>(`/api/organizations/${id}/audit-events`,{params:p});}
  exportAudit(id:string,format='csv'){return this.http.get<{filename:string;mimeType:string;content:string}>(`/api/organizations/${id}/audit-events`,{params:new HttpParams().set('format',format)});}
}
