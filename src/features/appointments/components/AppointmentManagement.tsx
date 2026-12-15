// features/appointments/components/AppointmentManagement.tsx
import { useEffect, useMemo, useReducer, useRef, useState, type FormEvent } from "react";
import type { Patient } from "../../patients";
import { useSelectedPatientId } from "../../patients";
import {
  appointmentWorkflowReducer,
  initialAppointmentWorkflowState,
  canTransitionWorkflowStep,
} from "../workflows/appointmentWorkflow";
import { useCreateAppointment } from "../hooks/useCreateAppointment";
import type { CreateAppointment } from "../types/appointment";
import { AppointmentApiError } from "../api/appointmentApi";
import Button from "../../../shared/components/Button";
import { useAppointments } from "../hooks/useAppointments";

interface AppointmentManagementProps {
  patients: Patient[];
}

function getLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export default function AppointmentManagement({
  patients,
}: AppointmentManagementProps) {
  const [workflow, dispatch] = useReducer(
    appointmentWorkflowReducer,
    initialAppointmentWorkflowState,
  );
  const appointmentsQuery = useAppointments();
  const sharedSelectedPatientId = useSelectedPatientId();
  const previousSharedSelection = useRef(sharedSelectedPatientId);
  const initializedFromSelection = useRef(false);
  const [patientChangeNotice, setPatientChangeNotice] = useState(false);
  const [transitionError, setTransitionError] = useState("");
  const submissionKeys = useRef<{
    fingerprint: string;
    key: string;
  } | null>(null);
  const createAppointmentMutation = useCreateAppointment();

  useEffect(() => {
    if (
      !initializedFromSelection.current &&
      sharedSelectedPatientId &&
      workflow.selectedPatientId === null
    ) {
      dispatch({
        type: "SET_SELECTED_PATIENT",
        patientId: sharedSelectedPatientId,
      });
      initializedFromSelection.current = true;
    }
  }, [sharedSelectedPatientId, workflow.selectedPatientId]);

  useEffect(() => {
    if (
      previousSharedSelection.current !== sharedSelectedPatientId &&
      sharedSelectedPatientId &&
      workflow.selectedPatientId !== null &&
      workflow.selectedPatientId !== sharedSelectedPatientId
    ) {
      setPatientChangeNotice(true);
    }
    previousSharedSelection.current = sharedSelectedPatientId;
  }, [sharedSelectedPatientId, workflow.selectedPatientId]);

  const selectedPatient = useMemo(
    () => patients.find((patient) => patient.id === workflow.selectedPatientId),
    [patients, workflow.selectedPatientId],
  );

  const createAppointments = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (
      !selectedPatient ||
      !workflow.date ||
      !workflow.time ||
      !workflow.appointmentType
    ) return;

    const fingerprint = JSON.stringify({
      patientId: selectedPatient.id,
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
        key: crypto.randomUUID(),
      };
    }

    const request: CreateAppointment = {
      patientId: Number(selectedPatient.id),
      date: workflow.date,
      time: workflow.time,
      reason: workflow.reason.trim(),
      appointmentType: workflow.appointmentType,
      notes: workflow.notes.trim(),
      optionalInformation: workflow.optionalInformation.trim(),
      idempotencyKey: submissionKeys.current?.key,
    };

    try {
      await createAppointmentMutation.mutateAsync(request);
      submissionKeys.current = null;
      dispatch({ type: "RESET" });
    } catch {
      // Mutation error is rendered below; preserve the draft for retry.
    }
  };

  const stepOneValid =
    canTransitionWorkflowStep(workflow, 2, new Date());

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
          <Button
            onClick={() => {
              dispatch({
                type: "SET_SELECTED_PATIENT",
                patientId: sharedSelectedPatientId,
              });
              setPatientChangeNotice(false);
            }}
            disabled={createAppointmentMutation.isPending}
          >
            Use selected patient
          </Button>
          <Button
            variant="secondary"
            onClick={() => setPatientChangeNotice(false)}
            disabled={createAppointmentMutation.isPending}
          >
            Keep draft
          </Button>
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
              <Button
                onClick={() => {
                  dispatch({ type: "PREVIOUS_STEP" });
                  dispatch({ type: "PREVIOUS_STEP" });
                }}
              >
                Fix appointment fields
              </Button>
            )}
        </div>
      )}

      {transitionError && <p role="alert">{transitionError}</p>}

      <form onSubmit={createAppointments}>
        <fieldset disabled={createAppointmentMutation.isPending}>
          <p aria-live="polite">Step {workflow.step} of 3</p>

        {workflow.step === 1 && (
          <fieldset>
            <legend>Step 1: Patient and appointment</legend>
            <fieldset>
              <legend>Select patient</legend>
              {patients.length === 0 ? (
                <p>No patients available.</p>
              ) : (
                patients.map((patient) => (
                  <label key={patient.id}>
                    <input
                      type="radio"
                      name="appointment-patient"
                      checked={workflow.selectedPatientId === patient.id}
                      disabled={createAppointmentMutation.isPending}
                      onChange={() =>
                        dispatch({
                          type: "SET_SELECTED_PATIENT",
                          patientId: patient.id,
                        })
                      }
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
                min={getLocalDateString(new Date())}
                disabled={createAppointmentMutation.isPending}
                onChange={(event) => dispatch({ type: "SET_DATE", value: event.target.value })}
                required
              />
            </label>

            <label>
              Time
              <input
                type="time"
                value={workflow.time}
                disabled={createAppointmentMutation.isPending}
                onChange={(event) => dispatch({ type: "SET_TIME", value: event.target.value })}
                required
              />
            </label>

            <label>
              Appointment type
              <select
                value={workflow.appointmentType}
                disabled={createAppointmentMutation.isPending}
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

            <Button
              onClick={goToNextStep}
              disabled={!stepOneValid || createAppointmentMutation.isPending}
            >
              Next
            </Button>
          </fieldset>
        )}

        {workflow.step === 2 && (
          <fieldset>
            <legend>Step 2: Additional information</legend>
            <label>
              Reason for visit
              <textarea
                value={workflow.reason}
                disabled={createAppointmentMutation.isPending}
                onChange={(event) =>
                  dispatch({ type: "SET_REASON", value: event.target.value })
                }
              />
            </label>

            <label>
              Notes
              <textarea
                value={workflow.notes}
                disabled={createAppointmentMutation.isPending}
                onChange={(event) =>
                  dispatch({ type: "SET_NOTES", value: event.target.value })
                }
              />
            </label>

            <label>
              Optional information
              <textarea
                value={workflow.optionalInformation}
                disabled={createAppointmentMutation.isPending}
                onChange={(event) =>
                  dispatch({
                    type: "SET_OPTIONAL_INFORMATION",
                    value: event.target.value,
                  })
                }
              />
            </label>

            <Button
              variant="secondary"
              onClick={() => dispatch({ type: "PREVIOUS_STEP" })}
              disabled={createAppointmentMutation.isPending}
            >
              Previous
            </Button>
            <Button
              onClick={goToNextStep}
              disabled={createAppointmentMutation.isPending}
            >
              Next
            </Button>
          </fieldset>
        )}

        {workflow.step === 3 && (
          <fieldset>
            <legend>Step 3: Review and confirmation</legend>
            <dl>
              <dt>Patient</dt>
              <dd>{selectedPatient?.name ?? "Not selected"}</dd>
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

            <Button
              variant="secondary"
              onClick={() => dispatch({ type: "PREVIOUS_STEP" })}
              disabled={createAppointmentMutation.isPending}
            >
              Previous
            </Button>
            <Button
              type="submit"
              disabled={createAppointmentMutation.isPending}
            >
              {createAppointmentMutation.isPending
                ? "Creating..."
                : "Create appointment"}
            </Button>
          </fieldset>
        )}
        </fieldset>
      </form>

      <h3>Appointments</h3>
      {appointmentsQuery.isPending && <p>Loading appointments...</p>}
      {appointmentsQuery.isError && (
        <p role="alert">
          Unable to load appointments: {appointmentsQuery.error.message}
        </p>
      )}
      {appointmentsQuery.data?.length === 0 ? (
        <p>No appointments scheduled.</p>
      ) : appointmentsQuery.data ? (
        <ul>
          {appointmentsQuery.data.map((appointment) => (
            <li key={appointment.id}>
              <strong>{appointment.patientName ?? appointment.patientId}</strong> — {appointment.date} at {appointment.time}
              {appointment.reason ? ` (${appointment.reason})` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
