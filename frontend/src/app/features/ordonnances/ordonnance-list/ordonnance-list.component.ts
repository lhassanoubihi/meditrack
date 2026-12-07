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

import {
  ORDONNANCE_STATUS_LABELS,
  Ordonnance,
  OrdonnanceStatus
} from '../../../core/models/ordonnance.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { OrdonnanceService } from '../../../core/services/ordonnance.service';

@Component({
  selector: 'app-ordonnance-list',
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
    <mat-card class="list-card">
      <div class="header-row">
        <div>
          <h2 class="page-title">
            <mat-icon color="primary">receipt_long</mat-icon>
            Ordonnances numériques
          </h2>
          <p class="page-subtitle">
            Consultez les prescriptions médicales émises, leur statut pharmaceutique et le détail des posologies.
          </p>
        </div>

        <a
          *ngIf="canCreate"
          mat-raised-button
          color="primary"
          routerLink="/ordonnances/new"
        >
          <mat-icon>add</mat-icon>
          Nouvelle ordonnance
        </a>
      </div>

      <div class="filters-row">
        <mat-form-field appearance="outline" class="search-field">
          <mat-label>Rechercher (référence, médicament, notes...)</mat-label>
          <input
            matInput
            [(ngModel)]="searchTerm"
            (keyup.enter)="onFilterChange()"
            placeholder="Ex: ORD-2026, Amoxicilline..."
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="status-field">
          <mat-label>Statut</mat-label>
          <mat-select [(ngModel)]="statusFilter" (selectionChange)="onFilterChange()">
            <mat-option value="">Tous les statuts</mat-option>
            <mat-option value="emise">Émise</mat-option>
            <mat-option value="validee">Validée</mat-option>
            <mat-option value="delivree">Délivrée</mat-option>
          </mat-select>
        </mat-form-field>

        <button mat-stroked-button color="primary" type="button" (click)="onFilterChange()">
          <mat-icon>search</mat-icon>
          Filtrer
        </button>
      </div>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="36"></mat-spinner>
        <span>Chargement des ordonnances...</span>
      </div>

      <div *ngIf="!loading && ordonnances.length === 0" class="empty-state">
        <mat-icon>receipt_long</mat-icon>
        <p>Aucune ordonnance trouvée.</p>
      </div>

      <div *ngIf="!loading && ordonnances.length > 0" class="table-wrapper">
        <table mat-table [dataSource]="ordonnances" class="ord-table">
          <ng-container matColumnDef="reference">
            <th mat-header-cell *matHeaderCellDef>Référence</th>
            <td mat-cell *matCellDef="let o">
              <strong class="ref-code">{{ o.reference || o._id.slice(-8).toUpperCase() }}</strong>
              <div class="sub-date">{{ o.issuedAt | date: 'dd/MM/yyyy HH:mm' }}</div>
            </td>
          </ng-container>

          <ng-container matColumnDef="patient">
            <th mat-header-cell *matHeaderCellDef>Patient</th>
            <td mat-cell *matCellDef="let o">{{ getPatientLabel(o) }}</td>
          </ng-container>

          <ng-container matColumnDef="doctor">
            <th mat-header-cell *matHeaderCellDef>Médecin</th>
            <td mat-cell *matCellDef="let o">{{ getDoctorLabel(o) }}</td>
          </ng-container>

          <ng-container matColumnDef="items">
            <th mat-header-cell *matHeaderCellDef>Médicaments</th>
            <td mat-cell *matCellDef="let o">
              <div class="meds-summary">
                <strong>{{ o.items?.length || 0 }} ligne(s)</strong>
                <span class="med-preview" *ngIf="o.items?.length">
                  {{ getMedicationsPreview(o) }}
                </span>
              </div>
            </td>
          </ng-container>

          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>Statut</th>
            <td mat-cell *matCellDef="let o">
              <span class="status-badge" [ngClass]="'status-' + o.status">
                {{ getStatusLabel(o.status) }}
              </span>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef>Actions</th>
            <td mat-cell *matCellDef="let o" class="actions-cell">
              <a mat-stroked-button color="primary" [routerLink]="['/ordonnances', o._id]">
                <mat-icon>visibility</mat-icon>
                Consulter
              </a>
              <button
                mat-stroked-button
                color="accent"
                type="button"
                (click)="onDownloadPdf(o)"
                [disabled]="downloadingId === o._id"
              >
                <mat-icon>picture_as_pdf</mat-icon>
                {{ downloadingId === o._id ? '...' : 'PDF' }}
              </button>
              <button
                *ngIf="canValidateOrDeliver && o.status === 'emise'"
                mat-raised-button
                color="primary"
                type="button"
                (click)="onChangeStatus(o, 'validee')"
              >
                <mat-icon>verified</mat-icon>
                Valider
              </button>
              <button
                *ngIf="canValidateOrDeliver && (o.status === 'emise' || o.status === 'validee')"
                mat-raised-button
                color="accent"
                type="button"
                (click)="onChangeStatus(o, 'delivree')"
              >
                <mat-icon>local_pharmacy</mat-icon>
                Délivrer
              </button>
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
      min-width: 260px;
      flex: 1;
      max-width: 440px;
    }
    .status-field {
      width: 200px;
    }
    .loading-box,
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2.5rem 1rem;
      color: #627d98;
    }
    .table-wrapper {
      overflow-x: auto;
    }
    .ord-table {
      width: 100%;
    }
    .ref-code {
      color: #102a43;
      font-family: monospace;
      font-size: 0.92rem;
    }
    .sub-date {
      font-size: 0.8rem;
      color: #627d98;
    }
    .meds-summary {
      display: flex;
      flex-direction: column;
    }
    .med-preview {
      font-size: 0.82rem;
      color: #627d98;
    }
    .status-badge {
      display: inline-block;
      padding: 0.22rem 0.7rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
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
    .actions-cell {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
    }
  `]
})
export class OrdonnanceListComponent implements OnInit {
  private readonly ordonnanceService = inject(OrdonnanceService);
  private readonly authService = inject(AuthService);
  private readonly notification = inject(NotificationService);

  displayedColumns = ['reference', 'patient', 'doctor', 'items', 'status', 'actions'];
  ordonnances: Ordonnance[] = [];
  loading = false;
  downloadingId: string | null = null;
  searchTerm = '';
  statusFilter: OrdonnanceStatus | '' = '';
  page = 1;
  limit = 10;
  total = 0;

  get canCreate(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'medecin' || role === 'admin';
  }

  get canValidateOrDeliver(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'pharmacien' || role === 'admin';
  }

  onChangeStatus(o: Ordonnance, nextStatus: 'validee' | 'delivree'): void {
    if (!o._id) return;
    this.ordonnanceService.updateStatus(o._id, nextStatus).subscribe({
      next: (res) => {
        this.notification.success(
          nextStatus === 'validee'
            ? 'Ordonnance validée avec succès.'
            : 'Ordonnance délivrée avec succès.'
        );
        const ordWithAlerts = res.data?.ordonnance as
          | (Ordonnance & { stockAlerts?: { name: string; quantity: number }[] })
          | undefined;
        if (ordWithAlerts?.stockAlerts && ordWithAlerts.stockAlerts.length > 0) {
          const names = ordWithAlerts.stockAlerts
            .map((a) => `${a.name} (${a.quantity})`)
            .join(', ');
          this.notification.warning(`Alerte seuil stock bas : ${names}`);
        }
        this.loadOrdonnances();
      }
    });
  }

  ngOnInit(): void {
    this.loadOrdonnances();
  }

  loadOrdonnances(): void {
    this.loading = true;
    this.ordonnanceService
      .list({
        search: this.searchTerm,
        status: this.statusFilter,
        page: this.page,
        limit: this.limit
      })
      .subscribe({
        next: (res) => {
          this.ordonnances = res.data?.ordonnances || [];
          this.total = res.data?.pagination?.total || 0;
          this.loading = false;
        },
        error: (err) => {
          this.loading = false;
          this.notification.error(
            err?.error?.message || 'Erreur lors du chargement des ordonnances.'
          );
        }
      });
  }

  onFilterChange(): void {
    this.page = 1;
    this.loadOrdonnances();
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.limit = event.pageSize;
    this.loadOrdonnances();
  }

  onDownloadPdf(o: Ordonnance): void {
    if (!o._id || this.downloadingId) {
      return;
    }
    this.downloadingId = o._id;
    const ref = o.reference || o._id;
    const filename = `ordonnance-${ref.replace(/[^A-Za-z0-9_-]/g, '')}.pdf`;

    this.ordonnanceService.downloadPdf(o._id).subscribe({
      next: (blob) => {
        this.ordonnanceService.savePdfBlob(blob, filename);
        this.downloadingId = null;
        this.notification.success('Ordonnance PDF téléchargée avec succès.');
      },
      error: () => {
        this.downloadingId = null;
        this.notification.error('Impossible de télécharger le PDF de cette ordonnance.');
      }
    });
  }

  getStatusLabel(status: OrdonnanceStatus): string {
    return ORDONNANCE_STATUS_LABELS[status] || status;
  }

  getPatientLabel(o: Ordonnance): string {
    if (o.patientId && typeof o.patientId === 'object') {
      return `${o.patientId.firstName} ${o.patientId.lastName}`;
    }
    return String(o.patientId || '—');
  }

  getDoctorLabel(o: Ordonnance): string {
    if (o.doctorId && typeof o.doctorId === 'object') {
      return `Dr ${o.doctorId.firstName} ${o.doctorId.lastName}`;
    }
    return String(o.doctorId || '—');
  }

  getMedicationsPreview(o: Ordonnance): string {
    const names = (o.items || []).slice(0, 2).map((i) => i.medicationName);
    const more = (o.items?.length || 0) > 2 ? ` +${o.items.length - 2}` : '';
    return `${names.join(', ')}${more}`;
  }
}
