import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { SpecialtyStatsComponent } from './specialty-stats.component';
import { NotificationService } from '../../../core/services/notification.service';
import { StatsService } from '../../../core/services/stats.service';

describe('SpecialtyStatsComponent (US-30-T2)', () => {
  let fixture: ComponentFixture<SpecialtyStatsComponent>;
  let component: SpecialtyStatsComponent;
  let statsServiceMock: { getSpecialtyStats: jest.Mock };
  let notificationMock: { error: jest.Mock; warning: jest.Mock; success: jest.Mock };

  const mockStatsResponse = {
    status: 'success' as const,
    data: {
      period: { from: '2026-10-01', to: '2026-12-31' },
      totals: {
        totalRendezVous: 23,
        totalConsultations: 15,
        totalDoctors: 4,
        specialtiesCount: 2
      },
      bySpecialty: [
        {
          specialty: 'Cardiologie',
          rendezVousCount: 14,
          consultationsCount: 11,
          confirmedCount: 5,
          completedCount: 7,
          cancelledCount: 2,
          doctorsCount: 2
        },
        {
          specialty: 'Pédiatrie',
          rendezVousCount: 9,
          consultationsCount: 4,
          confirmedCount: 4,
          completedCount: 5,
          cancelledCount: 0,
          doctorsCount: 2
        }
      ],
      monthlyTrend: [
        { month: '2026-11', rendezVousCount: 10, consultationsCount: 7 },
        { month: '2026-12', rendezVousCount: 13, consultationsCount: 8 }
      ],
      rdvStatusDistribution: [
        { status: 'termine', count: 12 },
        { status: 'confirme', count: 9 },
        { status: 'annule', count: 2 }
      ]
    }
  };

  beforeEach(async () => {
    statsServiceMock = {
      getSpecialtyStats: jest.fn().mockReturnValue(of(mockStatsResponse))
    };
    notificationMock = {
      error: jest.fn(),
      warning: jest.fn(),
      success: jest.fn()
    };

    await TestBed.configureTestingModule({
      imports: [SpecialtyStatsComponent, NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: StatsService, useValue: statsServiceMock },
        { provide: NotificationService, useValue: notificationMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(SpecialtyStatsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads specialty stats on init and renders KPI totals and table rows', () => {
    expect(statsServiceMock.getSpecialtyStats).toHaveBeenCalledTimes(1);
    expect(component.stats?.bySpecialty.length).toBe(2);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="total-rdv"]')?.textContent?.trim()).toBe('23');
    expect(el.querySelector('[data-testid="total-consultations"]')?.textContent?.trim()).toBe('15');
    expect(el.querySelector('[data-testid="total-specialties"]')?.textContent?.trim()).toBe('2');
    expect(el.textContent).toContain('Cardiologie');
    expect(el.textContent).toContain('Pédiatrie');
  });

  it('applies 30d preset and rejects inverted date range with a warning', () => {
    component.applyPreset('30d');
    expect(component.fromDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(component.toDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(statsServiceMock.getSpecialtyStats).toHaveBeenCalledTimes(2);

    component.fromDate = '2026-12-20';
    component.toDate = '2026-12-01';
    component.loadStats();
    expect(notificationMock.warning).toHaveBeenCalled();
    expect(statsServiceMock.getSpecialtyStats).toHaveBeenCalledTimes(2);
  });

  it('displays error notification when API call fails', () => {
    statsServiceMock.getSpecialtyStats.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'Erreur agrégation' } }))
    );
    component.fromDate = '';
    component.toDate = '';
    component.loadStats();

    expect(component.loading).toBe(false);
    expect(notificationMock.error).toHaveBeenCalledWith('Erreur agrégation');
  });
});
