import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class DeliveryHealthService {
  private http = inject(HttpClient);
  overview(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/delivery-health`); }
  anomalies(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/delivery-health/anomalies`); }
  anomalySettings(orgId: string) { return this.http.get<any>(`/api/organizations/${orgId}/delivery-health/anomaly-settings`); }
  updateAnomalySettings(orgId: string, body: any) { return this.http.patch<any>(`/api/organizations/${orgId}/delivery-health/anomaly-settings`, body); }
  snoozeAnomaly(orgId: string, body: any) { return this.http.post<any>(`/api/organizations/${orgId}/delivery-health/anomalies/snooze`, body); }
  unsnoozeAnomaly(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/delivery-health/anomalies/snoozes/${id}`); }
  createEscalation(orgId: string, body: any) { return this.http.post<any>(`/api/organizations/${orgId}/delivery-health/escalations`, body); }
  updateEscalation(orgId: string, id: string, body: any) { return this.http.patch<any>(`/api/organizations/${orgId}/delivery-health/escalations/${id}`, body); }
  addDependency(orgId: string, body: any) { return this.http.post<any>(`/api/organizations/${orgId}/delivery-health/dependencies`, body); }
  removeDependency(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/delivery-health/dependencies/${id}`); }
  mitigations(orgId: string) { return this.http.get<any[]>(`/api/organizations/${orgId}/delivery-health/mitigations`,{params:new HttpParams().set('limit','200')}); }
  createMitigation(orgId: string, body: any) { return this.http.post<any>(`/api/organizations/${orgId}/delivery-health/mitigations`, body); }
  updateMitigation(orgId: string, id: string, body: any) { return this.http.patch<any>(`/api/organizations/${orgId}/delivery-health/mitigations/${id}`, body); }
  removeMitigation(orgId: string, id: string) { return this.http.delete<any>(`/api/organizations/${orgId}/delivery-health/mitigations/${id}`); }
}
