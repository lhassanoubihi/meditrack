import { CommonModule } from '@angular/common';
import { Component, OnInit, inject } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTableModule } from '@angular/material/table';

import {
  MEDICAMENT_FORMS,
  Medicament,
  MedicamentForm
} from '../../../core/models/medicament.model';
import { AuthService } from '../../../core/services/auth.service';
import { MedicamentService } from '../../../core/services/medicament.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-stock-management',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    MatTableModule,
    MatPaginatorModule,
    MatProgressSpinnerModule
  ],
  template: `
    <div class="header-block">
      <h2 class="page-title">
        <mat-icon color="primary">medication</mat-icon>
        Gestion du stock de médicaments
      </h2>
      <p class="page-subtitle">
        Ajoutez, modifiez et suivez les quantités en stock ainsi que les seuils minimums d'alerte.
      </p>
    </div>

    <div *ngIf="lowStockCount > 0" class="low-stock-banner">
      <mat-icon>warning</mat-icon>
      <span>
        <strong>Alerte stock bas :</strong> {{ lowStockCount }} médicament(s) sous le seuil minimum.
      </span>
      <button
        *ngIf="!lowStockOnly"
        mat-stroked-button
        color="warn"
        type="button"
        (click)="lowStockOnly = true; onSearch()"
      >
        Filtrer les alertes
      </button>
    </div>

    <mat-card *ngIf="canManageStock" class="form-card">
      <h3>{{ editingId ? 'Modifier le médicament' : 'Ajouter un médicament au stock' }}</h3>

      <form [formGroup]="form" (ngSubmit)="onSubmit()" class="med-form">
        <mat-form-field appearance="outline">
          <mat-label>Nom commercial</mat-label>
          <input matInput formControlName="name" placeholder="Ex. Doliprane" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Code (CIP / SKU)</mat-label>
          <input matInput formControlName="code" placeholder="Ex. DOL500" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>DCI (Substance active)</mat-label>
          <input matInput formControlName="dci" placeholder="Ex. Paracétamol" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Forme</mat-label>
          <mat-select formControlName="form">
            <mat-option *ngFor="let f of forms" [value]="f">{{ f }}</mat-option>
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Dosage</mat-label>
          <input matInput formControlName="dosage" placeholder="Ex. 500mg" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Quantité en stock</mat-label>
          <input matInput type="number" min="0" formControlName="quantity" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Seuil minimum</mat-label>
          <input matInput type="number" min="0" formControlName="minThreshold" />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Prix unitaire (MAD)</mat-label>
          <input matInput type="number" min="0" step="0.5" formControlName="unitPrice" />
        </mat-form-field>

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
      <div class="filters-row">
        <mat-form-field appearance="outline" class="search-field">
          <mat-label>Rechercher (Nom, Code ou DCI)</mat-label>
          <input
            matInput
            [(ngModel)]="searchTerm"
            (keyup.enter)="onSearch()"
            placeholder="Ex. Amoxicilline, DOL500..."
          />
        </mat-form-field>

        <button mat-raised-button color="primary" type="button" (click)="onSearch()">
          <mat-icon>search</mat-icon>
          Rechercher
        </button>

        <mat-slide-toggle
          [(ngModel)]="lowStockOnly"
          (change)="onSearch()"
          color="warn"
        >
          Stock bas uniquement
        </mat-slide-toggle>
      </div>

      <div *ngIf="loading" class="loading-box">
        <mat-spinner diameter="36"></mat-spinner>
        <span>Chargement du stock...</span>
      </div>

      <div *ngIf="!loading && medicaments.length === 0" class="empty-state">
        <mat-icon>inventory_2</mat-icon>
        <p>Aucun médicament trouvé dans le stock.</p>
      </div>

      <div *ngIf="!loading && medicaments.length > 0" class="table-wrapper">
        <table mat-table [dataSource]="medicaments" class="stock-table">
          <ng-container matColumnDef="code">
            <th mat-header-cell *matHeaderCellDef>Code</th>
            <td mat-cell *matCellDef="let m">
              <span class="code-pill">{{ m.code }}</span>
            </td>
          </ng-container>

          <ng-container matColumnDef="name">
            <th mat-header-cell *matHeaderCellDef>Médicament</th>
            <td mat-cell *matCellDef="let m">
              <strong>{{ m.name }}</strong>
              <div class="dci-sub" *ngIf="m.dci">{{ m.dci }}</div>
            </td>
          </ng-container>

          <ng-container matColumnDef="form">
            <th mat-header-cell *matHeaderCellDef>Forme & Dosage</th>
            <td mat-cell *matCellDef="let m">
              {{ m.form }} <span *ngIf="m.dosage">· {{ m.dosage }}</span>
            </td>
          </ng-container>

          <ng-container matColumnDef="quantity">
            <th mat-header-cell *matHeaderCellDef>Stock / Seuil</th>
            <td mat-cell *matCellDef="let m">
              <strong>{{ m.quantity }}</strong> / {{ m.minThreshold }}
            </td>
          </ng-container>

          <ng-container matColumnDef="price">
            <th mat-header-cell *matHeaderCellDef>Prix</th>
            <td mat-cell *matCellDef="let m">{{ m.unitPrice | number: '1.2-2' }} MAD</td>
          </ng-container>

          <ng-container matColumnDef="status">
            <th mat-header-cell *matHeaderCellDef>État</th>
            <td mat-cell *matCellDef="let m">
              <span [class]="m.isLowStock ? 'badge-low' : 'badge-ok'">
                {{ m.isLowStock ? 'Stock bas' : 'En stock' }}
              </span>
            </td>
          </ng-container>

          <ng-container matColumnDef="actions">
            <th mat-header-cell *matHeaderCellDef>Actions</th>
            <td mat-cell *matCellDef="let m" class="actions-cell">
              <button
                *ngIf="canManageStock"
                mat-button
                color="primary"
                type="button"
                (click)="startEdit(m)"
              >
                <mat-icon>edit</mat-icon>
                Modifier
              </button>
              <button
                *ngIf="canManageStock"
                mat-button
                color="warn"
                type="button"
                (click)="onDelete(m)"
              >
                <mat-icon>delete</mat-icon>
                Supprimer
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
    .header-block { margin-bottom: 1.25rem; }
    .low-stock-banner {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      flex-wrap: wrap;
      background: #ffebee;
      color: #b71c1c;
      border-left: 4px solid #c62828;
      padding: 0.85rem 1.25rem;
      border-radius: 8px;
      margin-bottom: 1.25rem;
    }
    .page-title { display: flex; align-items: center; gap: 0.5rem; margin: 0; }
    .page-subtitle { margin: 0.25rem 0 0; color: #627d98; font-size: 0.92rem; }
    .form-card, .list-card { padding: 1.5rem; margin-bottom: 1.25rem; }
    .form-card h3 { margin: 0 0 1rem; }
    .med-form {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
      gap: 0.75rem;
      align-items: center;
    }
    .form-actions { display: flex; gap: 0.5rem; padding-bottom: 1rem; }
    .filters-row {
      display: flex;
      gap: 0.75rem;
      flex-wrap: wrap;
      align-items: center;
      margin-bottom: 1rem;
    }
    .search-field { flex: 1 1 280px; }
    .loading-box, .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 0.75rem;
      padding: 2rem;
      color: #627d98;
    }
    .table-wrapper { overflow-x: auto; }
    .stock-table { width: 100%; }
    .code-pill {
      font-family: monospace;
      font-weight: 600;
      background: #e8eaf6;
      color: #303f9f;
      padding: 3px 8px;
      border-radius: 6px;
    }
    .dci-sub { font-size: 0.8rem; color: #627d98; }
    .badge-ok {
      background: #e8f5e9;
      color: #2e7d32;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.8rem;
    }
    .badge-low {
      background: #ffebee;
      color: #c62828;
      padding: 3px 10px;
      border-radius: 999px;
      font-weight: 600;
      font-size: 0.8rem;
    }
    .actions-cell { display: flex; gap: 0.25rem; white-space: nowrap; }
  `]
})
export class StockManagementComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly medicamentService = inject(MedicamentService);
  private readonly authService = inject(AuthService);
  private readonly notification = inject(NotificationService);

  readonly forms = MEDICAMENT_FORMS;
  readonly displayedColumns = [
    'code',
    'name',
    'form',
    'quantity',
    'price',
    'status',
    'actions'
  ];

  medicaments: Medicament[] = [];
  lowStockCount = 0;
  searchTerm = '';
  lowStockOnly = false;
  page = 1;
  limit = 10;
  total = 0;
  loading = false;
  saving = false;
  editingId: string | null = null;

  readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    code: ['', [Validators.required, Validators.minLength(3)]],
    dci: [''],
    form: ['Comprimé' as MedicamentForm, Validators.required],
    dosage: [''],
    quantity: [0, [Validators.required, Validators.min(0)]],
    minThreshold: [10, [Validators.required, Validators.min(0)]],
    unitPrice: [0, [Validators.min(0)]]
  });

  get canManageStock(): boolean {
    const role = this.authService.getCurrentUser()?.role;
    return role === 'pharmacien' || role === 'admin';
  }

  ngOnInit(): void {
    this.loadMedicaments();
  }

  loadMedicaments(): void {
    this.loading = true;
    this.medicamentService
      .list({
        search: this.searchTerm,
        lowStockOnly: this.lowStockOnly,
        page: this.page,
        limit: this.limit
      })
      .subscribe({
        next: (res) => {
          this.medicaments = res.data.medicaments;
          this.lowStockCount = res.data.summary?.lowStockCount ?? 0;
          this.total = res.data.pagination.total;
          this.loading = false;
        },
        error: () => {
          this.loading = false;
        }
      });
  }

  onSearch(): void {
    this.page = 1;
    this.loadMedicaments();
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.limit = event.pageSize;
    this.loadMedicaments();
  }

  onSubmit(): void {
    if (this.form.invalid) return;
    this.saving = true;
    const payload = this.form.getRawValue();

    const req$ = this.editingId
      ? this.medicamentService.update(this.editingId, payload)
      : this.medicamentService.create(payload);

    req$.subscribe({
      next: () => {
        this.notification.success(
          this.editingId
            ? 'Médicament mis à jour avec succès.'
            : 'Médicament ajouté au stock.'
        );
        this.saving = false;
        this.cancelEdit();
        this.loadMedicaments();
      },
      error: () => {
        this.saving = false;
      }
    });
  }

  startEdit(med: Medicament): void {
    this.editingId = med._id || med.id || null;
    this.form.patchValue({
      name: med.name,
      code: med.code,
      dci: med.dci || '',
      form: med.form,
      dosage: med.dosage || '',
      quantity: med.quantity,
      minThreshold: med.minThreshold,
      unitPrice: med.unitPrice
    });
  }

  cancelEdit(): void {
    this.editingId = null;
    this.form.reset({
      name: '',
      code: '',
      dci: '',
      form: 'Comprimé',
      dosage: '',
      quantity: 0,
      minThreshold: 10,
      unitPrice: 0
    });
  }

  onDelete(med: Medicament): void {
    const id = med._id || med.id;
    if (!id) return;
    if (!confirm(`Supprimer ${med.name} (${med.code}) du stock ?`)) return;

    this.medicamentService.delete(id).subscribe({
      next: () => {
        this.notification.success('Médicament supprimé du stock.');
        this.loadMedicaments();
      }
    });
  }
}
