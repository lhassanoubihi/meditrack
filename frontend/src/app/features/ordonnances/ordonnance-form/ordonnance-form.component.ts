import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import {
  FormArray,
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  Validators
} from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';

import { Consultation } from '../../../core/models/consultation.model';
import { Medicament } from '../../../core/models/medicament.model';
import { CreateOrdonnanceItemPayload } from '../../../core/models/ordonnance.model';
import { ConsultationService } from '../../../core/services/consultation.service';
import { MedicamentService } from '../../../core/services/medicament.service';
import { NotificationService } from '../../../core/services/notification.service';
import { OrdonnanceService } from '../../../core/services/ordonnance.service';

@Component({
  selector: 'app-ordonnance-form',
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
    MatProgressSpinnerModule,
    MatTooltipModule
  ],
  template: `
    <div class="top-actions">
      <a mat-stroked-button routerLink="/ordonnances">
        <mat-icon>arrow_back</mat-icon>
        Retour aux ordonnances
      </a>
    </div>

    <mat-card class="form-card">
      <div class="header-row">
        <div>
          <h2 class="page-title">
            <mat-icon color="primary">medication</mat-icon>
            Nouvelle ordonnance numérique
          </h2>
          <p class="page-subtitle">
            Rédigez une prescription structurée liée à une consultation médicale avec lignes dynamiques de médicaments.
          </p>
        </div>
      </div>

      <div *ngIf="loadingData" class="loading-box">
        <mat-spinner diameter="34"></mat-spinner>
        <span>Chargement des consultations et du catalogue pharmacie...</span>
      </div>

      <form
        *ngIf="!loadingData"
        [formGroup]="ordonnanceForm"
        (ngSubmit)="onSubmit()"
        class="ordonnance-form"
      >
        <section class="section-block">
          <h3 class="section-title">
            <mat-icon>assignment</mat-icon>
            Consultation associée
          </h3>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Sélectionner la consultation *</mat-label>
            <mat-select formControlName="consultationId">
              <mat-option *ngFor="let c of consultations" [value]="c._id">
                {{ formatConsultationOption(c) }}
              </mat-option>
            </mat-select>
            <mat-error *ngIf="ordonnanceForm.get('consultationId')?.hasError('required')">
              La consultation associée est obligatoire.
            </mat-error>
          </mat-form-field>

          <div *ngIf="selectedConsultation" class="consultation-summary">
            <div>
              <strong>Patient :</strong> {{ getPatientLabel(selectedConsultation) }}
            </div>
            <div>
              <strong>Diagnostic :</strong> {{ selectedConsultation.diagnosis }}
            </div>
            <div>
              <strong>Date :</strong>
              {{ selectedConsultation.consultationDate | date: 'dd/MM/yyyy HH:mm' }}
            </div>
          </div>

          <div *ngIf="consultations.length === 0" class="warning-box">
            <mat-icon>info</mat-icon>
            <span>
              Aucune consultation disponible.
              <a routerLink="/consultations/new">Créez d'abord une consultation médicale</a>
              avant d'émettre une ordonnance.
            </span>
          </div>
        </section>

        <mat-divider></mat-divider>

        <section class="section-block">
          <div class="items-header">
            <h3 class="section-title">
              <mat-icon>format_list_numbered</mat-icon>
              Médicaments prescrits ({{ itemsArray.length }})
            </h3>

            <button
              mat-stroked-button
              color="primary"
              type="button"
              (click)="addItem()"
              [disabled]="itemsArray.length >= 30"
            >
              <mat-icon>add</mat-icon>
              Ajouter un médicament
            </button>
          </div>

          <div formArrayName="items" class="items-list">
            <div
              *ngFor="let itemGroup of itemControls; let i = index"
              [formGroupName]="i"
              class="item-card"
            >
              <div class="item-card-header">
                <span class="line-badge">Ligne {{ i + 1 }}</span>

                <span
                  *ngIf="getSelectedMedicament(i) as med"
                  class="stock-pill"
                  [class.low-stock]="med.isLowStock || med.quantity <= med.minThreshold"
                >
                  Stock pharmacie : {{ med.quantity }} u.
                  <ng-container *ngIf="med.isLowStock || med.quantity <= med.minThreshold">
                    (seuil bas)
                  </ng-container>
                </span>

                <button
                  mat-icon-button
                  color="warn"
                  type="button"
                  (click)="removeItem(i)"
                  [disabled]="itemsArray.length <= 1"
                  matTooltip="Supprimer cette ligne"
                  aria-label="Supprimer cette ligne"
                >
                  <mat-icon>delete</mat-icon>
                </button>
              </div>

              <div class="item-grid">
                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Catalogue pharmacie (optionnel)</mat-label>
                  <mat-select
                    formControlName="medicamentId"
                    (selectionChange)="onMedicamentSelected(i, $event.value)"
                  >
                    <mat-option [value]="''">— Saisie libre (hors catalogue) —</mat-option>
                    <mat-option *ngFor="let m of medicaments" [value]="m._id || m.id">
                      {{ m.name }}{{ m.dosage ? ' — ' + m.dosage : '' }} ({{ m.form }} · Stock : {{ m.quantity }})
                    </mat-option>
                  </mat-select>
                </mat-form-field>

                <mat-form-field appearance="outline" class="span-2">
                  <mat-label>Nom du médicament *</mat-label>
                  <input
                    matInput
                    formControlName="medicationName"
                    placeholder="Ex: Amoxicilline 500 mg"
                  />
                  <mat-error *ngIf="itemGroup.get('medicationName')?.hasError('required')">
                    Le nom du médicament est obligatoire.
                  </mat-error>
                  <mat-error *ngIf="itemGroup.get('medicationName')?.hasError('minlength')">
                    Minimum 2 caractères.
                  </mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Posologie *</mat-label>
                  <input
                    matInput
                    formControlName="dosage"
                    placeholder="Ex: 1 gélule"
                  />
                  <mat-error *ngIf="itemGroup.get('dosage')?.hasError('required')">
                    La posologie est obligatoire.
                  </mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Fréquence</mat-label>
                  <input
                    matInput
                    formControlName="frequency"
                    placeholder="Ex: 3 fois par jour"
                  />
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Durée *</mat-label>
                  <input
                    matInput
                    formControlName="duration"
                    placeholder="Ex: 7 jours"
                  />
                  <mat-error *ngIf="itemGroup.get('duration')?.hasError('required')">
                    La durée est obligatoire.
                  </mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline">
                  <mat-label>Quantité (boîtes/unités) *</mat-label>
                  <input
                    matInput
                    type="number"
                    min="1"
                    max="500"
                    formControlName="quantity"
                  />
                  <mat-error *ngIf="itemGroup.get('quantity')?.invalid">
                    Entier entre 1 et 500.
                  </mat-error>
                </mat-form-field>

                <mat-form-field appearance="outline" class="span-4">
                  <mat-label>Instructions particulières</mat-label>
                  <input
                    matInput
                    formControlName="instructions"
                    placeholder="Ex: À prendre au milieu des repas avec un grand verre d'eau"
                  />
                </mat-form-field>
              </div>
            </div>
          </div>
        </section>

        <mat-divider></mat-divider>

        <section class="section-block">
          <h3 class="section-title">
            <mat-icon>notes</mat-icon>
            Notes & recommandations générales
          </h3>

          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Notes pour le patient ou le pharmacien</mat-label>
            <textarea
              matInput
              rows="3"
              formControlName="notes"
              placeholder="Ex: Contrôle clinique à prévoir dans 10 jours. Ne pas interrompre le traitement antibiotique."
            ></textarea>
          </mat-form-field>
        </section>

        <div class="form-actions">
          <a mat-stroked-button routerLink="/ordonnances">Annuler</a>
          <button
            mat-raised-button
            color="primary"
            type="submit"
            [disabled]="submitting || ordonnanceForm.invalid || consultations.length === 0"
          >
            <mat-spinner *ngIf="submitting" diameter="18" class="btn-spinner"></mat-spinner>
            <mat-icon *ngIf="!submitting">check_circle</mat-icon>
            {{ submitting ? 'Enregistrement...' : 'Émettre l\'ordonnance' }}
          </button>
        </div>
      </form>
    </mat-card>
  `,
  styles: [`
    .top-actions {
      margin-bottom: 1rem;
    }
    .form-card {
      padding: 1.5rem;
      max-width: 1080px;
    }
    .page-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .page-subtitle {
      margin: 0.25rem 0 1rem;
      color: #627d98;
      font-size: 0.92rem;
    }
    .loading-box {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem 0;
      color: #486581;
    }
    .section-block {
      padding: 1.25rem 0;
    }
    .section-title {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      margin: 0 0 1rem;
      font-size: 1.05rem;
      color: #102a43;
    }
    .items-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
    }
    .items-header .section-title {
      margin-bottom: 0;
    }
    .full-width {
      width: 100%;
    }
    .consultation-summary {
      display: flex;
      flex-wrap: wrap;
      gap: 1.25rem;
      padding: 0.85rem 1rem;
      border-radius: 8px;
      background: #f0f4f8;
      color: #243b53;
      font-size: 0.92rem;
    }
    .warning-box {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.85rem 1rem;
      border-radius: 8px;
      background: #fffbeb;
      border: 1px solid #f59e0b;
      color: #92400e;
      margin-top: 0.5rem;
    }
    .items-list {
      display: flex;
      flex-direction: column;
      gap: 1rem;
    }
    .item-card {
      border: 1px solid #d9e2ec;
      border-radius: 10px;
      padding: 1rem 1rem 0.5rem;
      background: #fafcfe;
    }
    .item-card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .line-badge {
      background: #1d4ed8;
      color: #ffffff;
      font-weight: 600;
      font-size: 0.8rem;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
    }
    .stock-pill {
      margin-right: auto;
      font-size: 0.82rem;
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      background: #ecfdf5;
      color: #065f46;
      border: 1px solid #a7f3d0;
    }
    .stock-pill.low-stock {
      background: #fef3c7;
      color: #92400e;
      border-color: #fcd34d;
    }
    .item-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 0.75rem;
    }
    .span-2 {
      grid-column: span 2;
    }
    .span-4 {
      grid-column: span 4;
    }
    .form-actions {
      display: flex;
      justify-content: flex-end;
      gap: 0.75rem;
      margin-top: 1.25rem;
    }
    .btn-spinner {
      display: inline-block;
      margin-right: 0.5rem;
    }
    @media (max-width: 768px) {
      .item-grid {
        grid-template-columns: 1fr;
      }
      .span-2,
      .span-4 {
        grid-column: span 1;
      }
    }
  `]
})
export class OrdonnanceFormComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly consultationService = inject(ConsultationService);
  private readonly medicamentService = inject(MedicamentService);
  private readonly ordonnanceService = inject(OrdonnanceService);
  private readonly notification = inject(NotificationService);

  consultations: Consultation[] = [];
  medicaments: Medicament[] = [];
  loadingData = false;
  submitting = false;

  ordonnanceForm: FormGroup = this.fb.group({
    consultationId: ['', Validators.required],
    items: this.fb.array([this.createItemGroup()]),
    notes: ['', Validators.maxLength(2000)]
  });

  get itemsArray(): FormArray {
    return this.ordonnanceForm.get('items') as FormArray;
  }

  get itemControls(): FormGroup[] {
    return this.itemsArray.controls as FormGroup[];
  }

  get selectedConsultation(): Consultation | undefined {
    const id = this.ordonnanceForm.get('consultationId')?.value;
    return this.consultations.find((c) => c._id === id);
  }

  ngOnInit(): void {
    const preselectedConsultationId = this.route.snapshot.queryParamMap.get('consultationId');
    this.loadInitialData(preselectedConsultationId);
  }

  createItemGroup(): FormGroup {
    return this.fb.group({
      medicamentId: [''],
      medicationName: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(150)]],
      dosage: ['', [Validators.required, Validators.maxLength(150)]],
      frequency: ['', Validators.maxLength(150)],
      duration: ['', [Validators.required, Validators.maxLength(100)]],
      quantity: [1, [Validators.required, Validators.min(1), Validators.max(500)]],
      instructions: ['', Validators.maxLength(500)]
    });
  }

  addItem(): void {
    if (this.itemsArray.length < 30) {
      this.itemsArray.push(this.createItemGroup());
    }
  }

  removeItem(index: number): void {
    if (this.itemsArray.length > 1) {
      this.itemsArray.removeAt(index);
    }
  }

  onMedicamentSelected(index: number, medId: string): void {
    const group = this.itemsArray.at(index) as FormGroup;
    if (!medId) {
      return;
    }
    const med = this.medicaments.find((m) => (m._id || m.id) === medId);
    if (!med) {
      return;
    }
    const label = med.dosage ? `${med.name} ${med.dosage}` : med.name;
    group.patchValue({
      medicationName: label,
      dosage: group.get('dosage')?.value || (med.dosage ? `1 ${med.form.toLowerCase()} (${med.dosage})` : `1 ${med.form.toLowerCase()}`)
    });
  }

  getSelectedMedicament(index: number): Medicament | undefined {
    const medId = this.itemsArray.at(index)?.get('medicamentId')?.value;
    if (!medId) return undefined;
    return this.medicaments.find((m) => (m._id || m.id) === medId);
  }

  formatConsultationOption(c: Consultation): string {
    const dateStr = c.consultationDate
      ? new Date(c.consultationDate).toLocaleDateString('fr-FR')
      : '';
    return `${dateStr} — ${this.getPatientLabel(c)} — ${c.diagnosis}`;
  }

  getPatientLabel(c: Consultation): string {
    if (c.patientId && typeof c.patientId === 'object') {
      const cin = c.patientId.cin ? ` (${c.patientId.cin})` : '';
      return `${c.patientId.firstName} ${c.patientId.lastName}${cin}`;
    }
    return String(c.patientId || 'Patient');
  }

  onSubmit(): void {
    if (this.ordonnanceForm.invalid) {
      this.ordonnanceForm.markAllAsTouched();
      this.notification.warning('Veuillez compléter tous les champs obligatoires de l\'ordonnance.');
      return;
    }

    const raw = this.ordonnanceForm.value;
    const items: CreateOrdonnanceItemPayload[] = (raw.items || []).map(
      (line: Record<string, unknown>) => ({
        medicamentId: line['medicamentId'] ? String(line['medicamentId']) : null,
        medicationName: String(line['medicationName'] || '').trim(),
        dosage: String(line['dosage'] || '').trim(),
        frequency: String(line['frequency'] || '').trim(),
        duration: String(line['duration'] || '').trim(),
        quantity: Number(line['quantity'] || 1),
        instructions: String(line['instructions'] || '').trim()
      })
    );

    this.submitting = true;
    this.ordonnanceService
      .create({
        consultationId: raw.consultationId,
        items,
        notes: String(raw.notes || '').trim()
      })
      .subscribe({
        next: (res) => {
          this.submitting = false;
          this.notification.success(
            res.message || 'Ordonnance numérique émise avec succès.'
          );
          const createdId = res.data?.ordonnance?._id;
          if (createdId) {
            this.router.navigate(['/ordonnances', createdId]);
          } else {
            this.router.navigate(['/ordonnances']);
          }
        },
        error: (err) => {
          this.submitting = false;
          this.notification.error(
            err?.error?.message || 'Erreur lors de la création de l\'ordonnance.'
          );
        }
      });
  }

  private loadInitialData(preselectedConsultationId: string | null): void {
    this.loadingData = true;
    let pending = 2;
    const done = () => {
      pending -= 1;
      if (pending <= 0) {
        this.loadingData = false;
      }
    };

    this.consultationService.listConsultations({ limit: 100 }).subscribe({
      next: (res) => {
        this.consultations = res.data?.consultations || [];
        if (preselectedConsultationId) {
          const exists = this.consultations.some((c) => c._id === preselectedConsultationId);
          if (exists) {
            this.ordonnanceForm.patchValue({ consultationId: preselectedConsultationId });
          } else {
            this.consultationService.getConsultationById(preselectedConsultationId).subscribe({
              next: (detailRes) => {
                if (detailRes.data?.consultation) {
                  this.consultations = [detailRes.data.consultation, ...this.consultations];
                  this.ordonnanceForm.patchValue({ consultationId: preselectedConsultationId });
                }
              },
              error: () => {
                /* ignore if consultation not accessible */
              }
            });
          }
        }
        done();
      },
      error: () => {
        this.notification.error('Impossible de charger les consultations.');
        done();
      }
    });

    this.medicamentService.list({ limit: 100 }).subscribe({
      next: (res) => {
        this.medicaments = res.data?.medicaments || [];
        done();
      },
      error: () => {
        this.medicaments = [];
        done();
      }
    });
  }
}
