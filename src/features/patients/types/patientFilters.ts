// features/patients/types/patientFilters.ts
export type PatientFilters = {
  search: string;
  status: string;
  page: number;
  sort: string;
  order: "asc" | "desc";
};