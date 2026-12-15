// features/patients/types/patientDetails.ts
export type PatientDetails = {
  id: string;
  firstName: string;
  lastName: string;
  email?: string;
  phone?: string;
  address?: string;
};