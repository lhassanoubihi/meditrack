export type MedicamentForm =
  | 'Comprimé'
  | 'Gélule'
  | 'Sirop'
  | 'Injectable'
  | 'Pommade'
  | 'Gouttes'
  | 'Autre';

export const MEDICAMENT_FORMS: MedicamentForm[] = [
  'Comprimé',
  'Gélule',
  'Sirop',
  'Injectable',
  'Pommade',
  'Gouttes',
  'Autre'
];

export interface Medicament {
  _id?: string;
  id?: string;
  name: string;
  code: string;
  dci?: string;
  form: MedicamentForm;
  dosage?: string;
  quantity: number;
  minThreshold: number;
  unitPrice: number;
  expirationDate?: string | null;
  isActive?: boolean;
  isLowStock?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface MedicamentPayload {
  name: string;
  code: string;
  dci?: string;
  form: MedicamentForm;
  dosage?: string;
  quantity: number;
  minThreshold: number;
  unitPrice?: number;
  expirationDate?: string | null;
}

export interface MedicamentListResponse {
  status: 'success';
  data: {
    medicaments: Medicament[];
    summary: {
      lowStockCount: number;
    };
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}

export interface MedicamentResponse {
  status: 'success';
  message?: string;
  data: {
    medicament: Medicament;
  };
}
