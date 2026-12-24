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
}
