import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private http = inject(HttpClient);
  suggestions(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/assistant/suggestions`); }
  ask(orgId: string, question: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/ask`, { question }); }
  actions(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/assistant/actions`); }
  approve(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/actions/${id}/approve`, {}); }
  reject(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/actions/${id}/reject`, {}); }
}
