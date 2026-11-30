export interface Disponibilite {
  _id?: string;
  id?: string;
  doctorId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface DisponibilitePayload {
  doctorId?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isActive?: boolean;
}

export interface DisponibiliteListResponse {
  status: 'success';
  data: {
    disponibilites: Disponibilite[];
  };
}

export interface DisponibiliteResponse {
  status: 'success';
  message: string;
  data: {
    disponibilite: Disponibilite;
  };
}

export const WEEK_DAYS: { value: number; label: string }[] = [
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' },
  { value: 6, label: 'Samedi' },
  { value: 0, label: 'Dimanche' }
];
