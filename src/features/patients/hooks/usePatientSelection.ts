// features/patients/hooks/usePatientSelection.ts
import { usePatientUiStore } from "../stores/patientUiStore";

export function useSelectedPatientId() {
  return usePatientUiStore((state) => state.selectedPatientId);
}

export function useSelectPatient() {
  return usePatientUiStore((state) => state.selectPatient);
}
