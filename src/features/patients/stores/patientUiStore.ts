// features/patients/stores/patientUiStore.ts

import { create } from "zustand";

type PatientUiState = {
  selectedPatientId: string | null;
  selectPatient: (id: string | null) => void;
};

export const usePatientUiStore = create<PatientUiState>((set) => ({
  selectedPatientId: null,
  selectPatient: (id) => set({ selectedPatientId: id }),
}));