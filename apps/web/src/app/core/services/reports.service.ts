import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class ReportsService {
  private http = inject(HttpClient);
  executive(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/reports/executive`); }
  exportReport(orgId: string, type: string) {
    return this.http.get<{ filename: string; mimeType: string; content: string }>(`/api/organizations/${orgId}/reports/export`, { params: new HttpParams().set('type', type) });
  }
  snapshots(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/reports/snapshots`); }
  createSnapshot(orgId: string, reportType: string, force = false) { return this.http.post<any>(`/api/organizations/${orgId}/reports/snapshots`, { reportType, force }); }
  snapshotFile(orgId: string, id: string) { return this.http.get<{ filename: string; mimeType: string; content: string }>(`/api/organizations/${orgId}/reports/snapshots/${id}/file`); }
  views(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/reports/views`); }
  createView(orgId: string, payload: any) { return this.http.post<any>(`/api/organizations/${orgId}/reports/views`, payload); }
  updateView(orgId: string, id: string, payload: any) { return this.http.patch<any>(`/api/organizations/${orgId}/reports/views/${id}`, payload); }
  removeView(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/reports/views/${id}`); }
  schedules(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/reports/schedules`); }
  createSchedule(orgId: string, payload: any) { return this.http.post<any>(`/api/organizations/${orgId}/reports/schedules`, payload); }
  updateSchedule(orgId: string, id: string, payload: any) { return this.http.patch<any>(`/api/organizations/${orgId}/reports/schedules/${id}`, payload); }
  removeSchedule(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/reports/schedules/${id}`); }
  runSchedule(orgId: string, id: string) { return this.http.post<any>(`/api/organizations/${orgId}/reports/schedules/${id}/run`, {}); }
  generateStatusDraft(orgId: string, payload: any) { return this.http.post<any>(`/api/organizations/${orgId}/reports/status-drafts/generate`, payload); }
  statusDrafts(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/reports/status-drafts`); }
  createStatusDraft(orgId: string, payload: any) { return this.http.post<any>(`/api/organizations/${orgId}/reports/status-drafts`, payload); }
  updateStatusDraft(orgId: string, id: string, payload: any) { return this.http.patch<any>(`/api/organizations/${orgId}/reports/status-drafts/${id}`, payload); }
  removeStatusDraft(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/reports/status-drafts/${id}`); }
  shares(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/reports/shares`); }
  createShare(orgId: string, payload: any) { return this.http.post<any>(`/api/organizations/${orgId}/reports/shares`, payload); }
  revokeShare(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/reports/shares/${id}`); }
  publicShare(token: string) { return this.http.get<any>(`/api/share/${token}`); }
}
