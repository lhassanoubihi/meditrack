import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import {
  DashboardConsultationItem,
  DashboardPersonRef,
  DashboardRendezVousItem,
  DashboardStatsData
} from '../../../core/models/stats.model';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { StatsService } from '../../../core/services/stats.service';

@Component({
  selector: 'app-doctor-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatDividerModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="dashboard-header">
      <div>
        <h2 class="page-title">
          <mat-icon color="primary">dashboard</mat-icon>
          {{ dashboardTitle }}
        </h2>
        <p class="page-subtitle">
          Vue synthétique de l'activité clinique
          <span *ngIf="dashboard">· Journée du {{ dashboard.referenceDate }}</span>
        </p>
      </div>

      <div class="header-actions">
        <button
          mat-stroked-button
          type="button"
          (click)="loadDashboard()"
          [disabled]="loading"
        >
          <mat-icon>refresh</mat-icon>
          Actualiser
        </button>

        <a mat-raised-button color="primary" routerLink="/consultations/new">
          <mat-icon>post_add</mat-icon>
          Nouvelle consultation
        </a>

        <a mat-stroked-button color="primary" routerLink="/ordonnances/new">
          <mat-icon>medication</mat-icon>
          Nouvelle ordonnance
        </a>

        <a mat-stroked-button routerLink="/stats/specialites">
          <mat-icon>bar_chart</mat-icon>
          Statistiques
        </a>
      </div>
    </div>

    <div *ngIf="loading" class="loading-box">
      <mat-spinner diameter="38"></mat-spinner>
      <span>Chargement des indicateurs du tableau de bord...</span>
    </div>

    <ng-container *ngIf="!loading && dashboard">
      <div class="kpi-grid">
        <a class="kpi-card kpi-blue" routerLink="/rendezvous/calendar">
          <div class="kpi-icon-box">
            <mat-icon>today</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">RDV aujourd'hui</span>
            <strong class="kpi-value" data-testid="kpi-rdv-today">{{ dashboard.kpis.rdvToday }}</strong>
            <span class="kpi-sub">
              {{ dashboard.kpis.rdvConfirmedToday }} confirmé(s) · {{ dashboard.kpis.rdvCompletedToday }} terminé(s)
            </span>
          </div>
        </a>

        <a
          class="kpi-card"
          [class.kpi-amber]="dashboard.kpis.rdvPending > 0"
          [class.kpi-slate]="dashboard.kpis.rdvPending === 0"
          routerLink="/rendezvous/list"
        >
          <div class="kpi-icon-box">
            <mat-icon>pending_actions</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">RDV en attente</span>
            <strong class="kpi-value" data-testid="kpi-rdv-pending">{{ dashboard.kpis.rdvPending }}</strong>
            <span class="kpi-sub">À confirmer ou traiter</span>
          </div>
        </a>

        <a class="kpi-card kpi-teal" routerLink="/patients">
          <div class="kpi-icon-box">
            <mat-icon>groups</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">
              {{ dashboard.scope === 'doctor' ? 'Patients suivis' : 'Patients actifs' }}
            </span>
            <strong class="kpi-value" data-testid="kpi-total-patients">{{ dashboard.kpis.totalPatients }}</strong>
            <span class="kpi-sub">
              {{ dashboard.kpis.totalActivePatients }} dossier(s) clinique actifs
            </span>
          </div>
        </a>

        <a class="kpi-card kpi-indigo" routerLink="/consultations">
          <div class="kpi-icon-box">
            <mat-icon>medical_information</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Consultations du mois</span>
            <strong class="kpi-value" data-testid="kpi-consultations-month">
              {{ dashboard.kpis.consultationsThisMonth }}
            </strong>
            <span class="kpi-sub">
              {{ dashboard.kpis.consultationsTotal }} au total · Mois {{ dashboard.month }}
            </span>
          </div>
        </a>

        <a class="kpi-card kpi-purple" routerLink="/ordonnances">
          <div class="kpi-icon-box">
            <mat-icon>receipt_long</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Ordonnances du mois</span>
            <strong class="kpi-value" data-testid="kpi-ordonnances-month">
              {{ dashboard.kpis.ordonnancesThisMonth }}
            </strong>
            <span class="kpi-sub">
              {{ dashboard.kpis.ordonnancesEmises }} émise(s) en attente pharmacie
            </span>
          </div>
        </a>

        <a
          class="kpi-card"
          [class.kpi-red]="dashboard.kpis.lowStockCount > 0"
          [class.kpi-green]="dashboard.kpis.lowStockCount === 0"
          routerLink="/pharmacy/stock"
        >
          <div class="kpi-icon-box">
            <mat-icon>{{ dashboard.kpis.lowStockCount > 0 ? 'warning_amber' : 'inventory_2' }}</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-label">Alertes stock pharmacie</span>
            <strong class="kpi-value" data-testid="kpi-low-stock">{{ dashboard.kpis.lowStockCount }}</strong>
            <span class="kpi-sub">
              {{ dashboard.kpis.lowStockCount > 0 ? 'Sous le seuil minimum' : 'Tous les stocks OK' }}
            </span>
          </div>
        </a>
      </div>

      <div class="panels-grid">
        <mat-card class="panel-card">
          <div class="panel-header">
            <h3>
              <mat-icon color="primary">event_note</mat-icon>
              Rendez-vous du jour ({{ dashboard.todayRendezVous.length }})
            </h3>
            <a mat-button color="primary" routerLink="/rendezvous/calendar">Voir le calendrier</a>
          </div>
          <mat-divider></mat-divider>

          <div *ngIf="dashboard.todayRendezVous.length === 0" class="empty-panel">
            <mat-icon>event_available</mat-icon>
            <p>Aucun rendez-vous programmé pour le {{ dashboard.referenceDate }}.</p>
          </div>

          <div *ngIf="dashboard.todayRendezVous.length > 0" class="list-rows">
            <div *ngFor="let rdv of dashboard.todayRendezVous" class="list-row">
              <div class="time-pill">{{ rdv.startTime }}</div>
              <div class="row-main">
                <strong>{{ getPersonLabel(rdv.patientId) }}</strong>
                <span class="row-sub">{{ rdv.reason || 'Consultation médicale' }}</span>
              </div>
              <span class="status-chip" [ngClass]="'rdv-' + rdv.status">
                {{ formatRdvStatus(rdv.status) }}
              </span>
              <a
                *ngIf="rdv.status !== 'termine'"
                mat-stroked-button
                color="primary"
                [routerLink]="['/consultations/new']"
                [queryParams]="{ rendezVousId: rdv._id, patientId: getPersonId(rdv.patientId) }"
              >
                Consulter
              </a>
            </div>
          </div>
        </mat-card>

        <mat-card class="panel-card">
          <div class="panel-header">
            <h3>
              <mat-icon color="primary">description</mat-icon>
              Consultations récentes ({{ dashboard.recentConsultations.length }})
            </h3>
            <a mat-button color="primary" routerLink="/consultations">Tout afficher</a>
          </div>
          <mat-divider></mat-divider>

          <div *ngIf="dashboard.recentConsultations.length === 0" class="empty-panel">
            <mat-icon>assignment</mat-icon>
            <p>Aucune consultation enregistrée récemment.</p>
          </div>

          <div *ngIf="dashboard.recentConsultations.length > 0" class="list-rows">
            <div *ngFor="let c of dashboard.recentConsultations" class="list-row">
              <div class="date-pill">{{ c.consultationDate | date: 'dd/MM' }}</div>
              <div class="row-main">
                <strong>{{ c.diagnosis }}</strong>
                <span class="row-sub">{{ getPersonLabel(c.patientId) }}</span>
              </div>
              <a
                mat-stroked-button
                color="accent"
                [routerLink]="['/ordonnances/new']"
                [queryParams]="{ consultationId: c._id }"
              >
                Ordonnance
              </a>
            </div>
          </div>
        </mat-card>
      </div>
    </ng-container>
  `,
  styles: [`
    .dashboard-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.5rem;
    }
    .page-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin: 0;
      color: #102a43;
    }
    .page-subtitle {
      margin: 0.25rem 0 0;
      color: #627d98;
      font-size: 0.92rem;
    }
    .header-actions {
      display: flex;
      gap: 0.6rem;
      flex-wrap: wrap;
    }
    .loading-box {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      padding: 2.5rem 0;
      color: #486581;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(245px, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .kpi-card {
      display: flex;
      align-items: center;
      gap: 1rem;
      padding: 1.15rem 1.25rem;
      border-radius: 12px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-left: 5px solid #1d4ed8;
      text-decoration: none;
      color: inherit;
      box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .kpi-card:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 16px rgba(15, 23, 42, 0.08);
    }
    .kpi-icon-box {
      width: 48px;
      height: 48px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #eff6ff;
      color: #1d4ed8;
      flex-shrink: 0;
    }
    .kpi-blue { border-left-color: #1d4ed8; }
    .kpi-blue .kpi-icon-box { background: #dbeafe; color: #1d4ed8; }
    .kpi-amber { border-left-color: #d97706; }
    .kpi-amber .kpi-icon-box { background: #fef3c7; color: #b45309; }
    .kpi-slate { border-left-color: #64748b; }
    .kpi-slate .kpi-icon-box { background: #f1f5f9; color: #475569; }
    .kpi-teal { border-left-color: #0d9488; }
    .kpi-teal .kpi-icon-box { background: #ccfbf1; color: #0f766e; }
    .kpi-indigo { border-left-color: #4f46e5; }
    .kpi-indigo .kpi-icon-box { background: #e0e7ff; color: #4338ca; }
    .kpi-purple { border-left-color: #7c3aed; }
    .kpi-purple .kpi-icon-box { background: #ede9fe; color: #6d28d9; }
    .kpi-red { border-left-color: #dc2626; }
    .kpi-red .kpi-icon-box { background: #fee2e2; color: #b91c1c; }
    .kpi-green { border-left-color: #16a34a; }
    .kpi-green .kpi-icon-box { background: #dcfce7; color: #15803d; }

    .kpi-body {
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .kpi-label {
      font-size: 0.82rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: #64748b;
    }
    .kpi-value {
      font-size: 1.85rem;
      line-height: 1.15;
      color: #0f172a;
      margin: 0.15rem 0;
    }
    .kpi-sub {
      font-size: 0.8rem;
      color: #627d98;
    }

    .panels-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: 1.25rem;
    }
    .panel-card {
      padding: 1.25rem;
    }
    .panel-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.75rem;
      margin-bottom: 0.75rem;
    }
    .panel-header h3 {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      margin: 0;
      font-size: 1.05rem;
      color: #102a43;
    }
    .empty-panel {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.5rem;
      padding: 2rem 1rem;
      color: #627d98;
      text-align: center;
    }
    .list-rows {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      margin-top: 0.85rem;
    }
    .list-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.65rem 0.8rem;
      border-radius: 8px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      flex-wrap: wrap;
    }
    .time-pill,
    .date-pill {
      font-family: monospace;
      font-weight: 700;
      font-size: 0.85rem;
      padding: 0.25rem 0.55rem;
      border-radius: 6px;
      background: #dbeafe;
      color: #1e40af;
    }
    .date-pill {
      background: #e0e7ff;
      color: #3730a3;
    }
    .row-main {
      display: flex;
      flex-direction: column;
      flex: 1;
      min-width: 140px;
    }
    .row-sub {
      font-size: 0.82rem;
      color: #627d98;
    }
    .status-chip {
      font-size: 0.76rem;
      font-weight: 600;
      padding: 0.2rem 0.6rem;
      border-radius: 999px;
    }
    .rdv-confirme { background: #dcfce7; color: #166534; }
    .rdv-en_attente { background: #fef3c7; color: #92400e; }
    .rdv-termine { background: #e0e7ff; color: #3730a3; }
  `]
})
export class DoctorDashboardComponent implements OnInit {
  private readonly statsService = inject(StatsService);
  private readonly authService = inject(AuthService);
  private readonly notification = inject(NotificationService);

  dashboard: DashboardStatsData | null = null;
  loading = false;

  get dashboardTitle(): string {
    const user = this.authService.getCurrentUser();
    if (user?.role === 'medecin') {
      return `Tableau de bord — Dr ${user.firstName} ${user.lastName}`;
    }
    return 'Tableau de bord clinique (KPI)';
  }

  ngOnInit(): void {
    this.loadDashboard();
  }

  loadDashboard(): void {
    this.loading = true;
    this.statsService.getDashboard().subscribe({
      next: (res) => {
        this.dashboard = res.data;
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        this.notification.error(
          err?.error?.message || 'Impossible de charger les statistiques du tableau de bord.'
        );
      }
    });
  }

  getPersonLabel(ref?: string | DashboardPersonRef): string {
    if (ref && typeof ref === 'object') {
      const cin = ref.cin ? ` (${ref.cin})` : '';
      return `${ref.firstName} ${ref.lastName}${cin}`;
    }
    return ref ? String(ref) : 'Patient';
  }

  getPersonId(ref?: string | DashboardPersonRef): string {
    if (ref && typeof ref === 'object') {
      return ref._id;
    }
    return ref ? String(ref) : '';
  }

  formatRdvStatus(status: string): string {
    const labels: Record<string, string> = {
      en_attente: 'En attente',
      confirme: 'Confirmé',
      termine: 'Terminé',
      annule: 'Annulé',
      refuse: 'Refusé'
    };
    return labels[status] || status;
  }
}
