import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
@Injectable({providedIn:'root'})
export class IntegrationsService {
 private http=inject(HttpClient);
 list(org:string){return this.http.get<any[]>(`/api/organizations/${org}/integrations`);}
 create(org:string,data:any){return this.http.post<any>(`/api/organizations/${org}/integrations`,data);}
 test(org:string,id:string){return this.http.post<any>(`/api/organizations/${org}/integrations/${id}/test`,{});}
 sync(org:string,id:string){return this.http.post<any>(`/api/organizations/${org}/integrations/${id}/sync`,{});}
 update(org:string,id:string,data:any){return this.http.patch<any>(`/api/organizations/${org}/integrations/${id}`,data);}
 oauthStart(org:string,provider:string,baseUrl?:string){return this.http.post<any>(`/api/organizations/${org}/integrations/oauth/${provider}/start`,{baseUrl});}
 autoCreateProjects(org:string){return this.http.post<any>(`/api/organizations/${org}/integrations/auto-create-projects`,{});}
 remove(org:string,id:string){return this.http.delete<any>(`/api/organizations/${org}/integrations/${id}`);}
 workItems(org:string,id:string,search='',status=''){let p=new HttpParams().set('limit','200');if(search)p=p.set('search',search);if(status)p=p.set('status',status);return this.http.get<any[]>(`/api/organizations/${org}/integrations/${id}/work-items`,{params:p});}
 runs(org:string,id:string){return this.http.get<any[]>(`/api/organizations/${org}/integrations/${id}/runs`);}
}