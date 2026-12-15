// features/patients/hooks/usePatient.ts
import { useQuery } from "@tanstack/react-query";
import { getPatient } from "../api/patientsApi";
import { queryKeys as patientKeys } from "../queries/queryKeys";

export function usePatient(patientId: string | null) {
  return useQuery({
    queryKey: patientKeys.detail(patientId ?? ""),
    queryFn: ({ signal }) => getPatient(patientId as string, { signal }),
    enabled: Boolean(patientId),
  });
}

export { usePatient as usePatientDetails };