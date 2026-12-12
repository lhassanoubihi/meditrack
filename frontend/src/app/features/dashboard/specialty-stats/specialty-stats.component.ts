import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  ViewChild,
  inject
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import Chart from 'chart.js/auto';

import { SpecialtyStatsData } from '../../../core/models/stats.model';
import { NotificationService } from '../../../core/services/notification.service';
import { StatsService } from '../../../core/services/stats.service';

const RDV_STATUS_LABELS: Record<string, string> = {
  en_attente: 'En attente',
  confirme: 'Confirmé',
  termine: 'Terminé',
  annule: 'Annulé',
  refuse: 'Refusé'
};

const RDV_STATUS_COLORS: Record<string, string> = {
  en_attente: '#F59E0B',
  confirme: '#10B981',
  termine: '#3B82F6',
  annule: '#EF4444',
  refuse: '#64748B'
};

@Component({
  selector: 'app-specialty-stats',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatDividerModule,
    MatTableModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="stats-header">
      <div>
        <h2 class="page-title">
          <mat-icon color="primary">bar_chart</mat-icon>
          Statistiques par spécialité & période
        </h2>
        <p class="page-subtitle">
          Analyse agrégée MongoDB des rendez-vous, consultations et statuts cliniques (Chart.js).
        </p>
      </div>

      <div class="header-actions">
        <a mat-stroked-button routerLink="/dashboard">
          <mat-icon>dashboard</mat-icon>
          Tableau de bord KPI
        </a>
        <button mat-raised-button color="primary" type="button" (click)="loadStats()" [disabled]="loading">
          <mat-icon>refresh</mat-icon>
          Actualiser
        </button>
      </div>
    </div>

    <mat-card class="filter-card">
      <div class="filters-row">
        <mat-form-field appearance="outline" class="date-field">
          <mat-label>Date début</mat-label>
          <input matInput type="date" [(ngModel)]="fromDate" />
        </mat-form-field>

        <mat-form-field appearance="outline" class="date-field">
          <mat-label>Date fin</mat-label>
          <input matInput type="date" [(ngModel)]="toDate" />
        </mat-form-field>

        <button mat-raised-button color="primary" type="button" (click)="loadStats()" [disabled]="loading">
          <mat-icon>filter_alt</mat-icon>
          Appliquer
        </button>

        <div class="presets">
          <button mat-stroked-button type="button" (click)="applyPreset('30d')">30 jours</button>
          <button mat-stroked-button type="button" (click)="applyPreset('90d')">90 jours</button>
          <button mat-stroked-button type="button" (click)="applyPreset('year')">Année en cours</button>
          <button mat-stroked-button type="button" (click)="applyPreset('all')">Tout</button>
        </div>
      </div>
    </mat-card>

    <div *ngIf="loading" class="loading-box">
      <mat-spinner diameter="38"></mat-spinner>
      <span>Calcul des agrégations statistiques...</span>
    </div>

    <ng-container *ngIf="!loading && stats">
      <div class="summary-grid">
        <mat-card class="summary-card accent-blue">
          <span class="summary-label">Total Rendez-vous</span>
          <strong class="summary-value" data-testid="total-rdv">{{ stats.totals.totalRendezVous }}</strong>
        </mat-card>

        <mat-card class="summary-card accent-teal">
          <span class="summary-label">Total Consultations</span>
          <strong class="summary-value" data-testid="total-consultations">
            {{ stats.totals.totalConsultations }}
          </strong>
        </mat-card>

        <mat-card class="summary-card accent-indigo">
          <span class="summary-label">Spécialités actives</span>
          <strong class="summary-value" data-testid="total-specialties">
            {{ stats.totals.specialtiesCount }}
          </strong>
        </mat-card>

        <mat-card class="summary-card accent-purple">
          <span class="summary-label">Médecins actifs</span>
          <strong class="summary-value" data-testid="total-doctors">{{ stats.totals.totalDoctors }}</strong>
        </mat-card>
      </div>

      <div class="charts-grid">
        <mat-card class="chart-card span-2">
          <h3>
            <mat-icon color="primary">stacked_bar_chart</mat-icon>
            Volume RDV & Consultations par spécialité
          </h3>
          <div class="chart-container" *ngIf="stats.bySpecialty.length > 0; else noSpecialtyData">
            <canvas #specialtyBarCanvas></canvas>
          </div>
          <ng-template #noSpecialtyData>
            <div class="empty-chart">Aucune donnée par spécialité sur cette période.</div>
          </ng-template>
        </mat-card>

        <mat-card class="chart-card">
          <h3>
            <mat-icon color="primary">donut_large</mat-icon>
            Répartition des statuts RDV
          </h3>
          <div class="chart-container" *ngIf="stats.rdvStatusDistribution.length > 0; else noStatusData">
            <canvas #statusDoughnutCanvas></canvas>
          </div>
          <ng-template #noStatusData>
            <div class="empty-chart">Aucun rendez-vous sur cette période.</div>
          </ng-template>
        </mat-card>

        <mat-card class="chart-card span-3">
          <h3>
            <mat-icon color="primary">show_chart</mat-icon>
            Évolution mensuelle (RDV vs Consultations)
          </h3>
          <div class="chart-container trend-container" *ngIf="stats.monthlyTrend.length > 0; else noTrendData">
            <canvas #monthlyTrendCanvas></canvas>
          </div>
          <ng-template #noTrendData>
            <div class="empty-chart">Aucune tendance mensuelle disponible sur cette période.</div>
          </ng-template>
        </mat-card>
      </div>

      <mat-card class="table-card">
        <h3>
          <mat-icon color="primary">table_chart</mat-icon>
          Détail par spécialité ({{ stats.bySpecialty.length }})
        </h3>
        <mat-divider></mat-divider>

        <div *ngIf="stats.bySpecialty.length === 0" class="empty-chart">
          Aucune spécialité enregistrée pour la période sélectionnée.
        </div>

        <div *ngIf="stats.bySpecialty.length > 0" class="table-wrapper">
          <table mat-table [dataSource]="stats.bySpecialty" class="stats-table">
            <ng-container matColumnDef="specialty">
              <th mat-header-cell *matHeaderCellDef>Spécialité</th>
              <td mat-cell *matCellDef="let row"><strong>{{ row.specialty }}</strong></td>
            </ng-container>

            <ng-container matColumnDef="doctorsCount">
              <th mat-header-cell *matHeaderCellDef>Médecins</th>
              <td mat-cell *matCellDef="let row">{{ row.doctorsCount }}</td>
            </ng-container>

            <ng-container matColumnDef="rendezVousCount">
              <th mat-header-cell *matHeaderCellDef>RDV total</th>
              <td mat-cell *matCellDef="let row">{{ row.rendezVousCount }}</td>
            </ng-container>

            <ng-container matColumnDef="confirmedCount">
              <th mat-header-cell *matHeaderCellDef>Confirmés</th>
              <td mat-cell *matCellDef="let row">{{ row.confirmedCount }}</td>
            </ng-container>

            <ng-container matColumnDef="completedCount">
              <th mat-header-cell *matHeaderCellDef>Terminés</th>
              <td mat-cell *matCellDef="let row">{{ row.completedCount }}</td>
            </ng-container>

            <ng-container matColumnDef="consultationsCount">
              <th mat-header-cell *matHeaderCellDef>Consultations</th>
              <td mat-cell *matCellDef="let row"><strong>{{ row.consultationsCount }}</strong></td>
            </ng-container>

            <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
            <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
          </table>
        </div>
      </mat-card>
    </ng-container>
  `,
  styles: [`
    .stats-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1.25rem;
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
      gap: 0.65rem;
      flex-wrap: wrap;
    }
    .filter-card {
      padding: 1rem 1.25rem 0.25rem;
      margin-bottom: 1.25rem;
    }
    .filters-row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .date-field {
      width: 185px;
    }
    .presets {
      display: flex;
      gap: 0.45rem;
      flex-wrap: wrap;
      margin-left: auto;
      padding-bottom: 1rem;
    }
    .loading-box {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      padding: 2.5rem 0;
      color: #486581;
    }
    .summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 1rem;
      margin-bottom: 1.25rem;
    }
    .summary-card {
      padding: 1rem 1.25rem;
      border-left: 5px solid #1d4ed8;
      display: flex;
      flex-direction: column;
    }
    .accent-blue { border-left-color: #1d4ed8; }
    .accent-teal { border-left-color: #0d9488; }
    .accent-indigo { border-left-color: #4f46e5; }
    .accent-purple { border-left-color: #7c3aed; }
    .summary-label {
      font-size: 0.8rem;
      text-transform: uppercase;
      font-weight: 600;
      color: #64748b;
    }
    .summary-value {
      font-size: 1.75rem;
      color: #0f172a;
      margin-top: 0.2rem;
    }
    .charts-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 1.25rem;
      margin-bottom: 1.25rem;
    }
    .span-2 {
      grid-column: span 2;
    }
    .span-3 {
      grid-column: span 3;
    }
    .chart-card,
    .table-card {
      padding: 1.25rem;
    }
    .chart-card h3,
    .table-card h3 {
      display: flex;
      align-items: center;
      gap: 0.45rem;
      margin: 0 0 1rem;
      font-size: 1.02rem;
      color: #102a43;
    }
    .chart-container {
      position: relative;
      height: 300px;
      width: 100%;
    }
    .trend-container {
      height: 260px;
    }
    .empty-chart {
      padding: 2rem 1rem;
      text-align: center;
      color: #627d98;
    }
    .table-wrapper {
      overflow-x: auto;
      margin-top: 0.75rem;
    }
    .stats-table {
      width: 100%;
    }
    @media (max-width: 960px) {
      .charts-grid {
        grid-template-columns: 1fr;
      }
      .span-2,
      .span-3 {
        grid-column: span 1;
      }
      .presets {
        margin-left: 0;
      }
    }
  `]
})
export class SpecialtyStatsComponent implements OnInit, OnDestroy {
  private readonly statsService = inject(StatsService);
  private readonly notification = inject(NotificationService);

  @ViewChild('specialtyBarCanvas') specialtyBarCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('statusDoughnutCanvas') statusDoughnutCanvas?: ElementRef<HTMLCanvasElement>;
  @ViewChild('monthlyTrendCanvas') monthlyTrendCanvas?: ElementRef<HTMLCanvasElement>;

  displayedColumns = [
    'specialty',
    'doctorsCount',
    'rendezVousCount',
    'confirmedCount',
    'completedCount',
    'consultationsCount'
  ];

  stats: SpecialtyStatsData | null = null;
  loading = false;
  fromDate = '';
  toDate = '';

  private barChart: Chart | null = null;
  private doughnutChart: Chart | null = null;
  private trendChart: Chart | null = null;

  ngOnInit(): void {
    this.loadStats();
  }

  ngOnDestroy(): void {
    this.destroyCharts();
  }

  applyPreset(preset: '30d' | '90d' | 'year' | 'all'): void {
    if (preset === 'all') {
      this.fromDate = '';
      this.toDate = '';
      this.loadStats();
      return;
    }

    const now = new Date();
    const toStr = this.formatIsoDate(now);
    let fromObj = new Date(now.getTime());

    if (preset === '30d') {
      fromObj.setDate(fromObj.getDate() - 30);
    } else if (preset === '90d') {
      fromObj.setDate(fromObj.getDate() - 90);
    } else if (preset === 'year') {
      fromObj = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
    }

    this.fromDate = this.formatIsoDate(fromObj);
    this.toDate = toStr;
    this.loadStats();
  }

  loadStats(): void {
    if (this.fromDate && this.toDate && this.fromDate > this.toDate) {
      this.notification.warning('La date de début doit être antérieure à la date de fin.');
      return;
    }

    this.loading = true;
    this.statsService
      .getSpecialtyStats({
        from: this.fromDate || undefined,
        to: this.toDate || undefined
      })
      .subscribe({
        next: (res) => {
          this.stats = res.data;
          this.loading = false;
          setTimeout(() => this.renderCharts(), 0);
        },
        error: (err) => {
          this.loading = false;
          this.notification.error(
            err?.error?.message || 'Impossible de charger les statistiques par spécialité.'
          );
        }
      });
  }

  private renderCharts(): void {
    this.destroyCharts();
    if (!this.stats) {
      return;
    }

    this.renderSpecialtyBarChart();
    this.renderStatusDoughnutChart();
    this.renderMonthlyTrendChart();
  }

  private renderSpecialtyBarChart(): void {
    const canvas = this.specialtyBarCanvas?.nativeElement;
    if (!canvas || !this.stats?.bySpecialty.length) {
      return;
    }
    const ctx = this.safeGetContext(canvas);
    if (!ctx) return;

    this.barChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: this.stats.bySpecialty.map((s) => s.specialty),
        datasets: [
          {
            label: 'Rendez-vous',
            data: this.stats.bySpecialty.map((s) => s.rendezVousCount),
            backgroundColor: '#1D4ED8',
            borderRadius: 6
          },
          {
            label: 'Consultations',
            data: this.stats.bySpecialty.map((s) => s.consultationsCount),
            backgroundColor: '#0D9488',
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' }
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } }
        }
      }
    });
  }

  private renderStatusDoughnutChart(): void {
    const canvas = this.statusDoughnutCanvas?.nativeElement;
    if (!canvas || !this.stats?.rdvStatusDistribution.length) {
      return;
    }
    const ctx = this.safeGetContext(canvas);
    if (!ctx) return;

    this.doughnutChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: this.stats.rdvStatusDistribution.map(
          (item) => RDV_STATUS_LABELS[item.status] || item.status
        ),
        datasets: [
          {
            data: this.stats.rdvStatusDistribution.map((item) => item.count),
            backgroundColor: this.stats.rdvStatusDistribution.map(
              (item) => RDV_STATUS_COLORS[item.status] || '#94A3B8'
            )
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom' }
        }
      }
    });
  }

  private renderMonthlyTrendChart(): void {
    const canvas = this.monthlyTrendCanvas?.nativeElement;
    if (!canvas || !this.stats?.monthlyTrend.length) {
      return;
    }
    const ctx = this.safeGetContext(canvas);
    if (!ctx) return;

    this.trendChart = new Chart(ctx, {
      type: 'line',
      data: {
        labels: this.stats.monthlyTrend.map((m) => m.month),
        datasets: [
          {
            label: 'Rendez-vous',
            data: this.stats.monthlyTrend.map((m) => m.rendezVousCount),
            borderColor: '#1D4ED8',
            backgroundColor: 'rgba(29, 78, 216, 0.12)',
            fill: true,
            tension: 0.3
          },
          {
            label: 'Consultations',
            data: this.stats.monthlyTrend.map((m) => m.consultationsCount),
            borderColor: '#0D9488',
            backgroundColor: 'rgba(13, 148, 136, 0.12)',
            fill: true,
            tension: 0.3
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'top' }
        },
        scales: {
          y: { beginAtZero: true, ticks: { precision: 0 } }
        }
      }
    });
  }

  private safeGetContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D | null {
    try {
      return canvas.getContext('2d');
    } catch {
      return null;
    }
  }

  private destroyCharts(): void {
    this.barChart?.destroy();
    this.barChart = null;
    this.doughnutChart?.destroy();
    this.doughnutChart = null;
    this.trendChart?.destroy();
    this.trendChart = null;
  }

  private formatIsoDate(date: Date): string {
    const yyyy = date.getUTCFullYear();
    const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(date.getUTCDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
}
