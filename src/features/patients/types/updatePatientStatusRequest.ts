// features/patients/types/updatePatientStatusRequest.ts
import type { PatientStatus } from "./patient";

export type UpdatePatientStatusRequest = {
  status: PatientStatus;
  expectedVersion: number;
};

