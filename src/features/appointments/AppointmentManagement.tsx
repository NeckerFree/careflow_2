import { useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from "react";
import type { Appointment } from "./types/appointment";
import type { Patient } from "../patients";
import { usePatientUiStore } from "../patients";
import {
  appointmentWorkflowReducer,
  initialAppointmentWorkflowState,
} from "./workflows/appointmentWorkflow";
import { useCreateAppointment } from "./hooks/useCreateAppointment";
import type { CreateAppointment } from "./types/appointment";
import { AppointmentApiError } from "./api/appointmentApi";

// export interface Patient {
//   id: string;
//   name: string;
// }



interface AppointmentManagementProps {
  patients: Patient[];
  initialAppointments?: Appointment[];
  onAppointmentsChange?: (appointments: Appointment[]) => void;
}

export default function AppointmentManagement({
  patients,
  initialAppointments = [],
  onAppointmentsChange,
}: AppointmentManagementProps) {
  const [workflow, dispatch] = useReducer(
    appointmentWorkflowReducer,
    initialAppointmentWorkflowState,
  );
  const [appointments, setAppointments] = useState<Appointment[]>(initialAppointments);
  const sharedSelectedPatientId = usePatientUiStore((state) => state.selectedPatientId);
  const previousSharedSelection = useRef(sharedSelectedPatientId);
  const initializedFromSelection = useRef(false);
  const [patientChangeNotice, setPatientChangeNotice] = useState(false);
  const [transitionError, setTransitionError] = useState("");
  const submissionKeys = useRef<{
    fingerprint: string;
    keys: Record<string, string>;
  } | null>(null);
  const createAppointmentMutation = useCreateAppointment();

  useEffect(() => {
    if (
      !initializedFromSelection.current &&
      sharedSelectedPatientId &&
      workflow.selectedPatientIds.length === 0
    ) {
      dispatch({
        type: "SET_SELECTED_PATIENTS",
        patientIds: [sharedSelectedPatientId],
      });
      initializedFromSelection.current = true;
    }
  }, [sharedSelectedPatientId, workflow.selectedPatientIds.length]);

  useEffect(() => {
    if (
      previousSharedSelection.current !== sharedSelectedPatientId &&
      sharedSelectedPatientId &&
      workflow.selectedPatientIds.length > 0 &&
      !workflow.selectedPatientIds.includes(sharedSelectedPatientId)
    ) {
      setPatientChangeNotice(true);
    }
    previousSharedSelection.current = sharedSelectedPatientId;
  }, [sharedSelectedPatientId, workflow.selectedPatientIds]);

  const selectedPatients = useMemo(
    () => patients.filter((patient) => workflow.selectedPatientIds.includes(patient.id)),
    [patients, workflow.selectedPatientIds],
  );

  const togglePatient = (patientId: string) => {
    dispatch({ type: "TOGGLE_PATIENT", patientId });
  };

  const createAppointments = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      !selectedPatients.length ||
      !workflow.date ||
      !workflow.time ||
      !workflow.appointmentType
    ) return;

    const fingerprint = JSON.stringify({
      patientIds: selectedPatients.map((patient) => patient.id),
      date: workflow.date,
      time: workflow.time,
      appointmentType: workflow.appointmentType,
      reason: workflow.reason,
      notes: workflow.notes,
      optionalInformation: workflow.optionalInformation,
    });

    if (submissionKeys.current?.fingerprint !== fingerprint) {
      submissionKeys.current = {
        fingerprint,
        keys: Object.fromEntries(
          selectedPatients.map((patient) => [patient.id, crypto.randomUUID()]),
        ),
      };
    }

    const requests: CreateAppointment[] = selectedPatients.map((patient) => ({
      patientId: Number(patient.id),
      date: workflow.date,
      time: workflow.time,
      reason: workflow.reason.trim(),
      appointmentType: workflow.appointmentType,
      notes: workflow.notes.trim(),
      optionalInformation: workflow.optionalInformation.trim(),
      idempotencyKey: submissionKeys.current?.keys[patient.id],
    }));

    try {
      const created = await Promise.all(
        requests.map((request) => createAppointmentMutation.mutateAsync(request)),
      );
      setAppointments((current) => {
        const next = [...current, ...created];
        onAppointmentsChange?.(next);
        return next;
      });
      submissionKeys.current = null;
      dispatch({ type: "RESET" });
    } catch {
      // Mutation error is rendered below; preserve the draft for retry.
    }
  };

  const stepOneValid =
    selectedPatients.length > 0 &&
    Boolean(workflow.date) &&
    Boolean(workflow.time) &&
    Boolean(workflow.appointmentType) &&
    (!workflow.date ||
      workflow.date >= new Date().toISOString().slice(0, 10));

  const goToNextStep = () => {
    if (workflow.step === 1) {
      if (!stepOneValid) {
        setTransitionError(
          "Select at least one patient and enter a future date, time, and appointment type.",
        );
        return;
      }
      setTransitionError("");
      dispatch({ type: "NEXT_STEP" });
      return;
    }
    setTransitionError("");
    dispatch({ type: "NEXT_STEP" });
  };

  return (
    <section aria-labelledby="appointment-management-title">
      <h2 id="appointment-management-title">Appointment Management</h2>

      {patientChangeNotice && sharedSelectedPatientId && (
        <div role="alert">
          <p>
            The shared patient selection changed. Your existing appointment draft was kept unchanged.
          </p>
          <button
            type="button"
            onClick={() => {
              dispatch({
                type: "SET_SELECTED_PATIENTS",
                patientIds: [sharedSelectedPatientId],
              });
              setPatientChangeNotice(false);
            }}
          >
            Use selected patient
          </button>
          <button type="button" onClick={() => setPatientChangeNotice(false)}>
            Keep draft
          </button>
        </div>
      )}

      {createAppointmentMutation.isError && (
        <div role="alert">
          <p>
            {createAppointmentMutation.error instanceof AppointmentApiError
              ? createAppointmentMutation.error.message
              : `Unable to create appointment: ${createAppointmentMutation.error.message}`}
          </p>
          {createAppointmentMutation.error instanceof AppointmentApiError &&
            Object.entries(createAppointmentMutation.error.fieldErrors).map(
              ([field, messages]) => (
                <p key={field}>
                  <strong>{field}:</strong> {messages.join(" ")}
                </p>
              ),
            )}
          {createAppointmentMutation.error instanceof AppointmentApiError &&
            createAppointmentMutation.error.fieldErrors.date && (
              <button
                type="button"
                onClick={() => {
                  dispatch({ type: "PREVIOUS_STEP" });
                  dispatch({ type: "PREVIOUS_STEP" });
                }}
              >
                Fix appointment fields
              </button>
            )}
        </div>
      )}

      {transitionError && <p role="alert">{transitionError}</p>}

      <form onSubmit={createAppointments}>
        <p aria-live="polite">Step {workflow.step} of 3</p>

        {workflow.step === 1 && (
          <fieldset>
            <legend>Step 1: Patient and appointment</legend>
            <fieldset>
              <legend>Select patients</legend>
              {patients.length === 0 ? (
                <p>No patients available.</p>
              ) : (
                patients.map((patient) => (
                  <label key={patient.id}>
                    <input
                      type="checkbox"
                      checked={workflow.selectedPatientIds.includes(patient.id)}
                      onChange={() => togglePatient(patient.id)}
                    />
                    {patient.name}
                  </label>
                ))
              )}
            </fieldset>

            <label>
              Date
              <input
                type="date"
                value={workflow.date}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(event) => dispatch({ type: "SET_DATE", value: event.target.value })}
                required
              />
            </label>

            <label>
              Time
              <input
                type="time"
                value={workflow.time}
                onChange={(event) => dispatch({ type: "SET_TIME", value: event.target.value })}
                required
              />
            </label>

            <label>
              Appointment type
              <select
                value={workflow.appointmentType}
                onChange={(event) =>
                  dispatch({ type: "SET_APPOINTMENT_TYPE", value: event.target.value })
                }
                required
              >
                <option value="">Select type</option>
                <option value="Consultation">Consultation</option>
                <option value="Follow-up">Follow-up</option>
                <option value="Check-up">Check-up</option>
              </select>
            </label>

            <button type="button" onClick={goToNextStep} disabled={!stepOneValid}>
              Next
            </button>
          </fieldset>
        )}

        {workflow.step === 2 && (
          <fieldset>
            <legend>Step 2: Additional information</legend>
            <label>
              Reason for visit
              <textarea
                value={workflow.reason}
                onChange={(event) =>
                  dispatch({ type: "SET_REASON", value: event.target.value })
                }
              />
            </label>

            <label>
              Notes
              <textarea
                value={workflow.notes}
                onChange={(event) =>
                  dispatch({ type: "SET_NOTES", value: event.target.value })
                }
              />
            </label>

            <label>
              Optional information
              <textarea
                value={workflow.optionalInformation}
                onChange={(event) =>
                  dispatch({
                    type: "SET_OPTIONAL_INFORMATION",
                    value: event.target.value,
                  })
                }
              />
            </label>

            <button type="button" onClick={() => dispatch({ type: "PREVIOUS_STEP" })}>
              Previous
            </button>
            <button type="button" onClick={goToNextStep}>
              Next
            </button>
          </fieldset>
        )}

        {workflow.step === 3 && (
          <fieldset>
            <legend>Step 3: Review and confirmation</legend>
            <dl>
              <dt>Patients</dt>
              <dd>{selectedPatients.map((patient) => patient.name).join(", ")}</dd>
              <dt>Date</dt>
              <dd>{workflow.date}</dd>
              <dt>Time</dt>
              <dd>{workflow.time}</dd>
              <dt>Appointment type</dt>
              <dd>{workflow.appointmentType}</dd>
              <dt>Reason for visit</dt>
              <dd>{workflow.reason || "Not provided"}</dd>
              <dt>Notes</dt>
              <dd>{workflow.notes || "Not provided"}</dd>
              <dt>Optional information</dt>
              <dd>{workflow.optionalInformation || "Not provided"}</dd>
            </dl>

            <button type="button" onClick={() => dispatch({ type: "PREVIOUS_STEP" })}>
              Previous
            </button>
            <button
              type="submit"
              disabled={createAppointmentMutation.isPending}
            >
              {createAppointmentMutation.isPending
                ? "Creating..."
                : `Create appointment${selectedPatients.length > 1 ? "s" : ""}`}
            </button>
          </fieldset>
        )}
      </form>

      <h3>Appointments</h3>
      {appointments.length === 0 ? (
        <p>No appointments scheduled.</p>
      ) : (
        <ul>
          {appointments.map((appointment) => (
            <li key={appointment.id}>
              <strong>{appointment.patientName ?? appointment.patientId}</strong> — {appointment.date} at {appointment.time}
              {appointment.reason ? ` (${appointment.reason})` : ""}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
