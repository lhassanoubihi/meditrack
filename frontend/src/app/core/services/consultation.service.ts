import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  ConsultationListResponse,
  ConsultationResponse,
  CreateConsultationPayload,
  PatientConsultationsResponse,
  UpdateConsultationPayload
} from '../models/consultation.model';

@Injectable({
  providedIn: 'root'
})
export class ConsultationService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/consultations`;

  createConsultation(payload: CreateConsultationPayload): Observable<ConsultationResponse> {
    return this.http.post<ConsultationResponse>(this.apiUrl, payload);
  }

  listConsultations(params?: {
    patientId?: string;
    doctorId?: string;
    rendezVousId?: string;
    search?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }): Observable<ConsultationListResponse> {
    let httpParams = new HttpParams();
    if (params?.patientId) httpParams = httpParams.set('patientId', params.patientId);
    if (params?.doctorId) httpParams = httpParams.set('doctorId', params.doctorId);
    if (params?.rendezVousId) httpParams = httpParams.set('rendezVousId', params.rendezVousId);
    if (params?.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.from) httpParams = httpParams.set('from', params.from);
    if (params?.to) httpParams = httpParams.set('to', params.to);
    if (params?.page) httpParams = httpParams.set('page', String(params.page));
    if (params?.limit) httpParams = httpParams.set('limit', String(params.limit));

    return this.http.get<ConsultationListResponse>(this.apiUrl, { params: httpParams });
  }

  getConsultationById(id: string): Observable<ConsultationResponse> {
    return this.http.get<ConsultationResponse>(`${this.apiUrl}/${id}`);
  }

  updateConsultation(
    id: string,
    payload: UpdateConsultationPayload
  ): Observable<ConsultationResponse> {
    return this.http.put<ConsultationResponse>(`${this.apiUrl}/${id}`, payload);
  }

  getPatientConsultations(
    patientId: string,
    params?: {
      sortOrder?: 'asc' | 'desc';
      search?: string;
      from?: string;
      to?: string;
      page?: number;
      limit?: number;
    }
  ): Observable<PatientConsultationsResponse> {
    let httpParams = new HttpParams();
    if (params?.sortOrder) httpParams = httpParams.set('sortOrder', params.sortOrder);
    if (params?.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.from) httpParams = httpParams.set('from', params.from);
    if (params?.to) httpParams = httpParams.set('to', params.to);
    if (params?.page) httpParams = httpParams.set('page', String(params.page));
    if (params?.limit) httpParams = httpParams.set('limit', String(params.limit));

    return this.http.get<PatientConsultationsResponse>(
      `${environment.apiUrl}/patients/${patientId}/consultations`,
      { params: httpParams }
    );
  }
}
