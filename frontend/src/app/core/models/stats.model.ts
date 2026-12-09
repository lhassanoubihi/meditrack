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

export interface SpecialtyStatItem {
  specialty: string;
  rendezVousCount: number;
  consultationsCount: number;
  confirmedCount: number;
  completedCount: number;
  cancelledCount: number;
  doctorsCount: number;
}

export interface MonthlyTrendItem {
  month: string;
  rendezVousCount: number;
  consultationsCount: number;
}

export interface RdvStatusDistributionItem {
  status: string;
  count: number;
}

export interface SpecialtyStatsTotals {
  totalRendezVous: number;
  totalConsultations: number;
  totalDoctors: number;
  specialtiesCount: number;
}

export interface SpecialtyStatsData {
  period: {
    from: string | null;
    to: string | null;
  };
  totals: SpecialtyStatsTotals;
  bySpecialty: SpecialtyStatItem[];
  monthlyTrend: MonthlyTrendItem[];
  rdvStatusDistribution: RdvStatusDistributionItem[];
}

export interface SpecialtyStatsResponse {
  status: 'success';
  data: SpecialtyStatsData;
}
