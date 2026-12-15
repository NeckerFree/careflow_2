import { Link } from "react-router";
import { usePatientDetails } from "../hooks/usePatientDetails";
import { usePatientMedicalHistory } from "../hooks/usePatientMedicalHistory";

export function PatientDetails({ patientId }: { patientId: string | null }) {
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
          <button type="button" onClick={() => detailsQuery.refetch()}>Retry</button>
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
          <Link to={`/app/appointments?patientId=${encodeURIComponent(patientId)}`}>
            Schedule appointment for {detailsQuery.data.firstName} {detailsQuery.data.lastName}
          </Link>
        </>
      )}

      <h3>Medical history</h3>
      {historyQuery.isPending && <p>Loading medical history...</p>}
      {historyQuery.isError && (
        <div>
          <p role="alert">Unable to load medical history: {historyQuery.error.message}</p>
          <button type="button" onClick={() => historyQuery.refetch()}>Retry</button>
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
