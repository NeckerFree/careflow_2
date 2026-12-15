// features/patients/types/patient.ts

export const PatientStatus = {
    Active: "active",
    Inactive: "inactive",
    Critical: "critical",
} as const;

export type PatientStatus = (typeof PatientStatus)[keyof typeof PatientStatus];
export type Patient = {
  id: string;
  name: string;
  status: PatientStatus;
  version: number;
  createdAt?: string;
  registrationDate?: string;
  registeredAt?: string;
  identification?: string;
  identificationNumber?: string;
};