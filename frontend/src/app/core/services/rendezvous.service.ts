import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  ApiDoctorsResponse,
  ApiRendezVousListResponse,
  ApiRendezVousResponse,
  ApiSlotsResponse,
  CreateRendezVousPayload,
  RdvStatus
} from '../models/rendezvous.model';

@Injectable({
  providedIn: 'root'
})
export class RendezVousService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/rendezvous`;

  listDoctors(): Observable<ApiDoctorsResponse> {
    return this.http.get<ApiDoctorsResponse>(`${this.apiUrl}/doctors`);
  }

  getAvailableSlots(doctorId: string, date: string): Observable<ApiSlotsResponse> {
    const params = new HttpParams().set('doctorId', doctorId).set('date', date);
    return this.http.get<ApiSlotsResponse>(`${this.apiUrl}/slots`, { params });
  }

  createRendezVous(payload: CreateRendezVousPayload): Observable<ApiRendezVousResponse> {
    return this.http.post<ApiRendezVousResponse>(this.apiUrl, payload);
  }

  listRendezVous(filters?: {
    status?: string;
    date?: string;
    page?: number;
    limit?: number;
  }): Observable<ApiRendezVousListResponse> {
    let params = new HttpParams();
    if (filters?.status) params = params.set('status', filters.status);
    if (filters?.date) params = params.set('date', filters.date);
    if (filters?.page) params = params.set('page', String(filters.page));
    if (filters?.limit) params = params.set('limit', String(filters.limit));

    return this.http.get<ApiRendezVousListResponse>(this.apiUrl, { params });
  }

  updateStatus(id: string, status: RdvStatus, note?: string): Observable<ApiRendezVousResponse> {
    return this.http.patch<ApiRendezVousResponse>(`${this.apiUrl}/${id}/statut`, {
      status,
      note
    });
  }
}
