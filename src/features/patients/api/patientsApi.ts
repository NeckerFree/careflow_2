// features/patients/api/patientsApi.ts
import type { MedicalHistoryEntry } from "../types/medicalHistoryEntry";
import type { Patient, PatientStatus } from "../types/patient";
import type { PatientDetails } from "../types/patientDetails";
import type { UpdatePatientStatusRequest } from "../types/updatePatientStatusRequest";
import type { PatientFilters } from "../types/patientFilters";
import { apiUrl } from "../../../shared/api/apiConfig";

export class PatientVersionConflictError extends Error {
  readonly latestPatient?: Patient;

  constructor(
    message = "This patient changed since it was opened. Review the latest data before retrying.",
    latestPatient?: Patient,
  ) {
    super(message);
    this.name = "PatientVersionConflictError";
    this.latestPatient = latestPatient;
  }
}

export async function updatePatientStatus(
  patientId: number,
  status: PatientStatus,
  expectedVersion: number
): Promise<Patient> {
  const request: UpdatePatientStatusRequest = { status, expectedVersion };
  const response = await fetch(apiUrl(`/patients/${patientId}/status`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
  });

  if (response.status === 409) {
    try {
      const body = await response.json() as {
        message?: string;
        patient?: Patient;
        latestPatient?: Patient;
        currentPatient?: Patient;
      };
      const latestPatient =
        body.patient ?? body.latestPatient ?? body.currentPatient;
      throw new PatientVersionConflictError(body.message, latestPatient);
    } catch (error) {
      if (error instanceof PatientVersionConflictError) throw error;
      throw new PatientVersionConflictError();
    }
  }

  if (!response.ok) {
    throw new Error(`Failed to update patient status: ${response.statusText}`);
  }

  return response.json();
}

export type PatientPage = {
  items: Patient[];
  totalPages: number;
};

export async function getPatients(
  filters: PatientFilters,
  { signal }: { signal?: AbortSignal } = {},
): Promise<PatientPage> {
  const params = new URLSearchParams({
    search: filters.search,
    status: filters.status,
    sort: filters.sort,
    order: filters.order,
    page: String(filters.page),
  });
  const response = await fetch(apiUrl(`/patients?${params.toString()}`), { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch patients: ${response.statusText}`);
  }
  return response.json();
}

export async function getPatient(
  patientId: string,
  { signal }: { signal?: AbortSignal }
): Promise<PatientDetails> {
  const response = await fetch(apiUrl(`/patients/${encodeURIComponent(patientId)}`), { signal });
  if (!response.ok) {
    throw new Error(`Failed to fetch patient details: ${response.statusText}`);
  }
  return response.json();
}

export async function getPatientMedicalHistory(
  patientId: string,
  { signal }: { signal?: AbortSignal }
): Promise<MedicalHistoryEntry[]> {
  const response = await fetch(
    apiUrl(`/patients/${encodeURIComponent(patientId)}/medical-history`),
    { signal }
  );
  if (!response.ok) {
    throw new Error(`Failed to fetch medical history: ${response.statusText}`);
  }
  return response.json();
}