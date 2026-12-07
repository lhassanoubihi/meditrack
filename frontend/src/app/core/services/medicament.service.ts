import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import {
  MedicamentListResponse,
  MedicamentPayload,
  MedicamentResponse
} from '../models/medicament.model';

@Injectable({
  providedIn: 'root'
})
export class MedicamentService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/medicaments`;

  list(params: {
    search?: string;
    lowStockOnly?: boolean;
    page?: number;
    limit?: number;
  } = {}): Observable<MedicamentListResponse> {
    let httpParams = new HttpParams();
    if (params.search && params.search.trim()) {
      httpParams = httpParams.set('search', params.search.trim());
    }
    if (params.lowStockOnly) {
      httpParams = httpParams.set('lowStockOnly', 'true');
    }
    if (params.page) {
      httpParams = httpParams.set('page', String(params.page));
    }
    if (params.limit) {
      httpParams = httpParams.set('limit', String(params.limit));
    }
    return this.http.get<MedicamentListResponse>(this.apiUrl, { params: httpParams });
  }

  create(payload: MedicamentPayload): Observable<MedicamentResponse> {
    return this.http.post<MedicamentResponse>(this.apiUrl, payload);
  }

  update(id: string, payload: Partial<MedicamentPayload>): Observable<MedicamentResponse> {
    return this.http.put<MedicamentResponse>(`${this.apiUrl}/${id}`, payload);
  }

  delete(id: string): Observable<MedicamentResponse> {
    return this.http.delete<MedicamentResponse>(`${this.apiUrl}/${id}`);
  }
}
