// features/patients/components/PatientList.tsx
import type { Patient, PatientStatus } from "../types/patient";
import { usePatientStatusMutation } from "../hooks/usePatientStatusMutation";
import { PatientVersionConflictError } from "../api/patientsApi";
import Button from "../../../shared/components/Button";

type PatientListProps = {
  patients: Patient[];
  selectedPatientId: string | null;
  onSelectPatient: (patientId: string | null) => void;
};

const statuses: PatientStatus[] = ["active", "inactive", "critical"];
function isPatientStatus(value: string): value is PatientStatus {
  return value === "active" || value === "inactive" || value === "critical";
}

export default function PatientList({
  patients,
  selectedPatientId,
  onSelectPatient,
}: PatientListProps) {
  const statusMutation = usePatientStatusMutation();

  return (
    <div className="patient-list">
      {statusMutation.isError && (
        <div>
          <p role="alert">
            {statusMutation.error instanceof PatientVersionConflictError
              ? statusMutation.error.message
              : `Unable to update patient status: ${statusMutation.error.message}`}
          </p>
          {statusMutation.variables && (
            <Button
              variant="secondary"
              onClick={() => {
                const latest = patients.find(
                  (candidate) =>
                    candidate.id === String(statusMutation.variables?.patientId)
                );
                if (latest) {
                  statusMutation.mutate({
                    ...statusMutation.variables,
                    expectedVersion: latest.version,
                  });
                }
              }}
            >
              Review and retry with latest version
            </Button>
          )}
        </div>
      )}
      <table className="patient-table">
        <thead>
          <tr>
            <th scope="col">Name</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {patients.map((patient) => {
            const patientId = String(patient.id);
            const isSelected = selectedPatientId === patientId;

            return (
              <tr
                key={patient.id}
                aria-current={isSelected ? "true" : undefined}
                onClick={() => onSelectPatient(isSelected ? null : patientId)}
                style={{ cursor: "pointer" }}
              >
                <td>
                  <button
                    type="button"
                    className="patient-table__name"
                    aria-pressed={isSelected}
                    onClick={(event) => {
                      event.stopPropagation();
                      onSelectPatient(isSelected ? null : patientId);
                    }}
                  >
                    {patient.name}
                  </button>
                </td>
                <td>
                  <label onClick={(event) => event.stopPropagation()}>
                    <span className="patient-table__status-label">
                      Status for {patient.name}
                    </span>
                    <select
                      value={patient.status}
                      disabled={statusMutation.isPending}
                      onChange={(event) => {
                        if (isPatientStatus(event.target.value)) {
                          statusMutation.mutate({
                            patientId: Number(patient.id),
                            status: event.target.value,
                            expectedVersion: patient.version,
                          });
                        }
                      }}
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </label>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
