import { Route, Routes } from "react-router";
import { PatientManagement, usePatients, usePatientUiStore } from "../features/patients";
import { AppointmentManagement } from "../features/appointments";
import { useEffect } from "react";
import { useSearchParams } from "react-router";

function AppointmentRoute() {
  const [searchParams] = useSearchParams();
  const selectPatient = usePatientUiStore((state) => state.selectPatient);
  const patientsQuery = usePatients();

  useEffect(() => {
    const patientId = searchParams.get("patientId");
    if (patientId) {
      selectPatient(patientId);
    }
  }, [searchParams, selectPatient]);

  if (patientsQuery.isPending) {
    return <p>Loading patients...</p>;
  }

  if (patientsQuery.isError) {
    return <p role="alert">Unable to load patients: {patientsQuery.error.message}</p>;
  }

  return (
    <AppointmentManagement
      patients={patientsQuery.data?.items ?? []}
    />
  );
}

export function AppRouter() {
  return (
    <Routes>
      <Route path="/app/patients" element={<PatientManagement />} />
      <Route path="/app/appointments" element={<AppointmentRoute />} />
      <Route path="/" element={<PatientManagement />} />
      <Route path="*" element={<PatientManagement />} />
    </Routes>
  );
}