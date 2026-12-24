import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Injectable({providedIn:'root'})
export class ProjectsService {
  private http=inject(HttpClient);
  list(orgId:string){return this.http.get<any[]>(`/api/organizations/${orgId}/projects`);}
  create(orgId:string,payload:any){return this.http.post<any>(`/api/organizations/${orgId}/projects`,payload);}
  update(orgId:string,id:string,payload:any){return this.http.patch<any>(`/api/organizations/${orgId}/projects/${id}`,payload);}
  archive(orgId:string,id:string){return this.http.post<any>(`/api/organizations/${orgId}/projects/${id}/archive`,{});}
}