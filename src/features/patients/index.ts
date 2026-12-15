// features/patients/index.ts
export { default as PatientManagement } from "./components/PatientManagement";
export { usePatients } from "./hooks/usePatients";
export {
  useSelectedPatientId,
  useSelectPatient,
} from "./hooks/usePatientSelection";
export type { Patient } from "./types/patient";