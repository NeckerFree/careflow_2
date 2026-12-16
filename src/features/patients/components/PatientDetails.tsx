// features/patients/components/PatientDetails.tsx
import { usePatientDetails } from "../hooks/usePatientDetails";
import { usePatientMedicalHistory } from "../hooks/usePatientMedicalHistory";
import Button from "../../../shared/components/Button";

export function PatientDetails({
  patientId,
  onScheduleAppointment,
}: {
  patientId: string | null;
  onScheduleAppointment?: (patientId: string, patientName: string) => void;
}) {
  const detailsQuery = usePatientDetails(patientId);
  const historyQuery = usePatientMedicalHistory(patientId);

  if (!patientId) {
    return <p>Select a patient to view details.</p>;
  }

  return (
    <section aria-labelledby="patient-details-heading">
      <h2 id="patient-details-heading">Patient details</h2>
      {detailsQuery.isPending && <p>Loading patient details...</p>}
      {detailsQuery.isError && (
        <div>
          <p role="alert">Unable to load patient details: {detailsQuery.error.message}</p>
          <Button variant="secondary" onClick={() => detailsQuery.refetch()}>Retry</Button>
        </div>
      )}
      {detailsQuery.data && (
        <>
          <dl>
            <dt>Name</dt>
            <dd>{detailsQuery.data.firstName} {detailsQuery.data.lastName}</dd>
            {detailsQuery.data.email && (
              <>
                <dt>Email</dt>
                <dd>{detailsQuery.data.email}</dd>
              </>
            )}
            {detailsQuery.data.phone && (
              <>
                <dt>Phone</dt>
                <dd>{detailsQuery.data.phone}</dd>
              </>
            )}
            {detailsQuery.data.address && (
              <>
                <dt>Address</dt>
                <dd>{detailsQuery.data.address}</dd>
              </>
            )}
          </dl>
          <Button
            onClick={() =>
              onScheduleAppointment?.(
                patientId,
                `${detailsQuery.data.firstName} ${detailsQuery.data.lastName}`,
              )
            }
            disabled={!patientId}
          >
            Schedule appointment for {detailsQuery.data.firstName} {detailsQuery.data.lastName}
          </Button>
        </>
      )}

      <h3>Medical history</h3>
      {historyQuery.isPending && <p>Loading medical history...</p>}
      {historyQuery.isError && (
        <div>
          <p role="alert">Unable to load medical history: {historyQuery.error.message}</p>
          <Button variant="secondary" onClick={() => historyQuery.refetch()}>Retry</Button>
        </div>
      )}
      {historyQuery.data && (
        historyQuery.data.length === 0
          ? <p>No medical history available.</p>
          : <ul>
              {historyQuery.data.map((entry) => (
                <li key={entry.id}>
                  <strong>{entry.summary}</strong>
                  <p>{entry.details}</p>
                </li>
              ))}
            </ul>
      )}
    </section>
  );
}
