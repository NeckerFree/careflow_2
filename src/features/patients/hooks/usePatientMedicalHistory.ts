import { useQuery } from "@tanstack/react-query";
import { getPatientMedicalHistory } from "../api/patientsApi";
import { patientKeys } from "../utils/patientKeys";

export function usePatientMedicalHistory(patientId: string | null) {
  return useQuery({
    queryKey: [...patientKeys.medicalHistories(), patientId],
    queryFn: ({ signal }) => getPatientMedicalHistory(patientId as string, { signal }),
    enabled: Boolean(patientId),
  });
}
