// app/router.tsx
import { Route, Routes } from "react-router";
import {
  PatientManagement,
  usePatients,
  useSelectedPatientId,
  useSelectPatient,
} from "../features/patients";
import { AppointmentManagement } from "../features/appointments";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import Modal from "../shared/components/Modal";

function AppointmentRoute() {
  const [searchParams] = useSearchParams();
  const selectPatient = useSelectPatient();
  const selectedPatientId = useSelectedPatientId();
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

  const selectedPatient = patientsQuery.data?.items.find(
    (patient) => patient.id === selectedPatientId,
  );

  return (
    <AppointmentManagement
      patient={
        selectedPatient
          ? { id: selectedPatient.id, name: selectedPatient.name }
          : null
      }
    />
  );
}

export function AppRouter() {
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [appointmentPatient, setAppointmentPatient] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const selectedPatientId = useSelectedPatientId();
  const patientsQuery = usePatients();
  const openAppointmentModal = (patientId: string, patientName: string) => {
    if (selectedPatientId !== patientId) return;
    setAppointmentPatient({ id: patientId, name: patientName });
    setIsAppointmentModalOpen(true);
  };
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
                patient={appointmentPatient}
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