import { CommonModule } from '@angular/common';
import { Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef
} from '@angular/material/dialog';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';

import { RdvStatus, RendezVous } from '../../../core/models/rendezvous.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RendezVousService } from '../../../core/services/rendezvous.service';

export interface RdvDetailDialogData {
  rendezVous: RendezVous;
}

@Component({
  selector: 'app-rdv-detail-dialog',
  standalone: true,
  imports: [
    CommonModule,
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule
  ],
  template: `
    <h2 mat-dialog-title class="dialog-title">
      <mat-icon color="primary">event</mat-icon>
      Détail du rendez-vous
    </h2>

    <mat-dialog-content class="dialog-content">
      <div class="status-row">
        <span class="status-pill" [ngClass]="'status-' + rdv.status">
          {{ getStatusLabel(rdv.status) }}
        </span>
        <span class="slot-badge">
          {{ rdv.date }} · {{ rdv.startTime }} – {{ rdv.endTime }} ({{ rdv.durationMinutes }} min)
        </span>
      </div>

      <mat-divider></mat-divider>

      <dl class="detail-list">
        <div>
          <dt>Patient</dt>
          <dd>{{ getPatientLabel() }}</dd>
        </div>
        <div>
          <dt>Médecin</dt>
          <dd>{{ getDoctorLabel() }}</dd>
        </div>
        <div>
          <dt>Motif</dt>
          <dd>{{ rdv.reason || 'Non précisé' }}</dd>
        </div>
      </dl>

      <div *ngIf="rdv.statusHistory && rdv.statusHistory.length > 0" class="history-section">
        <h4>Historique des statuts</h4>
        <div *ngFor="let entry of rdv.statusHistory" class="history-item">
          <span class="history-status">{{ getStatusLabel(entry.status) }}</span>
          <span class="history-date">{{ entry.changedAt | date: 'dd/MM/yyyy HH:mm' }}</span>
          <span *ngIf="entry.note" class="history-note">— {{ entry.note }}</span>
        </div>
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end" class="dialog-actions">
      <button
        *ngIf="isMedicalStaff && rdv.status === 'en_attente'"
        mat-raised-button
        color="primary"
        type="button"
        [disabled]="updating"
        (click)="changeStatus('confirme')"
      >
        <mat-icon>check</mat-icon>
        Confirmer
      </button>
      <button
        *ngIf="isMedicalStaff && rdv.status === 'en_attente'"
        mat-stroked-button
        color="warn"
        type="button"
        [disabled]="updating"
        (click)="changeStatus('refuse')"
      >
        <mat-icon>close</mat-icon>
        Refuser
      </button>
      <button
        *ngIf="isMedicalStaff && rdv.status === 'confirme'"
        mat-stroked-button
        color="primary"
        type="button"
        [disabled]="updating"
        (click)="changeStatus('termine')"
      >
        <mat-icon>done_all</mat-icon>
        Terminer
      </button>
      <button
        *ngIf="rdv.status === 'en_attente' || rdv.status === 'confirme'"
        mat-button
        color="warn"
        type="button"
        [disabled]="updating"
        (click)="changeStatus('annule')"
      >
        <mat-icon>cancel</mat-icon>
        Annuler
      </button>
      <button mat-button mat-dialog-close type="button">Fermer</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .dialog-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .dialog-content {
      min-width: 340px;
      max-width: 520px;
    }
    .status-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-bottom: 1rem;
    }
    .slot-badge {
      font-family: monospace;
      font-weight: 600;
      color: #334e68;
      background: #f0f4f8;
      padding: 4px 10px;
      border-radius: 6px;
    }
    .status-pill {
      padding: 4px 12px;
      border-radius: 999px;
      font-size: 0.82rem;
      font-weight: 600;
    }
    .status-en_attente { background: #fff8e1; color: #f57f17; }
    .status-confirme { background: #e8f5e9; color: #2e7d32; }
    .status-refuse { background: #ffebee; color: #c62828; }
    .status-annule { background: #eceff1; color: #455a64; }
    .status-termine { background: #e8eaf6; color: #303f9f; }
    .detail-list {
      margin: 1rem 0;
      display: grid;
      gap: 0.65rem;
    }
    .detail-list div {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      border-bottom: 1px dashed #e2e8f0;
      padding-bottom: 0.4rem;
    }
    .detail-list dt {
      font-weight: 600;
      color: #486581;
    }
    .detail-list dd {
      margin: 0;
      text-align: right;
    }
    .history-section {
      margin-top: 1rem;
    }
    .history-section h4 {
      margin: 0 0 0.5rem;
      font-size: 0.9rem;
      color: #334e68;
    }
    .history-item {
      font-size: 0.82rem;
      padding: 0.35rem 0.6rem;
      background: #f8fafc;
      border-left: 3px solid #3f51b5;
      margin-bottom: 0.4rem;
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
    }
    .history-status {
      font-weight: 600;
    }
    .history-date {
      color: #627d98;
    }
    .dialog-actions {
      flex-wrap: wrap;
      gap: 0.25rem;
    }
  `]
})
export class RdvDetailDialogComponent {
  private readonly dialogRef = inject(MatDialogRef<RdvDetailDialogComponent>);
  private readonly data = inject<RdvDetailDialogData>(MAT_DIALOG_DATA);
  private readonly authService = inject(AuthService);
  private readonly rdvService = inject(RendezVousService);
  private readonly notification = inject(NotificationService);

  rdv: RendezVous = this.data.rendezVous;
  updating = false;

  get isMedicalStaff(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin' || role === 'infirmier';
  }

  getPatientLabel(): string {
    if (this.rdv.patientId && typeof this.rdv.patientId === 'object') {
      return `${this.rdv.patientId.firstName} ${this.rdv.patientId.lastName}`;
    }
    if (this.rdv.patient) {
      return `${this.rdv.patient.firstName} ${this.rdv.patient.lastName}`;
    }
    return 'Patient';
  }

  getDoctorLabel(): string {
    if (this.rdv.doctorId && typeof this.rdv.doctorId === 'object') {
      return `Dr. ${this.rdv.doctorId.firstName} ${this.rdv.doctorId.lastName}`;
    }
    if (this.rdv.doctor) {
      return `Dr. ${this.rdv.doctor.firstName} ${this.rdv.doctor.lastName}`;
    }
    return 'Médecin';
  }

  getStatusLabel(status: RdvStatus): string {
    const labels: Record<RdvStatus, string> = {
      en_attente: 'En attente',
      confirme: 'Confirmé',
      refuse: 'Refusé',
      annule: 'Annulé',
      termine: 'Terminé'
    };
    return labels[status] || status;
  }

  changeStatus(nextStatus: RdvStatus): void {
    this.updating = true;
    this.rdvService.updateStatus(this.rdv._id, nextStatus).subscribe({
      next: (res) => {
        this.updating = false;
        this.notification.success(
          `Statut mis à jour : ${this.getStatusLabel(nextStatus)}.`
        );
        this.dialogRef.close({ updated: true, rendezVous: res.data.rendezVous });
      },
      error: () => {
        this.updating = false;
      }
    });
  }
}
