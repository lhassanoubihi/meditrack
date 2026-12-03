import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  DisponibiliteListResponse,
  DisponibilitePayload,
  DisponibiliteResponse
} from '../models/disponibilite.model';

@Injectable({
  providedIn: 'root'
})
export class DisponibiliteService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/disponibilites`;

  list(params: { doctorId?: string; includeInactive?: boolean } = {}): Observable<DisponibiliteListResponse> {
    let httpParams = new HttpParams();
    if (params.doctorId) {
      httpParams = httpParams.set('doctorId', params.doctorId);
    }
    if (params.includeInactive !== undefined) {
      httpParams = httpParams.set('includeInactive', String(params.includeInactive));
    }
    return this.http.get<DisponibiliteListResponse>(this.apiUrl, { params: httpParams });
  }

  create(payload: DisponibilitePayload): Observable<DisponibiliteResponse> {
    return this.http.post<DisponibiliteResponse>(this.apiUrl, payload);
  }

  update(id: string, payload: Partial<DisponibilitePayload>): Observable<DisponibiliteResponse> {
    return this.http.put<DisponibiliteResponse>(`${this.apiUrl}/${id}`, payload);
  }

  delete(id: string): Observable<DisponibiliteResponse> {
    return this.http.delete<DisponibiliteResponse>(`${this.apiUrl}/${id}`);
  }
}
