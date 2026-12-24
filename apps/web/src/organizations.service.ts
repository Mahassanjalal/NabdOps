import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
export interface Workspace { id:string; name:string; slug:string; role:string; timezone:string; }
@Injectable({ providedIn:'root' })
export class OrganizationsService {
  private http=inject(HttpClient);
  workspaces=signal<Workspace[]>([]);
  active=signal<Workspace|null>(null);
  load(){this.http.get<Workspace[]>('/api/organizations').subscribe(rows=>{this.workspaces.set(rows);if(!this.active()&&rows.length)this.active.set(rows[0]);});}
  members(id:string){return this.http.get<any[]>(`/api/organizations/${id}/members`);}
  create(payload:any){return this.http.post<Workspace>('/api/organizations',payload);}
  invite(id:string,payload:any){return this.http.post<any>(`/api/organizations/${id}/invitations`,payload);}
  update(id:string,payload:any){return this.http.patch<Workspace>(`/api/organizations/${id}`,payload);}
  updateMember(id:string,memberId:string,role:string){return this.http.patch(`/api/organizations/${id}/members/${memberId}`,{role});}
  removeMember(id:string,memberId:string){return this.http.delete(`/api/organizations/${id}/members/${memberId}`);}
}