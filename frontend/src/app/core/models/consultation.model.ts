export interface VitalSigns {
  bloodPressure?: string;
  heartRate?: number | null;
  temperature?: number | null;
  weight?: number | null;
  height?: number | null;
}

export interface ConsultationPatientRef {
  _id: string;
  firstName: string;
  lastName: string;
  cin?: string;
  dateOfBirth?: string;
  gender?: string;
}

export interface ConsultationDoctorRef {
  _id: string;
  firstName: string;
  lastName: string;
  specialite?: string;
  email?: string;
}

export interface ConsultationRdvRef {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  status: string;
  reason?: string;
}

export interface ConsultationOrdonnanceRef {
  _id: string;
  status?: string;
  issuedAt?: string;
  itemsCount?: number;
}

export interface Consultation {
  _id: string;
  rendezVousId?: string | ConsultationRdvRef | null;
  patientId: string | ConsultationPatientRef;
  doctorId: string | ConsultationDoctorRef;
  consultationDate: string;
  motif?: string;
  symptoms: string;
  diagnosis: string;
  clinicalReport: string;
  vitalSigns?: VitalSigns;
  recommendations?: string;
  notes?: string;
  ordonnance?: ConsultationOrdonnanceRef | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateConsultationPayload {
  rendezVousId?: string | null;
  patientId?: string;
  doctorId?: string;
  consultationDate?: string;
  motif?: string;
  symptoms: string;
  diagnosis: string;
  clinicalReport: string;
  vitalSigns?: VitalSigns;
  recommendations?: string;
  notes?: string;
}

export interface UpdateConsultationPayload {
  consultationDate?: string;
  motif?: string;
  symptoms?: string;
  diagnosis?: string;
  clinicalReport?: string;
  vitalSigns?: VitalSigns;
  recommendations?: string;
  notes?: string;
}

export interface ConsultationResponse {
  status: 'success';
  message?: string;
  data: {
    consultation: Consultation;
  };
}

export interface ConsultationListResponse {
  status: 'success';
  data: {
    consultations: Consultation[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}

export interface PatientConsultationsResponse {
  status: 'success';
  data: {
    patient: {
      _id: string;
      firstName: string;
      lastName: string;
      cin: string;
    };
    consultations: Consultation[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}
