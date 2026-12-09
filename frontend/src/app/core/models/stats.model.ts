export interface DashboardKpis {
  rdvToday: number;
  rdvConfirmedToday: number;
  rdvPendingToday: number;
  rdvCompletedToday: number;
  rdvPending: number;
  totalPatients: number;
  totalActivePatients: number;
  consultationsThisMonth: number;
  consultationsTotal: number;
  ordonnancesThisMonth: number;
  ordonnancesEmises: number;
  lowStockCount: number;
}

export interface DashboardPersonRef {
  _id: string;
  firstName: string;
  lastName: string;
  cin?: string;
  phone?: string;
  specialite?: string;
}

export interface DashboardRendezVousItem {
  _id: string;
  date: string;
  startTime: string;
  endTime?: string;
  status: string;
  reason?: string;
  patientId?: string | DashboardPersonRef;
  doctorId?: string | DashboardPersonRef;
}

export interface DashboardConsultationItem {
  _id: string;
  consultationDate: string;
  diagnosis: string;
  motif?: string;
  patientId?: string | DashboardPersonRef;
  doctorId?: string | DashboardPersonRef;
}

export interface DashboardStatsData {
  scope: 'doctor' | 'global';
  doctorId: string | null;
  referenceDate: string;
  month: string;
  kpis: DashboardKpis;
  todayRendezVous: DashboardRendezVousItem[];
  recentConsultations: DashboardConsultationItem[];
}

export interface DashboardStatsResponse {
  status: 'success';
  data: DashboardStatsData;
}
