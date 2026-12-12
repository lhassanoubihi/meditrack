import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  DashboardStatsResponse,
  SpecialtyStatsResponse
} from '../models/stats.model';

@Injectable({
  providedIn: 'root'
})
export class StatsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/stats`;

  getDashboard(params?: {
    date?: string;
    doctorId?: string;
  }): Observable<DashboardStatsResponse> {
    let httpParams = new HttpParams();
    if (params?.date) {
      httpParams = httpParams.set('date', params.date);
    }
    if (params?.doctorId) {
      httpParams = httpParams.set('doctorId', params.doctorId);
    }
    return this.http.get<DashboardStatsResponse>(`${this.apiUrl}/dashboard`, {
      params: httpParams
    });
  }

  getSpecialtyStats(params?: {
    from?: string;
    to?: string;
  }): Observable<SpecialtyStatsResponse> {
    let httpParams = new HttpParams();
    if (params?.from && params.from.trim()) {
      httpParams = httpParams.set('from', params.from.trim());
    }
    if (params?.to && params.to.trim()) {
      httpParams = httpParams.set('to', params.to.trim());
    }
    return this.http.get<SpecialtyStatsResponse>(`${this.apiUrl}/specialites`, {
      params: httpParams
    });
  }
}
