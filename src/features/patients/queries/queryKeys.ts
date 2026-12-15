// features/patients/queries/queryKeys.ts
import type { PatientFilters } from "../types/patientFilters";

export const queryKeys = {
  all: ["patients"] as const,

  lists: () => [...queryKeys.all, "list"] as const,

  list: (filters: PatientFilters) =>
    [...queryKeys.lists(), filters] as const,

  details: () => [...queryKeys.all, "detail"] as const,

  detail: (id: string) =>
    [...queryKeys.details(), id] as const,

  medicalHistories: () =>
    [...queryKeys.all, "medical-history"] as const,

  medicalHistory: (id: string) =>
    [...queryKeys.medicalHistories(), id] as const,
};
