import type { Timestamp } from 'firebase/firestore';

// ─── Blueprint Constants (verbatim from firebase-blueprint.json) ────────────
export const SCHEMA_LIMITS = {
  idMax: 128,
  idPattern: /^[a-zA-Z0-9_-]+$/,
  refCodePattern: /^AQ-[A-Z0-9]{6}$/,
  displayNameMin: 1,
  displayNameMax: 80,
  emailMin: 3,
  emailMax: 160,
  phoneMax: 24,
  wardMin: 1,
  wardMax: 60,
  addressMax: 200,
  titleMin: 5,
  titleMax: 120,
  descriptionMin: 10,
  descriptionMax: 1500,
  locationMin: 4,
  locationMax: 200,
  landmarkMax: 120,
  householdsMin: 1,
  householdsMax: 50000,
  assignedTeamMax: 80,
  resolutionSummaryMax: 800,
  messageMin: 2,
  messageMax: 1000,
} as const;

export const ADMIN_BOOTSTRAP_EMAIL = 'madhusudankrmk@gmail.com';

export enum ComplaintCategory {
  PIPE_LEAK = 'pipe_leak',
  NO_WATER = 'no_water',
  LOW_PRESSURE = 'low_pressure',
  DIRTY_WATER = 'dirty_water',
  SEWAGE_OVERFLOW = 'sewage_overflow',
  BILLING_METER = 'billing_meter',
  VALVE_DAMAGE = 'valve_damage',
  OTHER = 'other',
}

export enum ComplaintSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

export enum ComplaintStatus {
  SUBMITTED = 'submitted',
  ASSIGNED = 'assigned',
  IN_PROGRESS = 'in_progress',
  RESOLVED = 'resolved',
  CLOSED = 'closed',
}

export enum UpdateAuthorRole {
  RESIDENT = 'resident',
  OFFICER = 'officer',
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  phone?: string;
  ward?: string;
  address?: string;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface WaterComplaint {
  id: string;
  referenceCode: string;
  reporterId: string;
  reporterName: string;
  title: string;
  description: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  status: ComplaintStatus;
  ward: string;
  location: string;
  landmark?: string;
  contactPhone?: string;
  affectedHouseholds?: number;
  assignedTeam?: string;
  resolutionSummary?: string;
  createdAt: Timestamp | Date | null;
  updatedAt: Timestamp | Date | null;
}

export interface ComplaintUpdate {
  id: string;
  complaintId: string;
  authorId: string;
  authorName: string;
  authorRole: UpdateAuthorRole;
  message: string;
  nextStatus?: ComplaintStatus;
  createdAt: Timestamp | Date | null;
}

export const CATEGORY_LABELS: Record<ComplaintCategory, string> = {
  [ComplaintCategory.PIPE_LEAK]: 'Pipe leak / burst',
  [ComplaintCategory.NO_WATER]: 'No water supply',
  [ComplaintCategory.LOW_PRESSURE]: 'Low water pressure',
  [ComplaintCategory.DIRTY_WATER]: 'Discolored / dirty water',
  [ComplaintCategory.SEWAGE_OVERFLOW]: 'Sewage overflow',
  [ComplaintCategory.BILLING_METER]: 'Meter / billing issue',
  [ComplaintCategory.VALVE_DAMAGE]: 'Damaged valve / hydrant',
  [ComplaintCategory.OTHER]: 'Other water issue',
};

export const SEVERITY_LABELS: Record<ComplaintSeverity, string> = {
  [ComplaintSeverity.LOW]: 'Low',
  [ComplaintSeverity.MEDIUM]: 'Medium',
  [ComplaintSeverity.HIGH]: 'High',
  [ComplaintSeverity.CRITICAL]: 'Critical',
};

export const SEVERITY_TEXT_CLASS: Record<ComplaintSeverity, string> = {
  [ComplaintSeverity.LOW]: 'text-slate-400',
  [ComplaintSeverity.MEDIUM]: 'text-sky-400',
  [ComplaintSeverity.HIGH]: 'text-amber-400',
  [ComplaintSeverity.CRITICAL]: 'text-rose-400',
};

export const STATUS_LABELS: Record<ComplaintStatus, string> = {
  [ComplaintStatus.SUBMITTED]: 'Submitted',
  [ComplaintStatus.ASSIGNED]: 'Assigned',
  [ComplaintStatus.IN_PROGRESS]: 'In progress',
  [ComplaintStatus.RESOLVED]: 'Resolved',
  [ComplaintStatus.CLOSED]: 'Closed',
};

export const STATUS_TEXT_CLASS: Record<ComplaintStatus, string> = {
  [ComplaintStatus.SUBMITTED]: 'text-slate-300',
  [ComplaintStatus.ASSIGNED]: 'text-sky-400',
  [ComplaintStatus.IN_PROGRESS]: 'text-amber-400',
  [ComplaintStatus.RESOLVED]: 'text-emerald-400',
  [ComplaintStatus.CLOSED]: 'text-slate-500',
};

export const LIFECYCLE_STEPS: ComplaintStatus[] = [
  ComplaintStatus.SUBMITTED,
  ComplaintStatus.ASSIGNED,
  ComplaintStatus.IN_PROGRESS,
  ComplaintStatus.RESOLVED,
];

export const COMMON_WARDS = [
  'Ward 01 — North Basin',
  'Ward 02 — Riverside',
  'Ward 03 — Central Market',
  'Ward 04 — Eastridge',
  'Ward 05 — Old Town',
  'Ward 06 — Harbor View',
  'Ward 07 — Westgate',
  'Ward 08 — Highlands',
  'Ward 09 — Lakeview',
  'Ward 10 — South Industrial',
];

export function generateReferenceCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const values = new Uint32Array(6);
  crypto.getRandomValues(values);
  for (let i = 0; i < 6; i++) {
    suffix += chars[values[i] % chars.length];
  }
  return `AQ-${suffix}`;
}

export function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function formatTimestamp(value: Timestamp | Date | null | undefined): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

export function formatDateTime(value: Timestamp | Date | null | undefined): string {
  if (!value) return 'Just now';
  const date = value instanceof Date ? value : typeof value.toDate === 'function' ? value.toDate() : null;
  if (!date || Number.isNaN(date.getTime())) return 'Just now';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

export function toMillis(value: Timestamp | Date | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  if (typeof value.toMillis === 'function') return value.toMillis();
  return 0;
}

export interface ComplaintFormValues {
  title: string;
  description: string;
  category: ComplaintCategory;
  severity: ComplaintSeverity;
  ward: string;
  location: string;
  landmark: string;
  contactPhone: string;
  affectedHouseholds: string;
}

export function validateComplaintForm(values: ComplaintFormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = values.title.trim();
  const description = values.description.trim();
  const ward = values.ward.trim();
  const location = values.location.trim();
  const landmark = values.landmark.trim();
  const contactPhone = values.contactPhone.trim();
  const householdsRaw = values.affectedHouseholds.trim();

  if (title.length < SCHEMA_LIMITS.titleMin) {
    errors.title = `Enter at least ${SCHEMA_LIMITS.titleMin} characters.`;
  } else if (title.length > SCHEMA_LIMITS.titleMax) {
    errors.title = `Keep title under ${SCHEMA_LIMITS.titleMax} characters.`;
  }

  if (description.length < SCHEMA_LIMITS.descriptionMin) {
    errors.description = `Describe the issue in at least ${SCHEMA_LIMITS.descriptionMin} characters.`;
  } else if (description.length > SCHEMA_LIMITS.descriptionMax) {
    errors.description = `Keep description under ${SCHEMA_LIMITS.descriptionMax} characters.`;
  }

  if (ward.length < SCHEMA_LIMITS.wardMin || ward.length > SCHEMA_LIMITS.wardMax) {
    errors.ward = `Select or enter a ward (up to ${SCHEMA_LIMITS.wardMax} characters).`;
  }

  if (location.length < SCHEMA_LIMITS.locationMin) {
    errors.location = `Enter a specific address or street (at least ${SCHEMA_LIMITS.locationMin} characters).`;
  } else if (location.length > SCHEMA_LIMITS.locationMax) {
    errors.location = `Keep location under ${SCHEMA_LIMITS.locationMax} characters.`;
  }

  if (landmark.length > SCHEMA_LIMITS.landmarkMax) {
    errors.landmark = `Keep landmark under ${SCHEMA_LIMITS.landmarkMax} characters.`;
  }

  if (contactPhone.length > SCHEMA_LIMITS.phoneMax) {
    errors.contactPhone = `Keep phone number under ${SCHEMA_LIMITS.phoneMax} characters.`;
  }

  if (householdsRaw !== '') {
    const parsed = Number(householdsRaw);
    if (!Number.isInteger(parsed) || parsed < SCHEMA_LIMITS.householdsMin || parsed > SCHEMA_LIMITS.householdsMax) {
      errors.affectedHouseholds = `Enter a whole number between ${SCHEMA_LIMITS.householdsMin} and ${SCHEMA_LIMITS.householdsMax.toLocaleString()}.`;
    }
  }

  return errors;
}
