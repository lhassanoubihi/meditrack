import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';

import { Consultation } from '../../../core/models/consultation.model';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultationService } from '../../../core/services/consultation.service';

@Component({
  selector: 'app-consultation-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule
  ],
  template: `
    <mat-card class="list-card">
      <div class="header-row">
        <div>
          <h2 class="page-title">
            <mat-icon color="primary">description</mat-icon>
            Consultations médicales
          </h2>
          <p class="page-subtitle">
            Consultez les comptes-rendus cliniques, diagnostics et constantes vitales enregistrés.
          </p>
        </div>

        <a
          *ngIf="canCreate"
          mat-raised-button
          color="primary"
          routerLink="/consultations/new"
        >
          <mat-icon>post_add</mat-icon>
          Nouvelle consultation
        </a>
      </div>

      <div class="filters-row">
        <mat-form-field appearance="outline" class="search-field">
          <mat-label>Rechercher (diagnostic, symptômes, motif...)</mat-label>
          <input
            matInput
            [(ngModel)]="searchTerm"
            (keyup.enter)="onSearch()"
            placeholder="Ex: Bronchite, Hypertension..."
          />
          <button
            *ngIf="searchTerm"
            matSuffix
            mat-icon-button
            type="button"
            (click)="clearSearch()"
            aria-label="Effacer"
          >
            <mat-icon>close</mat-icon>
          </button>
        </mat-form-field>

        <button mat-stroked-button color="primary" type="button" (click)="onSearch()">
          <mat-icon>search</mat-icon>
          Rechercher
        </button>
      </div>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="36"></mat-spinner>
        <span>Chargement des consultations...</span>
      </div>

      <div *ngIf="!loading && consultations.length === 0" class="empty-state">
        <mat-icon>assignment</mat-icon>
        <p>Aucune consultation trouvée.</p>
      </div>

      <div *ngIf="!loading && consultations.length > 0" class="table-wrapper">
        <table mat-table [dataSource]="consultations" class="consult-table">
          <ng-container matColumnDef="date">
            <th mat-header-cell *matHeaderCellDef>Date</th>
            <td mat-cell *matCellDef="let c">
              <strong>{{ c.consultationDate | date: 'dd/MM/yyyy' }}</strong>
            </td>
          </ng-container>

          <ng-container matColumnDef="patient">
            <th mat-header-cell *matHeaderCellDef>Patient</th>
            <td mat-cell *matCellDef="let c">{{ getPatientLabel(c) }}</td>
          </ng-container>

          <ng-container matColumnDef="diagnosis">
            <th mat-header-cell *matHeaderCellDef>Diagnostic</th>
            <td mat-cell *matCellDef="let c">
              <div class="diag-title">{{ c.diagnosis }}</div>
              <div class="diag-sub" *ngIf="c.motif">{{ c.motif }}</div>
            </td>
          </ng-container>

          <ng-container matColumnDef="rdv">
            <th mat-header-cell *matHeaderCellDef>Rendez-vous</th>
            <td mat-cell *matCellDef="let c">
              <span *ngIf="getRdvLabel(c); else walkIn" class="rdv-pill">
                {{ getRdvLabel(c) }}
              </span>
              <ng-template #walkIn>
                <span class="walkin-pill">Sans RDV</span>
              </ng-template>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef>Actions</th>
            <td mat-cell *matCellDef="let c" class="actions-cell">
              <button mat-stroked-button type="button" (click)="togglePreview(c)">
                <mat-icon>{{ selectedConsultation?._id === c._id ? 'visibility_off' : 'visibility' }}</mat-icon>
                Détail
              </button>
              <a
                *ngIf="canCreate"
                mat-button
                color="primary"
                [routerLink]="['/consultations', c._id, 'edit']"
              >
                <mat-icon>edit</mat-icon>
                Modifier
              </a>
              <a
                *ngIf="canCreate"
                mat-button
                color="accent"
                [routerLink]="['/ordonnances/new']"
                [queryParams]="{ consultationId: c._id }"
              >
                <mat-icon>medication</mat-icon>
                Ordonnance
              </a>
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
        </table>
      </div>

      <mat-card *ngIf="selectedConsultation" class="detail-panel">
        <div class="detail-header">
          <div>
            <h3>{{ selectedConsultation.diagnosis }}</h3>
            <span class="detail-meta">
              {{ getPatientLabel(selectedConsultation) }} ·
              {{ selectedConsultation.consultationDate | date: 'dd/MM/yyyy HH:mm' }}
            </span>
          </div>
          <button mat-icon-button type="button" (click)="selectedConsultation = null" aria-label="Fermer">
            <mat-icon>close</mat-icon>
          </button>
        </div>

        <div class="detail-grid">
          <div>
            <strong>Symptômes</strong>
            <p>{{ selectedConsultation.symptoms }}</p>
          </div>
          <div>
            <strong>Compte-rendu clinique</strong>
            <p>{{ selectedConsultation.clinicalReport }}</p>
          </div>
          <div *ngIf="selectedConsultation.recommendations">
            <strong>Recommandations</strong>
            <p>{{ selectedConsultation.recommendations }}</p>
          </div>
          <div *ngIf="hasVitals(selectedConsultation)">
            <strong>Constantes vitales</strong>
            <p class="vitals-line">
              <span *ngIf="selectedConsultation.vitalSigns?.bloodPressure">
                TA : {{ selectedConsultation.vitalSigns?.bloodPressure }} mmHg
              </span>
              <span *ngIf="selectedConsultation.vitalSigns?.heartRate">
                · FC : {{ selectedConsultation.vitalSigns?.heartRate }} bpm
              </span>
              <span *ngIf="selectedConsultation.vitalSigns?.temperature">
                · T° : {{ selectedConsultation.vitalSigns?.temperature }} °C
              </span>
              <span *ngIf="selectedConsultation.vitalSigns?.weight">
                · Poids : {{ selectedConsultation.vitalSigns?.weight }} kg
              </span>
              <span *ngIf="selectedConsultation.vitalSigns?.height">
                · Taille : {{ selectedConsultation.vitalSigns?.height }} cm
              </span>
            </p>
          </div>
        </div>
      </mat-card>

      <mat-paginator
        [length]="total"
        [pageIndex]="page - 1"
        [pageSize]="limit"
        [pageSizeOptions]="[5, 10, 25]"
        (page)="onPageChange($event)"
      ></mat-paginator>
    </mat-card>
  `,
  styles: [`
    .list-card {
      padding: 1.5rem;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .page-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .page-subtitle {
      margin: 0.25rem 0 0;
      color: #627d98;
      font-size: 0.92rem;
    }
    .filters-row {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      align-items: center;
      margin-bottom: 1rem;
    }
    .search-field {
      min-width: 280px;
      flex: 1;
      max-width: 460px;
    }
    .loading-box,
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem;
      color: #627d98;
    }
    .table-wrapper {
      overflow-x: auto;
    }
    .consult-table {
      width: 100%;
    }
    .diag-title {
      font-weight: 600;
      color: #102a43;
    }
    .diag-sub {
      font-size: 0.82rem;
      color: #627d98;
    }
    .rdv-pill {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      background: #e3f2fd;
      color: #1565c0;
    }
    .walkin-pill {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.78rem;
      background: #eceff1;
      color: #455a64;
    }
    .actions-cell {
      display: flex;
      gap: 0.4rem;
      flex-wrap: wrap;
    }
    .detail-panel {
      margin: 1.25rem 0;
      padding: 1rem 1.25rem;
      background: #f8fafc;
      border-left: 4px solid #1976d2;
    }
    .detail-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 0.75rem;
    }
    .detail-header h3 {
      margin: 0;
      color: #102a43;
    }
    .detail-meta {
      font-size: 0.85rem;
      color: #627d98;
    }
    .detail-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
      gap: 1rem;
    }
    .detail-grid p {
      margin: 0.25rem 0 0;
      white-space: pre-line;
      color: #334e68;
    }
    .vitals-line {
      font-weight: 500;
    }
  `]
})
export class ConsultationListComponent implements OnInit {
  private readonly consultationService = inject(ConsultationService);
  private readonly authService = inject(AuthService);

  readonly displayedColumns = ['date', 'patient', 'diagnosis', 'rdv', 'actions'];

  consultations: Consultation[] = [];
  selectedConsultation: Consultation | null = null;
  searchTerm = '';
  page = 1;
  limit = 10;
  total = 0;
  loading = false;

  get canCreate(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin';
  }

  ngOnInit(): void {
    this.loadConsultations();
  }

  loadConsultations(): void {
    this.loading = true;
    this.consultationService
      .listConsultations({
        search: this.searchTerm || undefined,
        page: this.page,
        limit: this.limit
      })
      .subscribe({
        next: (res) => {
          this.consultations = res.data.consultations || [];
          this.total = res.data.pagination?.total || 0;
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  onSearch(): void {
    this.page = 1;
    this.loadConsultations();
  }

  clearSearch(): void {
    this.searchTerm = '';
    this.page = 1;
    this.loadConsultations();
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.limit = event.pageSize;
    this.loadConsultations();
  }

  togglePreview(c: Consultation): void {
    this.selectedConsultation = this.selectedConsultation?._id === c._id ? null : c;
  }

  getPatientLabel(c: Consultation): string {
    if (c.patientId && typeof c.patientId === 'object') {
      const cin = c.patientId.cin ? ` (${c.patientId.cin})` : '';
      return `${c.patientId.firstName} ${c.patientId.lastName}${cin}`;
    }
    return 'Patient';
  }

  getRdvLabel(c: Consultation): string {
    if (c.rendezVousId && typeof c.rendezVousId === 'object') {
      return `${c.rendezVousId.date} · ${c.rendezVousId.startTime}`;
    }
    return c.rendezVousId ? 'RDV lié' : '';
  }

  hasVitals(c: Consultation): boolean {
    const v = c.vitalSigns;
    if (!v) return false;
    return Boolean(v.bloodPressure || v.heartRate || v.temperature || v.weight || v.height);
  }
}
