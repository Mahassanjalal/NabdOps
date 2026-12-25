import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class AssistantService {
  private http = inject(HttpClient);
  suggestions(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/assistant/suggestions`); }
  ask(orgId: string, question: string, conversationId?: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/ask`, { question, conversationId }); }
  conversations(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/assistant/conversations`); }
  conversation(orgId: string, id: string) { return this.http.get<any>(`/api/organizations/${orgId}/assistant/conversations/${id}`); }
  createConversation(orgId: string, title?: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/conversations`, { title }); }
  deleteConversation(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/assistant/conversations/${id}`); }
  actions(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/assistant/actions`); }
  approve(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/actions/${id}/approve`, {}); }
  reject(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/actions/${id}/reject`, {}); }
  undo(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/actions/${id}/undo`, {}); }
  evaluate(orgId: string) { return this.http.post<any>(`/api/organizations/${orgId}/assistant/evaluate`, {}); }
}
