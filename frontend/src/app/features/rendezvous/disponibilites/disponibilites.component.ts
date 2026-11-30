import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';

import { Disponibilite, WEEK_DAYS } from '../../../core/models/disponibilite.model';
import { DisponibiliteService } from '../../../core/services/disponibilite.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-disponibilites',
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
    MatSlideToggleModule,
    MatTableModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="header-block">
      <h2 class="page-title">
        <mat-icon color="primary">schedule</mat-icon>
        Configuration des disponibilités
      </h2>
      <p class="page-subtitle">
        Définissez vos plages horaires hebdomadaires et la durée de chaque créneau de consultation.
      </p>
    </div>

    <mat-card class="form-card">
      <h3>{{ editingId ? 'Modifier la plage horaire' : 'Ajouter une plage horaire' }}</h3>

      <form [formGroup]="form" (ngSubmit)="onSubmit()" class="dispo-form">
        <mat-form-field appearance="outline">
          <mat-label>Jour de la semaine</mat-label>
          <mat-select formControlName="dayOfWeek">
            <mat-option *ngFor="let day of weekDays" [value]="day.value">
              {{ day.label }}
            </mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Heure de début</mat-label>
          <input matInput type="time" formControlName="startTime" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Heure de fin</mat-label>
          <input matInput type="time" formControlName="endTime" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Durée du créneau</mat-label>
          <mat-select formControlName="slotDurationMinutes">
            <mat-option *ngFor="let dur of slotDurations" [value]="dur">
              {{ dur }} minutes
            </mat-option>
          </mat-select>
        </mat-form-field>

        <div class="toggle-wrap">
          <mat-slide-toggle formControlName="isActive" color="primary">
            Plage active
          </mat-slide-toggle>
        </div>

        <div class="form-actions">
          <button mat-raised-button color="primary" type="submit" [disabled]="form.invalid || saving">
            <mat-icon>{{ editingId ? 'save' : 'add' }}</mat-icon>
            {{ editingId ? 'Enregistrer' : 'Ajouter' }}
          </button>
          <button *ngIf="editingId" mat-stroked-button type="button" (click)="cancelEdit()">
            Annuler
          </button>
        </div>
      </form>
    </mat-card>

    <mat-card class="list-card">
      <h3>Plages horaires configurées</h3>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="36"></mat-spinner>
        <span>Chargement des disponibilités...</span>
      </div>

      <div *ngIf="!loading && disponibilites.length === 0" class="empty-state">
        <mat-icon>event_busy</mat-icon>
        <p>Aucune disponibilité configurée. Les horaires cliniques par défaut s'appliquent.</p>
      </div>

      <div *ngIf="!loading && disponibilites.length > 0" class="table-wrapper">
        <table mat-table [dataSource]="disponibilites" class="dispo-table">
          <ng-container matColumnDef="day">
            <th mat-header-cell *matHeaderCellDef>Jour</th>
            <td mat-cell *matCellDef="let d">
              <strong>{{ getDayLabel(d.dayOfWeek) }}</strong>
            </td>
          </ng-container>

          <ng-container matColumnDef="hours">
            <th mat-header-cell *matHeaderCellDef>Horaires</th>
            <td mat-cell *matCellDef="let d">
              <span class="time-pill">{{ d.startTime }} – {{ d.endTime }}</span>
            </td>
          </ng-container>

          <ng-container matColumnDef="duration">
            <th mat-header-cell *matHeaderCellDef>Durée créneau</th>
            <td mat-cell *matCellDef="let d">{{ d.slotDurationMinutes }} min</td>
          </ng-container>

          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Statut</th>
            <td mat-cell *matCellDef="let d">
              <span [class]="d.isActive ? 'badge-active' : 'badge-inactive'">
                {{ d.isActive ? 'Actif' : 'Inactif' }}
              </span>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef>Actions</th>
            <td mat-cell *matCellDef="let d" class="actions-cell">
              <button mat-button color="primary" type="button" (click)="startEdit(d)">
                <mat-icon>edit</mat-icon>
                Modifier
              </button>
              <button mat-button color="warn" type="button" (click)="onDelete(d)">
                <mat-icon>delete</mat-icon>
                Supprimer
              </button>
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
        </table>
      </div>
    </mat-card>
  `,
  styles: [`
    .header-block {
      margin-bottom: 1.25rem;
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
    .form-card,
    .list-card {
      padding: 1.5rem;
      margin-bottom: 1.25rem;
    }
    .form-card h3,
    .list-card h3 {
      margin: 0 0 1rem;
    }
    .dispo-form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 1rem;
      align-items: center;
    }
    .toggle-wrap {
      display: flex;
      align-items: center;
      padding-bottom: 1rem;
    }
    .form-actions {
      display: flex;
      gap: 0.5rem;
      padding-bottom: 1rem;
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
    .dispo-table {
      width: 100%;
    }
    .time-pill {
      font-family: monospace;
      font-weight: 600;
      background: #e8eaf6;
      color: #303f9f;
      padding: 4px 10px;
      border-radius: 6px;
    }
    .badge-active {
      background: #e8f5e9;
      color: #2e7d32;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.8rem;
    }
    .badge-inactive {
      background: #eceff1;
      color: #455a64;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.8rem;
    }
    .actions-cell {
      display: flex;
      gap: 0.25rem;
      white-space: nowrap;
    }
  `]
})
export class DisponibilitesComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dispoService = inject(DisponibiliteService);
  private readonly notification = inject(NotificationService);

  readonly weekDays = WEEK_DAYS;
  readonly slotDurations = [15, 20, 30, 45, 60];
  readonly displayedColumns = ['day', 'hours', 'duration', 'status', 'actions'];

  disponibilites: Disponibilite[] = [];
  editingId: string | null = null;
  loading = false;
  saving = false;

  readonly form = this.fb.nonNullable.group({
    dayOfWeek: [1, Validators.required],
    startTime: ['09:00', Validators.required],
    endTime: ['12:30', Validators.required],
    slotDurationMinutes: [30, Validators.required],
    isActive: [true]
  });

  ngOnInit(): void {
    this.loadDisponibilites();
  }

  loadDisponibilites(): void {
    this.loading = true;
    this.dispoService.list({ includeInactive: true }).subscribe({
      next: (res) => {
        this.disponibilites = res.data.disponibilites;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
      }
    });
  }

  onSubmit(): void {
    if (this.form.invalid) {
      return;
    }
    this.saving = true;
    const payload = this.form.getRawValue();

    const request$ = this.editingId
      ? this.dispoService.update(this.editingId, payload)
      : this.dispoService.create(payload);

    request$.subscribe({
      next: () => {
        this.notification.success(
          this.editingId
            ? 'Disponibilité mise à jour avec succès.'
            : 'Disponibilité ajoutée avec succès.'
        );
        this.saving = false;
        this.cancelEdit();
        this.loadDisponibilites();
      },
      error: () => {
        this.saving = false;
      }
    });
  }

  startEdit(item: Disponibilite): void {
    this.editingId = item._id || item.id || null;
    this.form.patchValue({
      dayOfWeek: item.dayOfWeek,
      startTime: item.startTime,
      endTime: item.endTime,
      slotDurationMinutes: item.slotDurationMinutes,
      isActive: item.isActive
    });
  }

  cancelEdit(): void {
    this.editingId = null;
    this.form.reset({
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '12:30',
      slotDurationMinutes: 30,
      isActive: true
    });
  }

  onDelete(item: Disponibilite): void {
    const id = item._id || item.id;
    if (!id) return;
    if (!confirm(`Supprimer la plage ${this.getDayLabel(item.dayOfWeek)} (${item.startTime}–${item.endTime}) ?`)) {
      return;
    }
    this.dispoService.delete(id).subscribe({
      next: () => {
        this.notification.success('Disponibilité supprimée.');
        this.loadDisponibilites();
      }
    });
  }

  getDayLabel(day: number): string {
    return this.weekDays.find((d) => d.value === day)?.label || String(day);
  }
}
