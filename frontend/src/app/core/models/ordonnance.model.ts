export type OrdonnanceStatus = 'emise' | 'validee' | 'delivree';

export const ORDONNANCE_STATUS_LABELS: Record<OrdonnanceStatus, string> = {
  emise: 'Émise',
  validee: 'Validée',
  delivree: 'Délivrée'
};

export interface OrdonnancePatientRef {
  _id: string;
  firstName: string;
  lastName: string;
  cin?: string;
  dateOfBirth?: string;
  gender?: string;
  phone?: string;
  email?: string;
}

export interface OrdonnanceDoctorRef {
  _id: string;
  firstName: string;
  lastName: string;
  email?: string;
  role?: string;
  specialty?: string;
}

export interface OrdonnanceConsultationRef {
  _id: string;
  consultationDate?: string;
  diagnosis?: string;
  motif?: string;
  symptoms?: string;
}

export interface OrdonnanceMedicamentRef {
  _id: string;
  name: string;
  code?: string;
  dci?: string;
  form?: string;
  dosage?: string;
  quantity?: number;
  minThreshold?: number;
}

export interface OrdonnanceItem {
  medicamentId?: string | OrdonnanceMedicamentRef | null;
  medicationName: string;
  dosage: string;
  frequency?: string;
  duration: string;
  quantity: number;
  instructions?: string;
}

export interface OrdonnanceStatusHistoryEntry {
  status: OrdonnanceStatus;
  changedBy?: string | OrdonnanceDoctorRef | null;
  changedAt?: string;
  note?: string;
}

export interface Ordonnance {
  _id: string;
  reference?: string;
  consultationId: string | OrdonnanceConsultationRef;
  patientId: string | OrdonnancePatientRef;
  doctorId: string | OrdonnanceDoctorRef;
  issuedAt: string;
  status: OrdonnanceStatus;
  items: OrdonnanceItem[];
  notes?: string;
  statusHistory?: OrdonnanceStatusHistoryEntry[];
  validatedBy?: string | OrdonnanceDoctorRef | null;
  validatedAt?: string | null;
  deliveredBy?: string | OrdonnanceDoctorRef | null;
  deliveredAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateOrdonnanceItemPayload {
  medicamentId?: string | null;
  medicationName: string;
  dosage: string;
  frequency?: string;
  duration: string;
  quantity: number;
  instructions?: string;
}

export interface CreateOrdonnancePayload {
  consultationId: string;
  patientId?: string;
  issuedAt?: string;
  items: CreateOrdonnanceItemPayload[];
  notes?: string;
}

export interface OrdonnanceResponse {
  status: 'success';
  message?: string;
  data: {
    ordonnance: Ordonnance;
  };
}

export interface OrdonnanceListResponse {
  status: 'success';
  data: {
    ordonnances: Ordonnance[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}
