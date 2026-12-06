import { CommonModule } from '@angular/common';
import { Component, Input, OnChanges, OnInit, SimpleChanges, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import { Consultation } from '../../../core/models/consultation.model';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultationService } from '../../../core/services/consultation.service';
import { NotificationService } from '../../../core/services/notification.service';
import { OrdonnanceService } from '../../../core/services/ordonnance.service';

@Component({
  selector: 'app-patient-consultation-timeline',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatDividerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div *ngIf="!embedded" class="page-top-actions">
      <a mat-stroked-button [routerLink]="['/patients', resolvedPatientId]">
        <mat-icon>arrow_back</mat-icon>
        Retour au dossier patient
      </a>

      <a
        *ngIf="canWriteConsultation && resolvedPatientId"
        mat-raised-button
        color="primary"
        [routerLink]="['/consultations/new']"
        [queryParams]="{ patientId: resolvedPatientId }"
      >
        <mat-icon>add</mat-icon>
        Nouvelle consultation
      </a>
    </div>

    <mat-card class="timeline-card">
      <div class="timeline-header">
        <div>
          <h3>
            <mat-icon color="primary">timeline</mat-icon>
            Historique des consultations
            <span *ngIf="patientLabel" class="patient-tag">— {{ patientLabel }}</span>
          </h3>
          <p class="subtitle">
            Liste chronologique des visites médicales, diagnostics et ordonnances associées.
          </p>
        </div>

        <a
          *ngIf="embedded && canWriteConsultation && resolvedPatientId"
          mat-stroked-button
          color="primary"
          [routerLink]="['/consultations/new']"
          [queryParams]="{ patientId: resolvedPatientId }"
        >
          <mat-icon>add</mat-icon>
          Nouvelle consultation
        </a>
      </div>

      <div class="filters-row">
        <mat-form-field appearance="outline" class="search-field">
          <mat-label>Filtrer (diagnostic, symptômes, motif...)</mat-label>
          <input
            matInput
            [(ngModel)]="searchTerm"
            (keyup.enter)="loadTimeline()"
            placeholder="Ex. Hypertension, angine..."
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="sort-field">
          <mat-label>Ordre chronologique</mat-label>
          <mat-select [(ngModel)]="sortOrder" (selectionChange)="loadTimeline()">
            <mat-option value="desc">Plus récentes d'abord</mat-option>
            <mat-option value="asc">Plus anciennes d'abord</mat-option>
          </mat-select>
        </mat-form-field>

        <button mat-raised-button color="primary" type="button" (click)="loadTimeline()">
          <mat-icon>search</mat-icon>
          Filtrer
        </button>
      </div>

      <mat-divider></mat-divider>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="34"></mat-spinner>
        <span>Chargement de l'historique des consultations...</span>
      </div>

      <div *ngIf="!loading && consultations.length === 0" class="empty-state">
        <mat-icon>medical_services</mat-icon>
        <p>Aucune consultation enregistrée pour ce patient.</p>
      </div>

      <div *ngIf="!loading && consultations.length > 0" class="timeline-track">
        <div *ngFor="let c of consultations; let idx = index" class="timeline-entry">
          <div class="timeline-marker">
            <span class="marker-dot"></span>
          </div>

          <div class="entry-card">
            <div class="entry-head">
              <div>
                <div class="entry-date">
                  <mat-icon>event</mat-icon>
                  {{ c.consultationDate | date: 'dd/MM/yyyy à HH:mm' }}
                </div>
                <h4 class="entry-diagnosis">{{ c.diagnosis }}</h4>
                <div class="entry-doctor">{{ getDoctorLabel(c) }}</div>
              </div>

              <div class="entry-badges">
                <span *ngIf="c.motif" class="motif-pill">{{ c.motif }}</span>
                <span *ngIf="c.ordonnance" class="ord-pill">
                  <mat-icon>description</mat-icon>
                  Ordonnance ({{ c.ordonnance.itemsCount || 0 }} méd.)
                </span>
              </div>
            </div>

            <div class="vitals-row" *ngIf="hasVitals(c)">
              <span *ngIf="c.vitalSigns?.bloodPressure" class="vital-chip">
                TA : {{ c.vitalSigns?.bloodPressure }}
              </span>
              <span *ngIf="c.vitalSigns?.heartRate" class="vital-chip">
                FC : {{ c.vitalSigns?.heartRate }} bpm
              </span>
              <span *ngIf="c.vitalSigns?.temperature" class="vital-chip">
                Temp : {{ c.vitalSigns?.temperature }} °C
              </span>
              <span *ngIf="c.vitalSigns?.weight" class="vital-chip">
                Poids : {{ c.vitalSigns?.weight }} kg
              </span>
            </div>

            <div class="entry-summary">
              <p><strong>Symptômes :</strong> {{ c.symptoms }}</p>
              <p *ngIf="expandedId === c._id">
                <strong>Compte-rendu clinique :</strong> {{ c.clinicalReport }}
              </p>
              <p *ngIf="expandedId === c._id && c.recommendations">
                <strong>Recommandations :</strong> {{ c.recommendations }}
              </p>
              <p *ngIf="expandedId === c._id && c.notes">
                <strong>Notes :</strong> {{ c.notes }}
              </p>
            </div>

            <div class="entry-actions">
              <button mat-button color="primary" type="button" (click)="toggleExpand(c._id)">
                <mat-icon>{{ expandedId === c._id ? 'expand_less' : 'visibility' }}</mat-icon>
                {{ expandedId === c._id ? 'Masquer le détail' : 'Détail complet' }}
              </button>

              <a
                *ngIf="canWriteConsultation"
                mat-button
                color="accent"
                [routerLink]="['/consultations', c._id, 'edit']"
              >
                <mat-icon>edit</mat-icon>
                Modifier consultation
              </a>

              <a
                *ngIf="c.ordonnance"
                mat-stroked-button
                color="primary"
                [routerLink]="['/ordonnances', c.ordonnance._id]"
              >
                <mat-icon>description</mat-icon>
                Accéder à l'ordonnance
              </a>

              <button
                *ngIf="c.ordonnance"
                mat-stroked-button
                color="accent"
                type="button"
                (click)="downloadOrdonnancePdf(c.ordonnance._id)"
                [disabled]="downloadingOrdId === c.ordonnance._id"
              >
                <mat-icon>picture_as_pdf</mat-icon>
                {{ downloadingOrdId === c.ordonnance._id ? 'Téléchargement...' : 'Télécharger PDF' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </mat-card>
  `,
  styles: [`
    .page-top-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1rem;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .timeline-card {
      padding: 1.5rem;
      margin-bottom: 1.25rem;
    }
    .timeline-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .timeline-header h3 {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .patient-tag {
      font-weight: 400;
      color: #486581;
      font-size: 0.95rem;
    }
    .subtitle {
      margin: 0.25rem 0 0;
      color: #627d98;
      font-size: 0.9rem;
    }
    .filters-row {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      align-items: center;
      margin-bottom: 0.75rem;
    }
    .search-field { flex: 1 1 260px; }
    .sort-field { width: 210px; }
    .loading-box, .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem;
      color: #627d98;
    }
    .timeline-track {
      position: relative;
      margin-top: 1.25rem;
      padding-left: 1.75rem;
      border-left: 3px solid #c5cae9;
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
    }
    .timeline-entry {
      position: relative;
    }
    .timeline-marker {
      position: absolute;
      left: -2.35rem;
      top: 1rem;
    }
    .marker-dot {
      display: block;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background: #3f51b5;
      border: 3px solid #ffffff;
      box-shadow: 0 0 0 2px #3f51b5;
    }
    .entry-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 1rem 1.25rem;
    }
    .entry-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
    }
    .entry-date {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.85rem;
      color: #303f9f;
      font-weight: 600;
    }
    .entry-date mat-icon {
      font-size: 16px;
      width: 16px;
      height: 16px;
    }
    .entry-diagnosis {
      margin: 0.35rem 0 0.2rem;
      font-size: 1.05rem;
      color: #102a43;
    }
    .entry-doctor {
      font-size: 0.88rem;
      color: #486581;
    }
    .entry-badges {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      align-items: center;
    }
    .motif-pill {
      background: #e8eaf6;
      color: #303f9f;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .ord-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.25rem;
      background: #e8f5e9;
      color: #2e7d32;
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
    }
    .ord-pill mat-icon {
      font-size: 15px;
      width: 15px;
      height: 15px;
    }
    .vitals-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin: 0.75rem 0 0.25rem;
    }
    .vital-chip {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 0.8rem;
      color: #334e68;
    }
    .entry-summary {
      margin-top: 0.65rem;
      font-size: 0.92rem;
      color: #334e68;
    }
    .entry-summary p {
      margin: 0.35rem 0;
      white-space: pre-wrap;
    }
    .entry-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }
  `]
})
export class PatientConsultationTimelineComponent implements OnInit, OnChanges {
  @Input() patientId = '';
  @Input() embedded = false;

  private readonly route = inject(ActivatedRoute);
  private readonly consultationService = inject(ConsultationService);
  private readonly authService = inject(AuthService);
  private readonly ordonnanceService = inject(OrdonnanceService);
  private readonly notification = inject(NotificationService);

  resolvedPatientId = '';
  patientLabel = '';
  consultations: Consultation[] = [];
  searchTerm = '';
  sortOrder: 'desc' | 'asc' = 'desc';
  expandedId: string | null = null;
  loading = false;
  downloadingOrdId: string | null = null;

  get canWriteConsultation(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin';
  }

  ngOnInit(): void {
    this.resolvedPatientId =
      this.patientId || this.route.snapshot.paramMap.get('id') || '';
    if (this.resolvedPatientId) {
      this.loadTimeline();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['patientId'] && this.patientId) {
      this.resolvedPatientId = this.patientId;
      this.loadTimeline();
    }
  }

  loadTimeline(): void {
    if (!this.resolvedPatientId) return;
    this.loading = true;
    this.consultationService
      .getPatientConsultations(this.resolvedPatientId, {
        sortOrder: this.sortOrder,
        search: this.searchTerm,
        limit: 50
      })
      .subscribe({
        next: (res) => {
          const p = res.data.patient;
          this.patientLabel = `${p.firstName} ${p.lastName} (${p.cin})`;
          this.consultations = res.data.consultations;
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  toggleExpand(id: string): void {
    this.expandedId = this.expandedId === id ? null : id;
  }

  hasVitals(c: Consultation): boolean {
    const v = c.vitalSigns;
    return Boolean(v && (v.bloodPressure || v.heartRate || v.temperature || v.weight));
  }

  getDoctorLabel(c: Consultation): string {
    if (c.doctorId && typeof c.doctorId === 'object') {
      const spec = c.doctorId.specialite ? ` · ${c.doctorId.specialite}` : '';
      return `Dr. ${c.doctorId.firstName} ${c.doctorId.lastName}${spec}`;
    }
    return 'Médecin traitant';
  }

  downloadOrdonnancePdf(ordonnanceId: string): void {
    if (!ordonnanceId || this.downloadingOrdId) {
      return;
    }
    this.downloadingOrdId = ordonnanceId;
    this.ordonnanceService.downloadPdf(ordonnanceId).subscribe({
      next: (blob) => {
        this.ordonnanceService.savePdfBlob(blob, `ordonnance-${ordonnanceId}.pdf`);
        this.downloadingOrdId = null;
        this.notification.success('Ordonnance PDF téléchargée avec succès.');
      },
      error: () => {
        this.downloadingOrdId = null;
        this.notification.error('Impossible de télécharger le PDF de cette ordonnance.');
      }
    });
  }
}
