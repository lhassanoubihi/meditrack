import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { DoctorDashboardComponent } from './doctor-dashboard.component';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';
import { StatsService } from '../../../core/services/stats.service';

describe('DoctorDashboardComponent (US-29-T2)', () => {
  let fixture: ComponentFixture<DoctorDashboardComponent>;
  let component: DoctorDashboardComponent;
  let statsServiceMock: { getDashboard: jest.Mock };
  let notificationMock: { error: jest.Mock; success: jest.Mock };

  const mockDashboardResponse = {
    status: 'success' as const,
    data: {
      scope: 'doctor' as const,
      doctorId: 'doc-1',
      referenceDate: '2026-12-08',
      month: '2026-12',
      kpis: {
        rdvToday: 5,
        rdvConfirmedToday: 3,
        rdvPendingToday: 1,
        rdvCompletedToday: 1,
        rdvPending: 2,
        totalPatients: 14,
        totalActivePatients: 30,
        consultationsThisMonth: 12,
        consultationsTotal: 45,
        ordonnancesThisMonth: 8,
        ordonnancesEmises: 3,
        lowStockCount: 1
      },
      todayRendezVous: [
        {
          _id: 'rdv-1',
          date: '2026-12-08',
          startTime: '10:00',
          status: 'confirme',
          reason: 'Contrôle annuel',
          patientId: { _id: 'pat-1', firstName: 'Salma', lastName: 'Idrissi', cin: 'AB123456' }
        }
      ],
      recentConsultations: [
        {
          _id: 'cons-1',
          consultationDate: '2026-12-08T09:00:00Z',
          diagnosis: 'Hypertension contrôlée',
          patientId: { _id: 'pat-1', firstName: 'Salma', lastName: 'Idrissi', cin: 'AB123456' }
        }
      ]
    }
  };

  beforeEach(async () => {
    statsServiceMock = {
      getDashboard: jest.fn().mockReturnValue(of(mockDashboardResponse))
    };
    notificationMock = {
      error: jest.fn(),
      success: jest.fn()
    };

    await TestBed.configureTestingModule({
      imports: [DoctorDashboardComponent, NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: StatsService, useValue: statsServiceMock },
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: jest.fn().mockReturnValue({
              id: 'doc-1',
              firstName: 'Salma',
              lastName: 'Bennani',
              role: 'medecin'
            })
          }
        },
        { provide: NotificationService, useValue: notificationMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(DoctorDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads dashboard KPIs on init and renders KPI cards and live lists', () => {
    expect(statsServiceMock.getDashboard).toHaveBeenCalledTimes(1);
    expect(component.dashboard?.kpis.rdvToday).toBe(5);
    expect(component.dashboardTitle).toContain('Dr Salma Bennani');

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="kpi-rdv-today"]')?.textContent?.trim()).toBe('5');
    expect(el.querySelector('[data-testid="kpi-total-patients"]')?.textContent?.trim()).toBe('14');
    expect(el.querySelector('[data-testid="kpi-consultations-month"]')?.textContent?.trim()).toBe('12');
    expect(el.querySelector('[data-testid="kpi-ordonnances-month"]')?.textContent?.trim()).toBe('8');
    expect(el.textContent).toContain('Contrôle annuel');
    expect(el.textContent).toContain('Hypertension contrôlée');
  });

  it('notifies user when dashboard API fails', () => {
    statsServiceMock.getDashboard.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Erreur serveur stats' } }))
    );

    component.loadDashboard();

    expect(component.loading).toBe(false);
    expect(notificationMock.error).toHaveBeenCalledWith('Erreur serveur stats');
  });
});
