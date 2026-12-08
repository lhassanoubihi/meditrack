import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of } from 'rxjs';

import { StockManagementComponent } from './stock-management.component';
import { MedicamentService } from '../../../core/services/medicament.service';
import { AuthService } from '../../../core/services/auth.service';
import { NotificationService } from '../../../core/services/notification.service';

describe('StockManagementComponent (US-32-T2)', () => {
  let fixture: ComponentFixture<StockManagementComponent>;
  let component: StockManagementComponent;

  const mockMeds = [
    {
      _id: 'm1',
      name: 'Doliprane 1000mg',
      code: 'DOL1000',
      form: 'Comprimé',
      quantity: 45,
      minThreshold: 10,
      unitPrice: 25,
      isLowStock: false,
      isActive: true
    },
    {
      _id: 'm2',
      name: 'Amoxicilline 500mg',
      code: 'AMOX500',
      form: 'Gélule',
      quantity: 5,
      minThreshold: 10,
      unitPrice: 42,
      isLowStock: true,
      isActive: true
    }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StockManagementComponent, NoopAnimationsModule],
      providers: [
        {
          provide: MedicamentService,
          useValue: {
            list: jest.fn().mockReturnValue(
              of({
                status: 'success',
                data: {
                  medicaments: mockMeds,
                  summary: { lowStockCount: 1 },
                  pagination: { total: 2, page: 1, limit: 20, totalPages: 1 }
                }
              })
            ),
            create: jest.fn(),
            update: jest.fn(),
            remove: jest.fn()
          }
        },
        {
          provide: AuthService,
          useValue: {
            getCurrentUser: jest.fn().mockReturnValue({ role: 'pharmacien' })
          }
        },
        {
          provide: NotificationService,
          useValue: {
            success: jest.fn(),
            error: jest.fn(),
            warning: jest.fn()
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(StockManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads medicaments and displays the low-stock alert banner when lowStockCount > 0', () => {
    expect(component.medicaments.length).toBe(2);
    expect(component.lowStockCount).toBe(1);

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.low-stock-banner')).toBeTruthy();
  });
});
