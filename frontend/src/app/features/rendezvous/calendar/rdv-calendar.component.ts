import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { FullCalendarModule } from '@fullcalendar/angular';
import { CalendarOptions, EventClickArg, EventInput } from '@fullcalendar/core';
import frLocale from '@fullcalendar/core/locales/fr';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import timeGridPlugin from '@fullcalendar/timegrid';

import { RdvStatus, RendezVous } from '../../../core/models/rendezvous.model';
import { RendezVousService } from '../../../core/services/rendezvous.service';
import { RdvDetailDialogComponent } from './rdv-detail-dialog.component';

const STATUS_COLORS: Record<RdvStatus, { bg: string; border: string }> = {
  en_attente: { bg: '#f59e0b', border: '#d97706' },
  confirme: { bg: '#2e7d32', border: '#1b5e20' },
  refuse: { bg: '#c62828', border: '#8e0000' },
  annule: { bg: '#607d8b', border: '#455a64' },
  termine: { bg: '#3f51b5', border: '#283593' }
};

@Component({
  selector: 'app-rdv-calendar',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    FullCalendarModule,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatSelectModule,
    MatDialogModule,
    MatProgressSpinnerModule
  ],
  template: `
    <mat-card class="calendar-card">
      <div class="header-row">
        <div>
          <h2 class="page-title">
            <mat-icon color="primary">calendar_month</mat-icon>
            Calendrier des rendez-vous
          </h2>
          <p class="page-subtitle">
            Visualisez l'agenda en vue mois, semaine ou jour et cliquez sur un rendez-vous pour afficher son détail.
          </p>
        </div>

        <div class="header-actions">
          <mat-form-field appearance="outline" class="status-filter">
            <mat-label>Filtrer par statut</mat-label>
            <mat-select [(ngModel)]="statusFilter" (selectionChange)="loadEvents()">
              <mat-option value="">Tous les statuts</mat-option>
              <mat-option value="en_attente">En attente</mat-option>
              <mat-option value="confirme">Confirmé</mat-option>
              <mat-option value="refuse">Refusé</mat-option>
              <mat-option value="annule">Annulé</mat-option>
              <mat-option value="termine">Terminé</mat-option>
            </mat-select>
          </mat-form-field>

          <a mat-raised-button color="primary" routerLink="/rendezvous/new">
            <mat-icon>add</mat-icon>
            Nouveau RDV
          </a>
        </div>
      </div>

      <div class="legend-row">
        <span class="legend-item"><i class="dot dot-en_attente"></i> En attente</span>
        <span class="legend-item"><i class="dot dot-confirme"></i> Confirmé</span>
        <span class="legend-item"><i class="dot dot-termine"></i> Terminé</span>
        <span class="legend-item"><i class="dot dot-refuse"></i> Refusé</span>
        <span class="legend-item"><i class="dot dot-annule"></i> Annulé</span>
      </div>

      <div *ngIf="loading" class="loading-bar">
        <mat-spinner diameter="24"></mat-spinner>
        <span>Synchronisation de l'agenda...</span>
      </div>

      <div class="calendar-wrapper">
        <full-calendar [options]="calendarOptions"></full-calendar>
      </div>
    </mat-card>
  `,
  styles: [`
    .calendar-card {
      padding: 1.5rem;
    }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      flex-wrap: wrap;
      gap: 1rem;
      margin-bottom: 0.75rem;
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
    .header-actions {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
    }
    .status-filter {
      width: 200px;
    }
    .legend-row {
      display: flex;
      gap: 1rem;
      flex-wrap: wrap;
      margin-bottom: 1rem;
      font-size: 0.85rem;
      color: #486581;
    }
    .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
    }
    .dot {
      width: 10px;
      height: 10px;
      border-radius: 50%;
      display: inline-block;
    }
    .dot-en_attente { background: #f59e0b; }
    .dot-confirme { background: #2e7d32; }
    .dot-termine { background: #3f51b5; }
    .dot-refuse { background: #c62828; }
    .dot-annule { background: #607d8b; }
    .loading-bar {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      margin-bottom: 0.75rem;
      color: #3f51b5;
      font-size: 0.88rem;
    }
    .calendar-wrapper {
      background: #ffffff;
      border-radius: 8px;
    }
  `]
})
export class RdvCalendarComponent implements OnInit {
  private readonly rdvService = inject(RendezVousService);
  private readonly dialog = inject(MatDialog);

  statusFilter = '';
  loading = false;

  calendarOptions: CalendarOptions = {
    plugins: [dayGridPlugin, timeGridPlugin, interactionPlugin],
    locale: frLocale,
    initialView: 'timeGridWeek',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay'
    },
    slotMinTime: '08:00:00',
    slotMaxTime: '20:00:00',
    allDaySlot: false,
    nowIndicator: true,
    height: 'auto',
    events: [],
    eventClick: (clickInfo: EventClickArg) => this.handleEventClick(clickInfo)
  };

  ngOnInit(): void {
    this.loadEvents();
  }

  loadEvents(): void {
    this.loading = true;
    this.rdvService
      .listRendezVous({
        status: this.statusFilter || undefined,
        limit: 200
      })
      .subscribe({
        next: (res) => {
          const events = (res.data.rendezVous || []).map((rdv) => this.mapRdvToEvent(rdv));
          this.calendarOptions = {
            ...this.calendarOptions,
            events
          };
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  private mapRdvToEvent(rdv: RendezVous): EventInput {
    const colors = STATUS_COLORS[rdv.status] || STATUS_COLORS.en_attente;
    const patientName =
      rdv.patientId && typeof rdv.patientId === 'object'
        ? `${rdv.patientId.firstName} ${rdv.patientId.lastName}`
        : rdv.patient
          ? `${rdv.patient.firstName} ${rdv.patient.lastName}`
          : 'Patient';
    const title = rdv.reason ? `${patientName} — ${rdv.reason}` : patientName;

    return {
      id: rdv._id,
      title,
      start: `${rdv.date}T${rdv.startTime}:00`,
      end: `${rdv.date}T${rdv.endTime}:00`,
      backgroundColor: colors.bg,
      borderColor: colors.border,
      extendedProps: { rendezVous: rdv }
    };
  }

  private handleEventClick(clickInfo: EventClickArg): void {
    const rendezVous = clickInfo.event.extendedProps['rendezVous'] as RendezVous | undefined;
    if (!rendezVous) {
      return;
    }

    const ref = this.dialog.open(RdvDetailDialogComponent, {
      data: { rendezVous },
      autoFocus: false
    });

    ref.afterClosed().subscribe((result) => {
      if (result?.updated) {
        this.loadEvents();
      }
    });
  }
}
