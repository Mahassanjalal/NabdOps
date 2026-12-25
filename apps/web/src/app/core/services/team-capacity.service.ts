import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
@Injectable({ providedIn: 'root' })
export class TeamCapacityService {
  private http = inject(HttpClient);
  overview(orgId: string, from = '', weeks = 6) {
    let params = new HttpParams().set('weeks', String(weeks));
    if (from) params = params.set('from', from);
    return this.http.get<any>(`/api/organizations/${orgId}/capacity`, { params });
  }
  saveProfile(orgId: string, membershipId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/members/${membershipId}/profile`, payload);
  }
  createAllocation(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/allocations`, payload);
  }
  updateAllocation(orgId: string, id: string, payload: any) {
    return this.http.patch<any>(`/api/organizations/${orgId}/capacity/allocations/${id}`, payload);
  }
  removeAllocation(orgId: string, id: string) {
    return this.http.delete<any>(`/api/organizations/${orgId}/capacity/allocations/${id}`);
  }
  listPto(orgId: string, from = '', to = '') {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<any[]>(`/api/organizations/${orgId}/capacity/pto`, { params });
  }
  createPto(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/pto`, payload);
  }
  updatePto(orgId: string, id: string, payload: any) {
    return this.http.patch<any>(`/api/organizations/${orgId}/capacity/pto/${id}`, payload);
  }
  removePto(orgId: string, id: string) {
    return this.http.delete<any>(`/api/organizations/${orgId}/capacity/pto/${id}`);
  }
  whatIf(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/what-if`, payload);
  }
  askWhatIf(orgId: string, question: string) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/what-if/ask`, { question });
  }
  holidays(orgId: string) {
    return this.http.get<any[]>(`/api/organizations/${orgId}/capacity/holidays`);
  }
  createHoliday(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/holidays`, payload);
  }
  removeHoliday(orgId: string, id: string) {
    return this.http.delete<any>(`/api/organizations/${orgId}/capacity/holidays/${id}`);
  }
  importHolidays(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/holidays/import`, payload);
  }
  balancing(orgId: string) {
    return this.http.get<any>(`/api/organizations/${orgId}/capacity/balancing`);
  }
  sprints(orgId: string, from = '', to = '') {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<any>(`/api/organizations/${orgId}/capacity/sprints`, { params });
  }
  createSprint(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/sprints`, payload);
  }
  updateSprint(orgId: string, id: string, payload: any) {
    return this.http.patch<any>(`/api/organizations/${orgId}/capacity/sprints/${id}`, payload);
  }
  removeSprint(orgId: string, id: string) {
    return this.http.delete<any>(`/api/organizations/${orgId}/capacity/sprints/${id}`);
  }
  setSprintCommitment(orgId: string, sprintId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/sprints/${sprintId}/commitments`, payload);
  }
  allocationRequests(orgId: string) {
    return this.http.get<any[]>(`/api/organizations/${orgId}/capacity/allocation-requests`);
  }
  createAllocationRequest(orgId: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/allocation-requests`, payload);
  }
  decideAllocationRequest(orgId: string, id: string, payload: any) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/allocation-requests/${id}/decision`, payload);
  }
  cancelAllocationRequest(orgId: string, id: string) {
    return this.http.post<any>(`/api/organizations/${orgId}/capacity/allocation-requests/${id}/cancel`, {});
  }
}
