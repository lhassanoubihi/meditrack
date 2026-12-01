import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import { Patient } from '../../../core/models/patient.model';
import {
  CreateRendezVousPayload,
  DoctorSummary,
  RdvStatus,
  RendezVous,
  TimeSlot
} from '../../../core/models/rendezvous.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PatientService } from '../../../core/services/patient.service';
import { RendezVousService } from '../../../core/services/rendezvous.service';

const RDV_STATUS_LABELS: Record<RdvStatus, string> = {
  en_attente: 'En attente',
  confirme: 'Confirmé',
  refuse: 'Refusé',
  annule: 'Annulé',
  termine: 'Terminé'
};

@Component({
  selector: 'app-rdv-booking',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatDividerModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="booking-page">
      <div class="page-header">
        <div>
          <h1>
            <mat-icon class="title-icon">event_available</mat-icon>
            Prendre un rendez-vous
          </h1>
          <p class="subtitle">
            Sélectionnez un médecin, choisissez une date et réservez un créneau disponible.
          </p>
        </div>
      </div>

      <div class="booking-grid">
        <mat-card class="booking-card">
          <mat-card-header>
            <mat-card-title>Nouvelle réservation</mat-card-title>
            <mat-card-subtitle>
              Statut initial automatique : <strong>En attente de confirmation</strong>
            </mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <form [formGroup]="bookingForm" (ngSubmit)="onSubmit()" class="booking-form">
              <mat-form-field appearance="outline" class="full-width" *ngIf="isStaffBooking">
                <mat-label>Patient *</mat-label>
                <mat-select formControlName="patientId">
                  <mat-option *ngFor="let p of patients" [value]="p._id">
                    {{ p.firstName }} {{ p.lastName }} — CIN {{ p.cin }}
                  </mat-option>
                </mat-select>
                <mat-error *ngIf="bookingForm.get('patientId')?.hasError('required')">
                  Veuillez sélectionner un patient
                </mat-error>
              </mat-form-field>

              <div class="form-row">
                <mat-form-field appearance="outline" class="field">
                  <mat-label>Médecin *</mat-label>
                  <mat-select formControlName="doctorId" (selectionChange)="onDoctorOrDateChange()">
                    <mat-option *ngFor="let doc of doctors" [value]="doc._id">
                      Dr. {{ doc.firstName }} {{ doc.lastName }} — {{ doc.specialite }}
                    </mat-option>
                  </mat-select>
                  <mat-error *ngIf="bookingForm.get('doctorId')?.hasError('required')">
                    Veuillez sélectionner un médecin
                  </mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline" class="field">
                  <mat-label>Date du rendez-vous *</mat-label>
                  <input
                    matInput
                    type="date"
                    formControlName="date"
                    [min]="minDate"
                    (change)="onDoctorOrDateChange()"
                  />
                  <mat-error *ngIf="bookingForm.get('date')?.hasError('required')">
                    Date obligatoire
                  </mat-error>
                </mat-form-field>
              </div>

              <div class="slots-section">
                <div class="slots-header">
                  <span class="slots-label">
                    <mat-icon>schedule</mat-icon>
                    Créneaux disponibles
                  </span>
                  <span class="slots-counter" *ngIf="slotsLoaded && !loadingSlots">
                    {{ availableCount }} libre(s) / {{ slots.length }}
                  </span>
                </div>

                <div class="slots-loading" *ngIf="loadingSlots">
                  <mat-spinner diameter="26"></mat-spinner>
                  <span>Calcul des créneaux disponibles...</span>
                </div>

                <div class="slots-hint" *ngIf="!loadingSlots && !slotsLoaded">
                  Choisissez un médecin et une date pour afficher les créneaux disponibles.
                </div>

                <div class="slots-empty" *ngIf="!loadingSlots && slotsLoaded && slots.length === 0">
                  <mat-icon>event_busy</mat-icon>
                  <span>Aucun créneau configuré pour ce médecin à cette date (ex. dimanche).</span>
                </div>

                <div class="slots-grid" *ngIf="!loadingSlots && slots.length > 0">
                  <button
                    type="button"
                    mat-stroked-button
                    *ngFor="let slot of slots"
                    class="slot-btn"
                    [class.slot-selected]="selectedSlot === slot.startTime"
                    [class.slot-taken]="!slot.available"
                    [disabled]="!slot.available"
                    (click)="selectSlot(slot)"
                  >
                    <span>{{ slot.startTime }}</span>
                    <small>{{ slot.available ? 'Libre' : 'Occupé' }}</small>
                  </button>
                </div>
              </div>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Motif de la consultation (optionnel)</mat-label>
                <textarea
                  matInput
                  rows="3"
                  formControlName="reason"
                  maxlength="500"
                  placeholder="Ex. Contrôle tension artérielle, renouvellement ordonnance..."
                ></textarea>
                <mat-hint align="end">{{ bookingForm.get('reason')?.value?.length || 0 }} / 500</mat-hint>
              </mat-form-field>

              <div class="conflict-banner" *ngIf="conflictMessage" role="alert">
                <mat-icon>event_busy</mat-icon>
                <div>
                  <strong>Créneau déjà réservé (Conflit 409)</strong>
                  <div>{{ conflictMessage }}</div>
                </div>
              </div>

              <div class="error-banner" *ngIf="errorMessage && !conflictMessage" role="alert">
                <mat-icon>error_outline</mat-icon>
                <span>{{ errorMessage }}</span>
              </div>

              <div class="actions">
                <button
                  mat-raised-button
                  color="primary"
                  type="submit"
                  [disabled]="submitting || !selectedSlot || bookingForm.invalid"
                >
                  <mat-icon>check_circle</mat-icon>
                  {{ submitting ? 'Réservation en cours...' : 'Confirmer la réservation' }}
                </button>
              </div>
            </form>
          </mat-card-content>
        </mat-card>

        <mat-card class="list-card">
          <mat-card-header>
            <mat-card-title>
              {{ isStaffBooking ? 'Rendez-vous récents' : 'Mes rendez-vous' }}
            </mat-card-title>
            <mat-card-subtitle>Suivi des demandes et statuts</mat-card-subtitle>
          </mat-card-header>

          <mat-card-content>
            <div class="slots-loading" *ngIf="loadingList">
              <mat-spinner diameter="24"></mat-spinner>
              <span>Chargement...</span>
            </div>

            <div class="empty-list" *ngIf="!loadingList && appointments.length === 0">
              <mat-icon>calendar_today</mat-icon>
              <p>Aucun rendez-vous enregistré pour le moment.</p>
            </div>

            <div class="rdv-list" *ngIf="!loadingList && appointments.length > 0">
              <div class="rdv-item" *ngFor="let rdv of appointments">
                <div class="rdv-top">
                  <div class="rdv-date">
                    <mat-icon>event</mat-icon>
                    <strong>{{ rdv.date }}</strong> · {{ rdv.startTime }}–{{ rdv.endTime }}
                  </div>
                  <span class="status-badge" [ngClass]="'status-' + rdv.status">
                    {{ getStatusLabel(rdv.status) }}
                  </span>
                </div>
                <div class="rdv-doctor">
                  Dr. {{ getDoctorName(rdv) }}
                </div>
                <div class="rdv-reason" *ngIf="rdv.reason">
                  {{ rdv.reason }}
                </div>
              </div>
            </div>
          </mat-card-content>
        </mat-card>
      </div>
    </div>
  `,
  styles: [`
    .booking-page {
      max-width: 1180px;
      margin: 0 auto;
    }
    .page-header {
      margin-bottom: 1.25rem;
    }
    .page-header h1 {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      font-size: 1.5rem;
      color: #102a43;
    }
    .title-icon {
      color: #3f51b5;
    }
    .subtitle {
      margin: 0.25rem 0 0;
      color: #627d98;
    }
    .booking-grid {
      display: grid;
      grid-template-columns: 1.4fr 1fr;
      gap: 1.25rem;
      align-items: start;
    }
    @media (max-width: 960px) {
      .booking-grid {
        grid-template-columns: 1fr;
      }
    }
    .booking-form {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
      margin-top: 1rem;
    }
    .form-row {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.9rem;
    }
    @media (max-width: 640px) {
      .form-row {
        grid-template-columns: 1fr;
      }
    }
    .full-width, .field {
      width: 100%;
    }
    .slots-section {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 1rem;
    }
    .slots-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.75rem;
    }
    .slots-label {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-weight: 600;
      color: #102a43;
    }
    .slots-counter {
      font-size: 0.85rem;
      color: #0d9488;
      font-weight: 600;
    }
    .slots-loading, .slots-empty, .slots-hint {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      color: #627d98;
      font-size: 0.9rem;
      padding: 0.5rem 0;
    }
    .slots-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
      gap: 0.5rem;
    }
    .slot-btn {
      display: flex;
      flex-direction: column;
      align-items: center;
      line-height: 1.2;
      padding: 0.45rem 0.25rem !important;
      height: auto !important;
      background: #ffffff;
    }
    .slot-btn small {
      font-size: 0.7rem;
      opacity: 0.75;
    }
    .slot-selected {
      background: #3f51b5 !important;
      color: #ffffff !important;
      border-color: #3f51b5 !important;
    }
    .slot-taken {
      background: #f1f5f9 !important;
      text-decoration: line-through;
    }
    .conflict-banner {
      display: flex;
      align-items: flex-start;
      gap: 0.6rem;
      background: #fffbeb;
      color: #92400e;
      border: 1px solid #f59e0b;
      border-left: 4px solid #d97706;
      border-radius: 6px;
      padding: 0.75rem 0.95rem;
      font-size: 0.9rem;
    }
    .conflict-banner mat-icon {
      color: #d97706;
      margin-top: 2px;
    }
    .error-banner {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      border-radius: 6px;
      padding: 0.65rem 0.9rem;
      font-size: 0.9rem;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
    }
    .empty-list {
      text-align: center;
      padding: 2rem 1rem;
      color: #627d98;
    }
    .rdv-list {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 0.75rem;
    }
    .rdv-item {
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 0.75rem;
      background: #ffffff;
    }
    .rdv-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }
    .rdv-date {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      font-size: 0.88rem;
      color: #102a43;
    }
    .rdv-date mat-icon {
      font-size: 17px;
      width: 17px;
      height: 17px;
      color: #3f51b5;
    }
    .rdv-doctor {
      margin-top: 0.35rem;
      font-weight: 500;
      color: #334e68;
      font-size: 0.9rem;
    }
    .rdv-reason {
      margin-top: 0.25rem;
      font-size: 0.82rem;
      color: #627d98;
    }
    .status-badge {
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
    }
    .status-en_attente { background: #fef3c7; color: #92400e; }
    .status-confirme { background: #dcfce7; color: #166534; }
    .status-refuse { background: #fee2e2; color: #991b1b; }
    .status-annule { background: #e2e8f0; color: #475569; }
    .status-termine { background: #dbeafe; color: #1e40af; }
  `]
})
export class RdvBookingComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly rdvService = inject(RendezVousService);
  private readonly patientService = inject(PatientService);
  private readonly notification = inject(NotificationService);

  doctors: DoctorSummary[] = [];
  patients: Patient[] = [];
  slots: TimeSlot[] = [];
  appointments: RendezVous[] = [];

  selectedSlot = '';
  slotsLoaded = false;
  loadingSlots = false;
  loadingList = false;
  submitting = false;
  errorMessage = '';
  conflictMessage = '';

  readonly minDate = this.formatDate(new Date());
  readonly isStaffBooking = this.authService.getCurrentUser()?.role !== 'patient';

  readonly bookingForm = this.fb.group({
    patientId: [''],
    doctorId: ['', Validators.required],
    date: [this.formatDate(new Date()), Validators.required],
    reason: ['', [Validators.maxLength(500)]]
  });

  get availableCount(): number {
    return this.slots.filter((s) => s.available).length;
  }

  ngOnInit(): void {
    if (this.isStaffBooking) {
      this.bookingForm.get('patientId')?.setValidators([Validators.required]);
      this.bookingForm.get('patientId')?.updateValueAndValidity();
      this.loadPatients();
    }
    this.loadDoctors();
    this.loadAppointments();
  }

  loadDoctors(): void {
    this.rdvService.listDoctors().subscribe({
      next: (res) => {
        this.doctors = res.data.doctors || [];
        if (this.doctors.length === 1 && !this.bookingForm.get('doctorId')?.value) {
          this.bookingForm.patchValue({ doctorId: this.doctors[0]._id });
          this.onDoctorOrDateChange();
        }
      }
    });
  }

  loadPatients(): void {
    this.patientService.listPatients({ limit: 100 }).subscribe({
      next: (res) => {
        this.patients = res.data.patients || [];
      }
    });
  }

  loadAppointments(): void {
    this.loadingList = true;
    this.rdvService.listRendezVous({ limit: 20 }).subscribe({
      next: (res) => {
        this.appointments = res.data.rendezVous || [];
        this.loadingList = false;
      },
      error: () => {
        this.loadingList = false;
      }
    });
  }

  onDoctorOrDateChange(preserveConflictMessage = false): void {
    const doctorId = this.bookingForm.get('doctorId')?.value;
    const date = this.bookingForm.get('date')?.value;
    this.selectedSlot = '';
    this.errorMessage = '';
    if (!preserveConflictMessage) {
      this.conflictMessage = '';
    }

    if (!doctorId || !date) {
      this.slots = [];
      this.slotsLoaded = false;
      return;
    }

    this.loadingSlots = true;
    this.rdvService.getAvailableSlots(doctorId, date).subscribe({
      next: (res) => {
        this.slots = res.data.slots || [];
        this.slotsLoaded = true;
        this.loadingSlots = false;
      },
      error: (err) => {
        this.slots = [];
        this.slotsLoaded = false;
        this.loadingSlots = false;
        this.errorMessage = err?.error?.message || 'Impossible de charger les créneaux disponibles.';
      }
    });
  }

  selectSlot(slot: TimeSlot): void {
    if (!slot.available) return;
    this.selectedSlot = slot.startTime;
    this.errorMessage = '';
    this.conflictMessage = '';
  }

  onSubmit(): void {
    if (this.bookingForm.invalid || !this.selectedSlot) {
      this.bookingForm.markAllAsTouched();
      return;
    }

    const raw = this.bookingForm.getRawValue();
    const payload: CreateRendezVousPayload = {
      doctorId: raw.doctorId || '',
      date: raw.date || '',
      startTime: this.selectedSlot,
      reason: raw.reason || ''
    };
    if (this.isStaffBooking && raw.patientId) {
      payload.patientId = raw.patientId;
    }

    this.submitting = true;
    this.errorMessage = '';
    this.conflictMessage = '';

    this.rdvService.createRendezVous(payload).subscribe({
      next: () => {
        this.submitting = false;
        this.notification.success('Rendez-vous réservé (statut : en attente de confirmation).');
        this.bookingForm.patchValue({ reason: '' });
        this.selectedSlot = '';
        this.onDoctorOrDateChange();
        this.loadAppointments();
      },
      error: (err) => {
        this.submitting = false;
        const apiMessage =
          err?.error?.message || 'Erreur lors de la réservation du rendez-vous.';
        if (err?.status === 409) {
          this.conflictMessage = `${apiMessage} Les créneaux disponibles ont été actualisés automatiquement.`;
          this.notification.error('Créneau déjà réservé : veuillez choisir un autre horaire.');
          this.onDoctorOrDateChange(true);
        } else {
          this.errorMessage = apiMessage;
        }
      }
    });
  }

  getStatusLabel(status: RdvStatus): string {
    return RDV_STATUS_LABELS[status] || status;
  }

  getDoctorName(rdv: RendezVous): string {
    if (rdv.doctor) {
      return `${rdv.doctor.firstName} ${rdv.doctor.lastName}`;
    }
    if (rdv.doctorId && typeof rdv.doctorId === 'object') {
      return `${rdv.doctorId.firstName} ${rdv.doctorId.lastName}`;
    }
    return 'Médecin';
  }

  private formatDate(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
