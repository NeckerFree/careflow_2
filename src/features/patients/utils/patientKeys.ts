import type { PatientFilters } from "../types/patientFilters";

export const patientKeys = {
  all: ["patients"] as const,

  lists: () => [...patientKeys.all, "list"] as const,

  list: (filters: PatientFilters) =>
    [...patientKeys.lists(), {
      search: filters.search.trim(),
      status: filters.status,
      page: filters.page,
      sort: filters.sort,
      order: filters.order,
    }] as const,

  details: () => [...patientKeys.all, "detail"] as const,

  detail: (id: string) =>
    [...patientKeys.details(), id] as const,

  medicalHistories: () =>
    [...patientKeys.all, "medical-history"] as const,

  medicalHistory: (id: string) =>
    [...patientKeys.medicalHistories(), id] as const,
};
