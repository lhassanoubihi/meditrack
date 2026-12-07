import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  CreateOrdonnancePayload,
  OrdonnanceListResponse,
  OrdonnanceResponse,
  OrdonnanceStatus
} from '../models/ordonnance.model';

@Injectable({
  providedIn: 'root'
})
export class OrdonnanceService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/ordonnances`;

  create(payload: CreateOrdonnancePayload): Observable<OrdonnanceResponse> {
    return this.http.post<OrdonnanceResponse>(this.apiUrl, payload);
  }

  list(params?: {
    patientId?: string;
    consultationId?: string;
    doctorId?: string;
    status?: OrdonnanceStatus | '';
    search?: string;
    page?: number;
    limit?: number;
  }): Observable<OrdonnanceListResponse> {
    let httpParams = new HttpParams();
    if (params?.patientId) httpParams = httpParams.set('patientId', params.patientId);
    if (params?.consultationId) {
      httpParams = httpParams.set('consultationId', params.consultationId);
    }
    if (params?.doctorId) httpParams = httpParams.set('doctorId', params.doctorId);
    if (params?.status) httpParams = httpParams.set('status', params.status);
    if (params?.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params?.page) httpParams = httpParams.set('page', String(params.page));
    if (params?.limit) httpParams = httpParams.set('limit', String(params.limit));

    return this.http.get<OrdonnanceListResponse>(this.apiUrl, { params: httpParams });
  }

  getById(id: string): Observable<OrdonnanceResponse> {
    return this.http.get<OrdonnanceResponse>(`${this.apiUrl}/${id}`);
  }

  updateStatus(
    id: string,
    status: 'validee' | 'delivree',
    note?: string
  ): Observable<OrdonnanceResponse> {
    return this.http.patch<OrdonnanceResponse>(`${this.apiUrl}/${id}/statut`, {
      status,
      note
    });
  }

  downloadPdf(id: string, inline = false): Observable<Blob> {
    let httpParams = new HttpParams();
    if (inline) {
      httpParams = httpParams.set('inline', 'true');
    }
    return this.http.get(`${this.apiUrl}/${id}/pdf`, {
      params: httpParams,
      responseType: 'blob'
    });
  }

  savePdfBlob(blob: Blob, filename: string): void {
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(objectUrl);
  }
}
