import { UserRole } from '../models/auth.model';

export interface NavMenuItem {
  label: string;
  route: string;
  icon: string;
  roles: UserRole[];
  section: 'principal' | 'securite';
  exact?: boolean;
}

export const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  admin: 'Administrateur',
  medecin: 'Médecin',
  infirmier: 'Infirmier',
  pharmacien: 'Pharmacien',
  patient: 'Patient'
};

export const ROLE_NAV_ITEMS: NavMenuItem[] = [
  {
    label: 'Tableau de bord',
    route: '/admin',
    icon: 'admin_panel_settings',
    roles: ['admin'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Tableau de bord KPI',
    route: '/dashboard',
    icon: 'dashboard',
    roles: ['admin'],
    section: 'principal'
  },
  {
    label: 'Statistiques Spécialités',
    route: '/stats/specialites',
    icon: 'bar_chart',
    roles: ['admin', 'medecin'],
    section: 'principal'
  },
  {
    label: 'Personnel médical',
    route: '/admin/users',
    icon: 'manage_accounts',
    roles: ['admin'],
    section: 'principal'
  },
  {
    label: 'Dossiers patients',
    route: '/patients',
    icon: 'folder_shared',
    roles: ['admin', 'medecin', 'infirmier'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Nouveau dossier patient',
    route: '/patients/new',
    icon: 'person_add',
    roles: ['admin', 'medecin', 'infirmier'],
    section: 'principal'
  },
  {
    label: 'Tableau de bord Médecin',
    route: '/medecin',
    icon: 'dashboard',
    roles: ['medecin'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Espace Infirmier',
    route: '/infirmier',
    icon: 'vaccines',
    roles: ['infirmier'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Espace Pharmacie',
    route: '/pharmacien',
    icon: 'local_pharmacy',
    roles: ['pharmacien'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Stock Médicaments',
    route: '/pharmacy/stock',
    icon: 'medication',
    roles: ['pharmacien', 'admin'],
    section: 'principal'
  },
  {
    label: 'Mon Espace Patient',
    route: '/patient',
    icon: 'personal_injury',
    roles: ['patient'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Mon dossier médical',
    route: '/patient/dossier',
    icon: 'assignment_ind',
    roles: ['patient'],
    section: 'principal'
  },
  {
    label: 'Prendre rendez-vous',
    route: '/rendezvous/new',
    icon: 'event_available',
    roles: ['patient', 'admin', 'medecin', 'infirmier'],
    section: 'principal'
  },
  {
    label: 'Gestion des RDV',
    route: '/rendezvous/list',
    icon: 'event_note',
    roles: ['medecin', 'admin', 'infirmier'],
    section: 'principal'
  },
  {
    label: 'Calendrier RDV',
    route: '/rendezvous/calendar',
    icon: 'calendar_month',
    roles: ['admin', 'medecin', 'infirmier', 'patient'],
    section: 'principal'
  },
  {
    label: 'Mes disponibilités',
    route: '/rendezvous/disponibilites',
    icon: 'schedule',
    roles: ['medecin', 'admin'],
    section: 'principal'
  },
  {
    label: 'Consultations',
    route: '/consultations',
    icon: 'description',
    roles: ['medecin', 'admin', 'infirmier'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Nouvelle consultation',
    route: '/consultations/new',
    icon: 'post_add',
    roles: ['medecin', 'admin'],
    section: 'principal'
  },
  {
    label: 'Ordonnances',
    route: '/ordonnances',
    icon: 'receipt_long',
    roles: ['medecin', 'admin', 'pharmacien', 'infirmier', 'patient'],
    section: 'principal',
    exact: true
  },
  {
    label: 'Nouvelle ordonnance',
    route: '/ordonnances/new',
    icon: 'medication',
    roles: ['medecin', 'admin'],
    section: 'principal'
  },
  {
    label: 'Sécurité 2FA',
    route: '/security/2fa',
    icon: 'security',
    roles: ['admin', 'medecin', 'infirmier', 'pharmacien', 'patient'],
    section: 'securite'
  }
];

export function getNavItemsForRole(role: UserRole): NavMenuItem[] {
  return ROLE_NAV_ITEMS.filter((item) => item.roles.includes(role));
}
