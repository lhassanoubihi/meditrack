import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';

import {
  Consultation,
  CreateConsultationPayload,
  UpdateConsultationPayload,
  VitalSigns
} from '../../../core/models/consultation.model';
import { Patient } from '../../../core/models/patient.model';
import { RendezVous } from '../../../core/models/rendezvous.model';
import { ConsultationService } from '../../../core/services/consultation.service';
import { NotificationService } from '../../../core/services/notification.service';
import { PatientService } from '../../../core/services/patient.service';
import { RendezVousService } from '../../../core/services/rendezvous.service';

@Component({
  selector: 'app-consultation-form',
  standalone: true,
  imports: [
    CommonModule,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="consultation-wrapper">
      <mat-card class="consultation-card">
        <mat-card-header>
          <mat-icon mat-card-avatar color="primary">medical_information</mat-icon>
          <mat-card-title>
            {{ isEditMode ? 'Modifier la consultation médicale' : 'Nouvelle consultation médicale' }}
          </mat-card-title>
          <mat-card-subtitle>
            Rédigez le compte-rendu clinique, le diagnostic et les constantes vitales liés au dossier patient (US-22)
          </mat-card-subtitle>
        </mat-card-header>

        <mat-card-content>
          <div class="loading-box" *ngIf="loadingInitial">
            <mat-spinner diameter="32"></mat-spinner>
            <span>Chargement des données médicales...</span>
          </div>

          <div class="success-banner" *ngIf="savedConsultation">
            <mat-icon>check_circle</mat-icon>
            <div>
              <strong>
                {{ isEditMode ? 'Consultation mise à jour :' : 'Consultation enregistrée avec succès :' }}
              </strong>
              {{ savedConsultation.diagnosis }}
              <span *ngIf="savedConsultation.rendezVousId">
                · Le rendez-vous lié a été marqué comme <strong>Terminé</strong>.
              </span>
              <div class="banner-links">
                <a mat-stroked-button color="primary" routerLink="/consultations">
                  <mat-icon>list</mat-icon>
                  Voir les consultations
                </a>
                <a
                  *ngIf="!isEditMode && savedConsultation._id"
                  mat-button
                  color="primary"
                  [routerLink]="['/consultations', savedConsultation._id, 'edit']"
                >
                  <mat-icon>edit</mat-icon>
                  Modifier ce compte-rendu
                </a>
              </div>
            </div>
          </div>

          <div class="error-banner" *ngIf="errorMessage">
            <mat-icon>error_outline</mat-icon>
            <div>
              <strong>{{ errorMessage }}</strong>
              <ul *ngIf="errorDetails.length > 0" class="error-list">
                <li *ngFor="let detail of errorDetails">{{ detail }}</li>
              </ul>
            </div>
          </div>

          <form
            *ngIf="!loadingInitial"
            [formGroup]="consultationForm"
            (ngSubmit)="onSubmit()"
            class="consultation-form"
          >
            <h3 class="section-title">
              <mat-icon>link</mat-icon>
              1. Liaison Rendez-vous & Patient
            </h3>

            <div class="form-grid">
              <mat-form-field appearance="outline" *ngIf="!isEditMode">
                <mat-label>Rendez-vous associé (optionnel)</mat-label>
                <mat-select
                  formControlName="rendezVousId"
                  (selectionChange)="onRendezVousChange($event.value)"
                >
                  <mat-option value="">Aucun (consultation sans RDV)</mat-option>
                  <mat-option *ngFor="let rdv of eligibleRendezVous" [value]="rdv._id">
                    {{ formatRdvOption(rdv) }}
                  </mat-option>
                </mat-select>
                <mat-hint>La sélection d'un RDV renseigne automatiquement le patient et le motif.</mat-hint>
              </mat-form-field>

              <mat-form-field appearance="outline" *ngIf="!isEditMode">
                <mat-label>Dossier patient</mat-label>
                <mat-select formControlName="patientId" required>
                  <mat-option *ngFor="let p of patients" [value]="p._id">
                    {{ p.firstName }} {{ p.lastName }} ({{ p.cin }})
                  </mat-option>
                </mat-select>
                <mat-error *ngIf="consultationForm.get('patientId')?.hasError('required')">
                  Le dossier patient est obligatoire
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Date de consultation</mat-label>
                <input matInput type="date" formControlName="consultationDate" />
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Motif de consultation</mat-label>
                <input
                  matInput
                  formControlName="motif"
                  placeholder="Ex: Suivi tension artérielle, fièvre persistante..."
                />
              </mat-form-field>
            </div>

            <mat-divider></mat-divider>

            <h3 class="section-title">
              <mat-icon>monitor_heart</mat-icon>
              2. Constantes vitales (optionnel)
              <span class="bmi-badge" *ngIf="computedBmi">IMC estimé : {{ computedBmi }} kg/m²</span>
            </h3>

            <div class="vitals-grid" formGroupName="vitalSigns">
              <mat-form-field appearance="outline">
                <mat-label>Tension artérielle</mat-label>
                <input matInput formControlName="bloodPressure" placeholder="Ex: 120/80" />
                <mat-hint>Format XXX/YY (mmHg)</mat-hint>
                <mat-error *ngIf="consultationForm.get('vitalSigns.bloodPressure')?.hasError('pattern')">
                  Format attendu : 120/80
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Fréquence cardiaque (bpm)</mat-label>
                <input matInput type="number" min="20" max="250" formControlName="heartRate" placeholder="72" />
                <mat-error *ngIf="consultationForm.get('vitalSigns.heartRate')?.invalid">
                  Valeur entre 20 et 250 bpm
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Température (°C)</mat-label>
                <input
                  matInput
                  type="number"
                  step="0.1"
                  min="30"
                  max="45"
                  formControlName="temperature"
                  placeholder="37.0"
                />
                <mat-error *ngIf="consultationForm.get('vitalSigns.temperature')?.invalid">
                  Valeur entre 30 et 45 °C
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Poids (kg)</mat-label>
                <input matInput type="number" step="0.1" min="0.5" max="400" formControlName="weight" placeholder="70" />
                <mat-error *ngIf="consultationForm.get('vitalSigns.weight')?.invalid">
                  Valeur entre 0.5 et 400 kg
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline">
                <mat-label>Taille (cm)</mat-label>
                <input matInput type="number" min="30" max="260" formControlName="height" placeholder="175" />
                <mat-error *ngIf="consultationForm.get('vitalSigns.height')?.invalid">
                  Valeur entre 30 et 260 cm
                </mat-error>
              </mat-form-field>
            </div>

            <mat-divider></mat-divider>

            <h3 class="section-title">
              <mat-icon>description</mat-icon>
              3. Symptômes, Diagnostic & Compte-rendu clinique
            </h3>

            <div class="clinical-fields">
              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Symptômes observés / rapportés</mat-label>
                <textarea
                  matInput
                  rows="3"
                  formControlName="symptoms"
                  placeholder="Décrivez les signes cliniques et plaintes du patient..."
                  required
                ></textarea>
                <mat-error *ngIf="consultationForm.get('symptoms')?.hasError('required')">
                  Les symptômes sont obligatoires
                </mat-error>
                <mat-error *ngIf="consultationForm.get('symptoms')?.hasError('minlength')">
                  Minimum 3 caractères
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Diagnostic principal</mat-label>
                <input
                  matInput
                  formControlName="diagnosis"
                  placeholder="Ex: Hypertension artérielle essentielle, Bronchite aiguë..."
                  required
                />
                <mat-error *ngIf="consultationForm.get('diagnosis')?.hasError('required')">
                  Le diagnostic est obligatoire
                </mat-error>
                <mat-error *ngIf="consultationForm.get('diagnosis')?.hasError('minlength')">
                  Minimum 3 caractères
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Compte-rendu clinique détaillé</mat-label>
                <textarea
                  matInput
                  rows="5"
                  formControlName="clinicalReport"
                  placeholder="Examen physique, auscultation, résultats paracliniques, conduite à tenir..."
                  required
                ></textarea>
                <mat-error *ngIf="consultationForm.get('clinicalReport')?.hasError('required')">
                  Le compte-rendu clinique est obligatoire
                </mat-error>
                <mat-error *ngIf="consultationForm.get('clinicalReport')?.hasError('minlength')">
                  Minimum 5 caractères
                </mat-error>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Recommandations & suivi (optionnel)</mat-label>
                <textarea
                  matInput
                  rows="2"
                  formControlName="recommendations"
                  placeholder="Ex: Repos 48h, bilan sanguin à jeun, consultation de contrôle dans 15 jours..."
                ></textarea>
              </mat-form-field>

              <mat-form-field appearance="outline" class="full-width">
                <mat-label>Notes complémentaires (optionnel)</mat-label>
                <textarea
                  matInput
                  rows="2"
                  formControlName="notes"
                  placeholder="Observations internes complémentaires..."
                ></textarea>
              </mat-form-field>
            </div>

            <div class="form-actions">
              <a mat-stroked-button routerLink="/consultations">
                <mat-icon>arrow_back</mat-icon>
                Retour à la liste
              </a>

              <button
                *ngIf="!isEditMode"
                mat-stroked-button
                type="button"
                (click)="onReset()"
                [disabled]="saving"
              >
                <mat-icon>restart_alt</mat-icon>
                Réinitialiser
              </button>

              <button
                mat-raised-button
                color="primary"
                type="submit"
                [disabled]="consultationForm.invalid || saving"
              >
                <mat-spinner *ngIf="saving" diameter="20"></mat-spinner>
                <ng-container *ngIf="!saving">
                  <mat-icon>save</mat-icon>
                  {{ isEditMode ? 'Enregistrer les modifications' : 'Enregistrer la consultation' }}
                </ng-container>
              </button>
            </div>
          </form>
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: [`
    .consultation-wrapper {
      max-width: 980px;
      margin: 0 auto;
    }
    .consultation-card {
      padding: 1rem;
    }
    .consultation-form {
      display: flex;
      flex-direction: column;
      gap: 1.25rem;
      margin-top: 1rem;
    }
    .section-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0.25rem 0 0;
      color: #1e3a5f;
      font-size: 1.05rem;
      font-weight: 600;
      flex-wrap: wrap;
    }
    .bmi-badge {
      margin-left: auto;
      font-size: 0.82rem;
      font-weight: 600;
      padding: 3px 10px;
      border-radius: 999px;
      background: #e3f2fd;
      color: #0d47a1;
    }
    .form-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 0.75rem 1rem;
    }
    .vitals-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
      gap: 0.75rem 1rem;
    }
    .clinical-fields {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
    }
    .full-width {
      width: 100%;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      flex-wrap: wrap;
      margin-top: 0.5rem;
    }
    .loading-box {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem 0;
      color: #627d98;
    }
    .success-banner,
    .error-banner {
      display: flex;
      align-items: flex-start;
      gap: 0.65rem;
      padding: 0.9rem 1rem;
      border-radius: 6px;
      margin-top: 1rem;
      font-size: 0.92rem;
    }
    .success-banner {
      background: #e8f5e9;
      color: #1b5e20;
    }
    .error-banner {
      background: #ffebee;
      color: #b71c1c;
    }
    .banner-links {
      display: flex;
      gap: 0.5rem;
      flex-wrap: wrap;
      margin-top: 0.6rem;
    }
    .error-list {
      margin: 0.35rem 0 0 1rem;
      padding: 0;
    }
  `]
})
export class ConsultationFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly consultationService = inject(ConsultationService);
  private readonly patientService = inject(PatientService);
  private readonly rdvService = inject(RendezVousService);
  private readonly notification = inject(NotificationService);

  readonly todayIso = new Date().toISOString().split('T')[0];

  patients: Patient[] = [];
  eligibleRendezVous: RendezVous[] = [];
  editId: string | null = null;
  loadingInitial = false;
  saving = false;
  errorMessage = '';
  errorDetails: string[] = [];
  savedConsultation: Consultation | null = null;

  readonly consultationForm = this.fb.group({
    rendezVousId: [''],
    patientId: ['', [Validators.required]],
    consultationDate: [this.todayIso],
    motif: ['', [Validators.maxLength(300)]],
    vitalSigns: this.fb.group({
      bloodPressure: ['', [Validators.pattern(/^\d{2,3}\/\d{2,3}$/)]],
      heartRate: [null as number | null, [Validators.min(20), Validators.max(250)]],
      temperature: [null as number | null, [Validators.min(30), Validators.max(45)]],
      weight: [null as number | null, [Validators.min(0.5), Validators.max(400)]],
      height: [null as number | null, [Validators.min(30), Validators.max(260)]]
    }),
    symptoms: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(2000)]],
    diagnosis: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(1000)]],
    clinicalReport: ['', [Validators.required, Validators.minLength(5), Validators.maxLength(5000)]],
    recommendations: ['', [Validators.maxLength(2000)]],
    notes: ['', [Validators.maxLength(2000)]]
  });

  get isEditMode(): boolean {
    return Boolean(this.editId);
  }

  get computedBmi(): string | null {
    const weight = Number(this.consultationForm.get('vitalSigns.weight')?.value);
    const height = Number(this.consultationForm.get('vitalSigns.height')?.value);
    if (!Number.isFinite(weight) || !Number.isFinite(height) || weight <= 0 || height <= 0) {
      return null;
    }
    const meters = height / 100;
    return (weight / (meters * meters)).toFixed(1);
  }

  ngOnInit(): void {
    this.editId = this.route.snapshot.paramMap.get('id');

    if (this.editId) {
      this.consultationForm.get('patientId')?.clearValidators();
      this.consultationForm.get('patientId')?.updateValueAndValidity();
      this.loadConsultationForEdit(this.editId);
      return;
    }

    this.loadCreateDependencies();
  }

  private loadCreateDependencies(): void {
    this.loadingInitial = true;
    const preselectedRdvId = this.route.snapshot.queryParamMap.get('rendezVousId') || '';
    const preselectedPatientId = this.route.snapshot.queryParamMap.get('patientId') || '';

    this.patientService.listPatients({ limit: 100 }).subscribe({
      next: (res) => {
        this.patients = res.data.patients || [];
        if (preselectedPatientId) {
          this.consultationForm.patchValue({ patientId: preselectedPatientId });
        }
      }
    });

    this.rdvService.listRendezVous({ limit: 50 }).subscribe({
      next: (res) => {
        this.eligibleRendezVous = (res.data.rendezVous || []).filter(
          (r) => r.status === 'confirme' || r.status === 'en_attente' || r._id === preselectedRdvId
        );
        if (preselectedRdvId) {
          this.consultationForm.patchValue({ rendezVousId: preselectedRdvId });
          this.onRendezVousChange(preselectedRdvId);
        }
        this.loadingInitial = false;
      },
      error: () => {
        this.loadingInitial = false;
      }
    });
  }

  private loadConsultationForEdit(id: string): void {
    this.loadingInitial = true;
    this.consultationService.getConsultationById(id).subscribe({
      next: (res) => {
        const c = res.data.consultation;
        const dateStr = c.consultationDate
          ? new Date(c.consultationDate).toISOString().split('T')[0]
          : this.todayIso;
        this.consultationForm.patchValue({
          consultationDate: dateStr,
          motif: c.motif || '',
          symptoms: c.symptoms || '',
          diagnosis: c.diagnosis || '',
          clinicalReport: c.clinicalReport || '',
          recommendations: c.recommendations || '',
          notes: c.notes || '',
          vitalSigns: {
            bloodPressure: c.vitalSigns?.bloodPressure || '',
            heartRate: c.vitalSigns?.heartRate ?? null,
            temperature: c.vitalSigns?.temperature ?? null,
            weight: c.vitalSigns?.weight ?? null,
            height: c.vitalSigns?.height ?? null
          }
        });
        this.loadingInitial = false;
      },
      error: (err) => {
        this.loadingInitial = false;
        this.errorMessage = err?.error?.message || 'Impossible de charger cette consultation.';
      }
    });
  }

  onRendezVousChange(rdvId: string): void {
    if (!rdvId) {
      return;
    }
    const found = this.eligibleRendezVous.find((r) => r._id === rdvId);
    if (!found) {
      return;
    }
    const patientId =
      typeof found.patientId === 'object' && found.patientId
        ? found.patientId._id
        : String(found.patientId || '');
    if (patientId) {
      this.consultationForm.patchValue({ patientId });
    }
    if (!this.consultationForm.get('motif')?.value && found.reason) {
      this.consultationForm.patchValue({ motif: found.reason });
    }
  }

  formatRdvOption(rdv: RendezVous): string {
    const patientName =
      typeof rdv.patientId === 'object' && rdv.patientId
        ? `${rdv.patientId.firstName} ${rdv.patientId.lastName}`
        : rdv.patient
          ? `${rdv.patient.firstName} ${rdv.patient.lastName}`
          : 'Patient';
    return `${rdv.date} ${rdv.startTime} — ${patientName}${rdv.reason ? ` (${rdv.reason})` : ''}`;
  }

  private buildVitalSignsPayload(): VitalSigns {
    const v = this.consultationForm.getRawValue().vitalSigns;
    return {
      bloodPressure: (v?.bloodPressure || '').trim(),
      heartRate: v?.heartRate !== null && v?.heartRate !== undefined && String(v.heartRate) !== '' ? Number(v.heartRate) : null,
      temperature:
        v?.temperature !== null && v?.temperature !== undefined && String(v.temperature) !== ''
          ? Number(v.temperature)
          : null,
      weight: v?.weight !== null && v?.weight !== undefined && String(v.weight) !== '' ? Number(v.weight) : null,
      height: v?.height !== null && v?.height !== undefined && String(v.height) !== '' ? Number(v.height) : null
    };
  }

  onSubmit(): void {
    if (this.consultationForm.invalid || this.saving) {
      this.consultationForm.markAllAsTouched();
      return;
    }

    this.saving = true;
    this.errorMessage = '';
    this.errorDetails = [];
    this.savedConsultation = null;

    const raw = this.consultationForm.getRawValue();
    const vitalSigns = this.buildVitalSignsPayload();

    if (this.editId) {
      const updatePayload: UpdateConsultationPayload = {
        consultationDate: raw.consultationDate || undefined,
        motif: (raw.motif || '').trim(),
        symptoms: (raw.symptoms || '').trim(),
        diagnosis: (raw.diagnosis || '').trim(),
        clinicalReport: (raw.clinicalReport || '').trim(),
        recommendations: (raw.recommendations || '').trim(),
        notes: (raw.notes || '').trim(),
        vitalSigns
      };

      this.consultationService.updateConsultation(this.editId, updatePayload).subscribe({
        next: (res) => {
          this.saving = false;
          this.savedConsultation = res.data.consultation;
          this.notification.success(res.message || 'Consultation mise à jour avec succès');
        },
        error: (err) => {
          this.saving = false;
          this.errorMessage = err?.error?.message || 'Erreur lors de la mise à jour.';
          this.errorDetails = Array.isArray(err?.error?.details) ? err.error.details : [];
        }
      });
      return;
    }

    const createPayload: CreateConsultationPayload = {
      rendezVousId: raw.rendezVousId ? raw.rendezVousId : null,
      patientId: raw.patientId || undefined,
      consultationDate: raw.consultationDate || undefined,
      motif: (raw.motif || '').trim(),
      symptoms: (raw.symptoms || '').trim(),
      diagnosis: (raw.diagnosis || '').trim(),
      clinicalReport: (raw.clinicalReport || '').trim(),
      recommendations: (raw.recommendations || '').trim(),
      notes: (raw.notes || '').trim(),
      vitalSigns
    };

    this.consultationService.createConsultation(createPayload).subscribe({
      next: (res) => {
        this.saving = false;
        this.savedConsultation = res.data.consultation;
        this.notification.success(res.message || 'Consultation médicale enregistrée avec succès');
        this.consultationForm.reset({
          rendezVousId: '',
          patientId: '',
          consultationDate: this.todayIso,
          motif: '',
          symptoms: '',
          diagnosis: '',
          clinicalReport: '',
          recommendations: '',
          notes: ''
        });
      },
      error: (err) => {
        this.saving = false;
        this.errorMessage =
          err?.error?.message || "Erreur lors de l'enregistrement de la consultation.";
        this.errorDetails = Array.isArray(err?.error?.details) ? err.error.details : [];
      }
    });
  }

  onReset(): void {
    this.errorMessage = '';
    this.errorDetails = [];
    this.savedConsultation = null;
    this.consultationForm.reset({
      rendezVousId: '',
      patientId: '',
      consultationDate: this.todayIso,
      motif: '',
      symptoms: '',
      diagnosis: '',
      clinicalReport: '',
      recommendations: '',
      notes: ''
    });
  }
}
