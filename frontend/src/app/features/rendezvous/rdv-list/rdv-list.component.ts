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
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';

import { RdvStatus, RendezVous } from '../../../core/models/rendezvous.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { RendezVousService } from '../../../core/services/rendezvous.service';

@Component({
  selector: 'app-rdv-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule
  ],
  template: `
    <mat-card class="rdv-list-card">
      <div class="header-row">
        <div>
          <h2 class="page-title">
            <mat-icon color="primary">event_note</mat-icon>
            Gestion des rendez-vous
          </h2>
          <p class="page-subtitle">
            Consultez vos rendez-vous et confirmez, refusez ou annulez les demandes en un clic.
          </p>
        </div>
      </div>

      <div class="filters-row">
        <mat-form-field appearance="outline">
          <mat-label>Statut</mat-label>
          <mat-select [(ngModel)]="statusFilter" (selectionChange)="onFilterChange()">
            <mat-option value="">Tous</mat-option>
            <mat-option value="en_attente">En attente</mat-option>
            <mat-option value="confirme">Confirmé</mat-option>
            <mat-option value="refuse">Refusé</mat-option>
            <mat-option value="annule">Annulé</mat-option>
            <mat-option value="termine">Terminé</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Date</mat-label>
          <input matInput type="date" [(ngModel)]="dateFilter" (change)="onFilterChange()" />
        </mat-form-field>

        <button mat-stroked-button type="button" (click)="resetFilters()">
          <mat-icon>refresh</mat-icon>
          Réinitialiser
        </button>
      </div>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="36"></mat-spinner>
        <span>Chargement des rendez-vous...</span>
      </div>

      <div *ngIf="!loading && rendezVousList.length === 0" class="empty-state">
        <mat-icon>event_busy</mat-icon>
        <p>Aucun rendez-vous trouvé pour ces critères.</p>
      </div>

      <div *ngIf="!loading && rendezVousList.length > 0" class="table-wrapper">
        <table mat-table [dataSource]="rendezVousList" class="rdv-table">
          <ng-container matColumnDef="date">
            <th mat-header-cell *matHeaderCellDef>Date & Heure</th>
            <td mat-cell *matCellDef="let r">
              <strong>{{ r.date }}</strong> · {{ r.startTime }}–{{ r.endTime }}
            </td>
          </ng-container>

          <ng-container matColumnDef="patient">
            <th mat-header-cell *matHeaderCellDef>Patient</th>
            <td mat-cell *matCellDef="let r">{{ getPatientLabel(r) }}</td>
          </ng-container>

          <ng-container matColumnDef="reason">
            <th mat-header-cell *matHeaderCellDef>Motif</th>
            <td mat-cell *matCellDef="let r">{{ r.reason || '—' }}</td>
          </ng-container>

          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Statut</th>
            <td mat-cell *matCellDef="let r">
              <div class="status-cell">
                <span class="status-pill" [ngClass]="'status-' + r.status">
                  {{ getStatusLabel(r.status) }}
                </span>
                <span *ngIf="isPastRendezVous(r)" class="past-pill">
                  Déjà passé
                </span>
              </div>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef>Actions</th>
            <td mat-cell *matCellDef="let r">
              <div class="actions-cell">
                <button
                  *ngIf="isMedicalStaff && r.status === 'en_attente' && !isPastRendezVous(r)"
                  mat-raised-button
                  color="primary"
                  type="button"
                  (click)="changeStatus(r, 'confirme')"
                >
                  <mat-icon>check</mat-icon>
                  Confirmer
                </button>
                <button
                  *ngIf="isMedicalStaff && r.status === 'en_attente' && !isPastRendezVous(r)"
                  mat-stroked-button
                  color="warn"
                  type="button"
                  (click)="changeStatus(r, 'refuse')"
                >
                  <mat-icon>close</mat-icon>
                  Refuser
                </button>
                <button
                  *ngIf="isMedicalStaff && r.status === 'confirme'"
                  mat-stroked-button
                  color="primary"
                  type="button"
                  (click)="changeStatus(r, 'termine')"
                >
                  <mat-icon>done_all</mat-icon>
                  Terminer
                </button>
                <a
                  *ngIf="canDocumentConsultation && (r.status === 'confirme' || r.status === 'termine')"
                  mat-raised-button
                  color="accent"
                  [routerLink]="['/consultations/new']"
                  [queryParams]="{ rendezVousId: r._id, patientId: getPatientId(r) }"
                >
                  <mat-icon>medical_information</mat-icon>
                  Consulter
                </a>
                <button
                  *ngIf="(r.status === 'en_attente' || r.status === 'confirme') && !isPastRendezVous(r)"
                  mat-button
                  color="warn"
                  type="button"
                  (click)="changeStatus(r, 'annule')"
                >
                  <mat-icon>cancel</mat-icon>
                  Annuler
                </button>
              </div>
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
        </table>
      </div>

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
    .rdv-list-card {
      padding: 1.5rem;
    }
    .page-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
    }
    .page-subtitle {
      margin: 0.25rem 0 1.25rem;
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
    .rdv-table {
      width: 100%;
    }
    .rdv-table th,
    .rdv-table td {
      vertical-align: middle;
      padding: 10px 12px;
    }
    .status-cell {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      flex-wrap: nowrap;
      white-space: nowrap;
    }
    .status-pill {
      padding: 3px 10px;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      white-space: nowrap;
    }
    .past-pill {
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 0.75rem;
      font-weight: 600;
      background: #fef2f2;
      color: #b91c1c;
      border: 1px solid #fecaca;
      white-space: nowrap;
    }
    .status-en_attente { background: #fff8e1; color: #f57f17; }
    .status-confirme { background: #e8f5e9; color: #2e7d32; }
    .status-refuse { background: #ffebee; color: #c62828; }
    .status-annule { background: #eceff1; color: #455a64; }
    .status-termine { background: #e8eaf6; color: #303f9f; }
    .actions-cell {
      display: flex;
      gap: 0.4rem;
      flex-wrap: nowrap;
      align-items: center;
      white-space: nowrap;
    }
  `]
})
export class RdvListComponent implements OnInit {
  private readonly rdvService = inject(RendezVousService);
  private readonly authService = inject(AuthService);
  private readonly notification = inject(NotificationService);

  readonly displayedColumns = ['date', 'patient', 'reason', 'status', 'actions'];

  rendezVousList: RendezVous[] = [];
  statusFilter = '';
  dateFilter = '';
  page = 1;
  limit = 10;
  total = 0;
  loading = false;

  get isMedicalStaff(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin' || role === 'infirmier';
  }

  get canDocumentConsultation(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin';
  }

  ngOnInit(): void {
    this.loadRendezVous();
  }

  loadRendezVous(): void {
    this.loading = true;
    this.rdvService
      .listRendezVous({
        status: this.statusFilter || undefined,
        date: this.dateFilter || undefined,
        page: this.page,
        limit: this.limit
      })
      .subscribe({
        next: (res) => {
          this.rendezVousList = res.data.rendezVous;
          this.total = res.data.pagination.total;
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  onFilterChange(): void {
    this.page = 1;
    this.loadRendezVous();
  }

  resetFilters(): void {
    this.statusFilter = '';
    this.dateFilter = '';
    this.page = 1;
    this.loadRendezVous();
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.limit = event.pageSize;
    this.loadRendezVous();
  }

  changeStatus(rdv: RendezVous, nextStatus: RdvStatus): void {
    this.rdvService.updateStatus(rdv._id, nextStatus).subscribe({
      next: () => {
        this.notification.success(`Rendez-vous mis à jour : ${this.getStatusLabel(nextStatus)}.`);
        this.loadRendezVous();
      }
    });
  }

  getPatientId(rdv: RendezVous): string {
    if (rdv.patientId && typeof rdv.patientId === 'object') {
      return rdv.patientId._id;
    }
    if (rdv.patient && rdv.patient._id) {
      return rdv.patient._id;
    }
    return typeof rdv.patientId === 'string' ? rdv.patientId : '';
  }

  getPatientLabel(rdv: RendezVous): string {
    if (rdv.patientId && typeof rdv.patientId === 'object') {
      return `${rdv.patientId.firstName} ${rdv.patientId.lastName}`;
    }
    if (rdv.patient) {
      return `${rdv.patient.firstName} ${rdv.patient.lastName}`;
    }
    return 'Patient';
  }

  isPastRendezVous(rdv: RendezVous): boolean {
    if (!rdv || !rdv.date) {
      return false;
    }
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const rdvDate = String(rdv.date).trim();
    if (rdvDate < todayStr) {
      return true;
    }
    if (rdvDate === todayStr && rdv.startTime) {
      const [h, m] = String(rdv.startTime).split(':').map(Number);
      if (Number.isFinite(h) && Number.isFinite(m)) {
        return h * 60 + m <= now.getHours() * 60 + now.getMinutes();
      }
    }
    return false;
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
}
