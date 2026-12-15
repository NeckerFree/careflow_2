import type { PatientStatus } from "./patient";

export type UpdatePatientStatusRequest = {
  status: PatientStatus;
  expectedVersion: number;
};

