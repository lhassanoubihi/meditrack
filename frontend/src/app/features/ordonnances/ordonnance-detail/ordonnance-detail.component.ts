import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';

import {
  ORDONNANCE_STATUS_LABELS,
  Ordonnance,
  OrdonnanceStatus
} from '../../../core/models/ordonnance.model';
import { NotificationService } from '../../../core/services/notification.service';
import { OrdonnanceService } from '../../../core/services/ordonnance.service';

@Component({
  selector: 'app-ordonnance-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatTableModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="top-actions">
      <a mat-stroked-button routerLink="/ordonnances">
        <mat-icon>arrow_back</mat-icon>
        Retour aux ordonnances
      </a>

      <button
        *ngIf="ordonnance"
        mat-raised-button
        color="primary"
        type="button"
        (click)="onDownloadPdf()"
        [disabled]="downloadingPdf"
      >
        <mat-spinner *ngIf="downloadingPdf" diameter="18" class="btn-spinner"></mat-spinner>
        <mat-icon *ngIf="!downloadingPdf">picture_as_pdf</mat-icon>
        {{ downloadingPdf ? 'Génération PDF...' : 'Télécharger PDF' }}
      </button>
    </div>

    <div *ngIf="loading" class="loading-box">
      <mat-spinner diameter="38"></mat-spinner>
      <span>Chargement de l'ordonnance...</span>
    </div>

    <mat-card *ngIf="!loading && ordonnance" class="detail-card">
      <div class="rx-header">
        <div>
          <div class="rx-brand">
            <mat-icon color="primary">local_hospital</mat-icon>
            <span>MediTrack · Ordonnance Numérique</span>
          </div>
          <h2 class="rx-ref">{{ ordonnance.reference || ordonnance._id }}</h2>
          <p class="rx-date">
            Émise le {{ ordonnance.issuedAt | date: 'dd/MM/yyyy à HH:mm' }}
          </p>
        </div>

        <span class="status-badge" [ngClass]="'status-' + ordonnance.status">
          {{ getStatusLabel(ordonnance.status) }}
        </span>
      </div>

      <mat-divider></mat-divider>

      <div class="meta-grid">
        <div class="meta-box">
          <h4>Médecin prescripteur</h4>
          <p class="meta-main">{{ getDoctorName(ordonnance) }}</p>
          <p class="meta-sub" *ngIf="getDoctorSpecialty(ordonnance)">
            {{ getDoctorSpecialty(ordonnance) }}
          </p>
        </div>

        <div class="meta-box">
          <h4>Patient</h4>
          <p class="meta-main">{{ getPatientName(ordonnance) }}</p>
          <p class="meta-sub" *ngIf="getPatientCin(ordonnance)">
            CIN : {{ getPatientCin(ordonnance) }}
          </p>
        </div>

        <div class="meta-box">
          <h4>Consultation liée</h4>
          <p class="meta-main">{{ getConsultationDiagnosis(ordonnance) }}</p>
          <p class="meta-sub" *ngIf="getConsultationDate(ordonnance)">
            {{ getConsultationDate(ordonnance) | date: 'dd/MM/yyyy HH:mm' }}
          </p>
        </div>
      </div>

      <mat-divider></mat-divider>

      <section class="rx-section">
        <h3>
          <mat-icon color="primary">medication</mat-icon>
          Prescription ({{ ordonnance.items.length }} médicament(s))
        </h3>

        <div class="table-wrapper">
          <table mat-table [dataSource]="ordonnance.items" class="items-table">
            <ng-container matColumnDef="medicationName">
              <th mat-header-cell *matHeaderCellDef>Médicament</th>
              <td mat-cell *matCellDef="let item">
                <strong>{{ item.medicationName }}</strong>
                <div class="instructions" *ngIf="item.instructions">
                  {{ item.instructions }}
                </div>
              </td>
            </ng-container>

            <ng-container matColumnDef="dosage">
              <th mat-header-cell *matHeaderCellDef>Posologie</th>
              <td mat-cell *matCellDef="let item">{{ item.dosage }}</td>
            </ng-container>

            <ng-container matColumnDef="frequency">
              <th mat-header-cell *matHeaderCellDef>Fréquence</th>
              <td mat-cell *matCellDef="let item">{{ item.frequency || '—' }}</td>
            </ng-container>

            <ng-container matColumnDef="duration">
              <th mat-header-cell *matHeaderCellDef>Durée</th>
              <td mat-cell *matCellDef="let item">{{ item.duration }}</td>
            </ng-container>

            <ng-container matColumnDef="quantity">
              <th mat-header-cell *matHeaderCellDef>Quantité</th>
              <td mat-cell *matCellDef="let item">
                <span class="qty-pill">{{ item.quantity }}</span>
              </td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="itemColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: itemColumns"></tr>
          </table>
        </div>
      </section>

      <section *ngIf="ordonnance.notes" class="rx-section notes-box">
        <h4>Notes & recommandations</h4>
        <p>{{ ordonnance.notes }}</p>
      </section>

      <section *ngIf="ordonnance.statusHistory?.length" class="rx-section">
        <h4>Suivi du statut</h4>
        <ul class="history-list">
          <li *ngFor="let h of ordonnance.statusHistory">
            <span class="status-badge small" [ngClass]="'status-' + h.status">
              {{ getStatusLabel(h.status) }}
            </span>
            <span class="history-date">{{ h.changedAt | date: 'dd/MM/yyyy HH:mm' }}</span>
            <span *ngIf="h.note" class="history-note">— {{ h.note }}</span>
          </li>
        </ul>
      </section>
    </mat-card>
  `,
  styles: [`
    .top-actions {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
      max-width: 1020px;
    }
    .btn-spinner {
      display: inline-block;
      margin-right: 0.45rem;
    }
    .loading-box {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem 0;
      color: #486581;
    }
    .detail-card {
      padding: 1.75rem;
      max-width: 1020px;
    }
    .rx-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
    }
    .rx-brand {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      color: #1d4ed8;
      font-weight: 600;
      font-size: 0.9rem;
    }
    .rx-ref {
      margin: 0.25rem 0 0.2rem;
      font-family: monospace;
      font-size: 1.35rem;
      color: #102a43;
    }
    .rx-date {
      margin: 0;
      color: #627d98;
      font-size: 0.9rem;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 1rem;
      padding: 1.25rem 0;
    }
    .meta-box {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 0.9rem 1rem;
    }
    .meta-box h4 {
      margin: 0 0 0.4rem;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
    }
    .meta-main {
      margin: 0;
      font-weight: 600;
      color: #102a43;
    }
    .meta-sub {
      margin: 0.2rem 0 0;
      font-size: 0.85rem;
      color: #627d98;
    }
    .rx-section {
      padding-top: 1.25rem;
    }
    .rx-section h3 {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      margin: 0 0 0.85rem;
    }
    .table-wrapper {
      overflow-x: auto;
    }
    .items-table {
      width: 100%;
    }
    .instructions {
      font-size: 0.82rem;
      color: #486581;
      margin-top: 0.15rem;
    }
    .qty-pill {
      display: inline-block;
      min-width: 28px;
      text-align: center;
      padding: 0.15rem 0.5rem;
      border-radius: 999px;
      background: #eff6ff;
      color: #1d4ed8;
      font-weight: 600;
    }
    .notes-box {
      margin-top: 1rem;
      padding: 1rem;
      border-radius: 8px;
      background: #f0f9ff;
      border-left: 4px solid #0284c7;
    }
    .notes-box h4 {
      margin: 0 0 0.35rem;
      color: #0369a1;
    }
    .notes-box p {
      margin: 0;
      color: #1e293b;
    }
    .status-badge {
      display: inline-block;
      padding: 0.3rem 0.85rem;
      border-radius: 999px;
      font-size: 0.85rem;
      font-weight: 600;
    }
    .status-badge.small {
      padding: 0.15rem 0.6rem;
      font-size: 0.78rem;
    }
    .status-emise {
      background: #dbeafe;
      color: #1e40af;
    }
    .status-validee {
      background: #fef3c7;
      color: #92400e;
    }
    .status-delivree {
      background: #d1fae5;
      color: #065f46;
    }
    .history-list {
      list-style: none;
      padding: 0;
      margin: 0.5rem 0 0;
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .history-list li {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      flex-wrap: wrap;
      font-size: 0.88rem;
    }
    .history-date {
      color: #627d98;
    }
    .history-note {
      color: #334e68;
    }
  `]
})
export class OrdonnanceDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly ordonnanceService = inject(OrdonnanceService);
  private readonly notification = inject(NotificationService);

  ordonnance: Ordonnance | null = null;
  loading = false;
  downloadingPdf = false;
  itemColumns = ['medicationName', 'dosage', 'frequency', 'duration', 'quantity'];

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (id) {
      this.loadOrdonnance(id);
    }
  }

  loadOrdonnance(id: string): void {
    this.loading = true;
    this.ordonnanceService.getById(id).subscribe({
      next: (res) => {
        this.ordonnance = res.data?.ordonnance || null;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.notification.error(
          err?.error?.message || 'Impossible de charger cette ordonnance.'
        );
      }
    });
  }

  getStatusLabel(status: OrdonnanceStatus): string {
    return ORDONNANCE_STATUS_LABELS[status] || status;
  }

  onDownloadPdf(): void {
    if (!this.ordonnance?._id || this.downloadingPdf) {
      return;
    }
    this.downloadingPdf = true;
    const ref = this.ordonnance.reference || this.ordonnance._id;
    const filename = `ordonnance-${ref.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;

    this.ordonnanceService.downloadPdf(this.ordonnance._id).subscribe({
      next: (blob) => {
        this.ordonnanceService.savePdfBlob(blob, filename);
        this.downloadingPdf = false;
        this.notification.success('Ordonnance PDF téléchargée avec succès.');
      },
      error: () => {
        this.downloadingPdf = false;
        this.notification.error('Impossible de générer le PDF de cette ordonnance.');
      }
    });
  }

  getDoctorName(o: Ordonnance): string {
    if (o.doctorId && typeof o.doctorId === 'object') {
      return `Dr ${o.doctorId.firstName} ${o.doctorId.lastName}`;
    }
    return String(o.doctorId || '—');
  }

  getDoctorSpecialty(o: Ordonnance): string {
    if (o.doctorId && typeof o.doctorId === 'object') {
      return o.doctorId.specialty || '';
    }
    return '';
  }

  getPatientName(o: Ordonnance): string {
    if (o.patientId && typeof o.patientId === 'object') {
      return `${o.patientId.firstName} ${o.patientId.lastName}`;
    }
    return String(o.patientId || '—');
  }

  getPatientCin(o: Ordonnance): string {
    if (o.patientId && typeof o.patientId === 'object') {
      return o.patientId.cin || '';
    }
    return '';
  }

  getConsultationDiagnosis(o: Ordonnance): string {
    if (o.consultationId && typeof o.consultationId === 'object') {
      return o.consultationId.diagnosis || 'Consultation médicale';
    }
    return 'Consultation associée';
  }

  getConsultationDate(o: Ordonnance): string | null {
    if (o.consultationId && typeof o.consultationId === 'object') {
      return o.consultationId.consultationDate || null;
    }
    return null;
  }
}
