import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { LoginComponent } from './login.component';
import { AuthService } from '../../../core/services/auth.service';

describe('LoginComponent (US-32-T2)', () => {
  let fixture: ComponentFixture<LoginComponent>;
  let component: LoginComponent;
  let authServiceMock: { login: jest.Mock };
  let router: Router;

  beforeEach(async () => {
    authServiceMock = {
      login: jest.fn()
    };

    await TestBed.configureTestingModule({
      imports: [LoginComponent, NoopAnimationsModule],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('creates the login form with required email and password validators', () => {
    expect(component).toBeTruthy();
    expect(component.loginForm.invalid).toBe(true);

    component.loginForm.setValue({
      email: 'admin@meditrack.ma',
      password: 'MediTrack@2026'
    });
    expect(component.loginForm.valid).toBe(true);
  });

  it('submits credentials and navigates to role default route on success', () => {
    const navSpy = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    authServiceMock.login.mockReturnValue(
      of({
        status: 'success',
        data: {
          token: 'jwt-admin',
          user: {
            id: 'a1',
            firstName: 'Admin',
            lastName: 'MediTrack',
            email: 'admin@meditrack.ma',
            role: 'admin'
          }
        }
      })
    );

    component.loginForm.setValue({
      email: 'admin@meditrack.ma',
      password: 'MediTrack@2026'
    });
    component.onSubmit();

    expect(authServiceMock.login).toHaveBeenCalledWith({
      email: 'admin@meditrack.ma',
      password: 'MediTrack@2026'
    });
    expect(navSpy).toHaveBeenCalledWith(['/admin/users']);
  });
});
