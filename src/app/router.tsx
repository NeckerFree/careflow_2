// app/router.tsx
import { Route, Routes } from "react-router";
import { PatientManagement, usePatients, useSelectPatient } from "../features/patients";
import { AppointmentManagement } from "../features/appointments";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import Modal from "../shared/components/Modal";

function AppointmentRoute() {
  const [searchParams] = useSearchParams();
  const selectPatient = useSelectPatient();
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
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const patientsQuery = usePatients();
  const openAppointmentModal = () => setIsAppointmentModalOpen(true);
  const closeAppointmentModal = () => setIsAppointmentModalOpen(false);

  function PatientRoute() {
    return (
      <>
        <PatientManagement onScheduleAppointment={openAppointmentModal} />
        {isAppointmentModalOpen && (
          <Modal
            isOpen={isAppointmentModalOpen}
            onClose={closeAppointmentModal}
            title="Create appointment"
            className="appointment-modal"
          >
            {patientsQuery.isPending ? (
              <p>Loading patients...</p>
            ) : patientsQuery.isError ? (
              <p role="alert">
                Unable to load patients: {patientsQuery.error.message}
              </p>
            ) : (
              <AppointmentManagement
                patients={patientsQuery.data?.items ?? []}
              />
            )}
          </Modal>
        )}
      </>
    );
  }

  return (
    <Routes>
      <Route path="/app/patients" element={<PatientRoute />} />
      <Route path="/app/appointments" element={<AppointmentRoute />} />
      <Route path="/" element={<PatientRoute />} />
      <Route path="*" element={<PatientRoute />} />
    </Routes>
  );
}