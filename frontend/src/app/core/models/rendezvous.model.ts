export type RdvStatus = 'en_attente' | 'confirme' | 'refuse' | 'annule' | 'termine';

export interface DoctorSummary {
  _id: string;
  firstName: string;
  lastName: string;
  specialite: string;
  email: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  durationMinutes: number;
  available: boolean;
}

export interface SlotsResponseData {
  doctor: DoctorSummary;
  date: string;
  dayOfWeek: number;
  isPastDate: boolean;
  scheduleSource: 'disponibilite' | 'default';
  slots: TimeSlot[];
  availableSlots: string[];
}

export interface RdvStatusHistoryEntry {
  status: RdvStatus;
  changedAt: string;
  changedBy: string;
  note?: string;
}

export interface RendezVous {
  _id: string;
  patientId: string | { _id: string; firstName: string; lastName: string; cin?: string };
  doctorId: string | DoctorSummary;
  doctor?: DoctorSummary;
  patient?: { _id: string; firstName: string; lastName: string };
  date: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  reason: string;
  status: RdvStatus;
  statusHistory?: RdvStatusHistoryEntry[];
  createdAt?: string;
}

export interface CreateRendezVousPayload {
  doctorId: string;
  date: string;
  startTime: string;
  reason?: string;
  patientId?: string;
}

export interface ApiDoctorsResponse {
  status: 'success';
  data: { doctors: DoctorSummary[] };
}

export interface ApiSlotsResponse {
  status: 'success';
  data: SlotsResponseData;
}

export interface ApiRendezVousResponse {
  status: 'success';
  message?: string;
  data: { rendezVous: RendezVous };
}

export interface ApiRendezVousListResponse {
  status: 'success';
  data: {
    rendezVous: RendezVous[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  };
}
