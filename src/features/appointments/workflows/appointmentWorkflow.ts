// features/appointments/workflows/appointmentWorkflow.ts
export type AppointmentWorkflowState = {
  step: 1 | 2 | 3;
  selectedPatientId: string | null;
  date: string;
  time: string;
  appointmentType: string;
  notes: string;
  reason: string;
  optionalInformation: string;
};

export type AppointmentWorkflowAction =
  | { type: "SET_DATE"; value: string }
  | { type: "SET_TIME"; value: string }
  | { type: "SET_APPOINTMENT_TYPE"; value: string }
  | { type: "SET_NOTES"; value: string }
  | { type: "SET_REASON"; value: string }
  | { type: "SET_OPTIONAL_INFORMATION"; value: string }
  | { type: "SET_SELECTED_PATIENT"; patientId: string | null }
  | { type: "NEXT_STEP" }
  | { type: "PREVIOUS_STEP" }
  | { type: "RESET" };

export const initialAppointmentWorkflowState: AppointmentWorkflowState = {
  step: 1,
  selectedPatientId: null,
  date: "",
  time: "",
  appointmentType: "",
  notes: "",
  reason: "",
  optionalInformation: "",
};

export function canTransitionWorkflowStep(
  state: AppointmentWorkflowState,
  targetStep: 2 | 3,
  now: Date,
): boolean {
  if (targetStep === 2 || targetStep === 3) {
    const appointmentDateTime = new Date(`${state.date}T${state.time}`);

    return (
      Boolean(state.selectedPatientId) &&
      Boolean(state.appointmentType) &&
      !Number.isNaN(appointmentDateTime.getTime()) &&
      appointmentDateTime.getTime() > now.getTime()
    );
  }

  return false;
}

export function appointmentWorkflowReducer(
  state: AppointmentWorkflowState,
  action: AppointmentWorkflowAction,
  now: Date = new Date(),
): AppointmentWorkflowState {
  switch (action.type) {
    case "SET_DATE":
      return { ...state, date: action.value };
    case "SET_TIME":
      return { ...state, time: action.value };
    case "SET_APPOINTMENT_TYPE":
      return { ...state, appointmentType: action.value };
    case "SET_NOTES":
      return { ...state, notes: action.value };
    case "SET_REASON":
      return { ...state, reason: action.value };
    case "SET_OPTIONAL_INFORMATION":
      return { ...state, optionalInformation: action.value };
    case "SET_SELECTED_PATIENT":
      return { ...state, selectedPatientId: action.patientId };
    case "NEXT_STEP":
      if (state.step === 1 && !canTransitionWorkflowStep(state, 2, now)) {
        return state;
      }
      if (state.step === 2 && !canTransitionWorkflowStep(state, 3, now)) {
        return state;
      }
      return {
        ...state,
        step: state.step === 1 ? 2 : state.step === 2 ? 3 : 3,
      };
    case "PREVIOUS_STEP":
      return { ...state, step: state.step === 3 ? 2 : state.step === 2 ? 1 : 1 };
    case "RESET":
      return {
        ...initialAppointmentWorkflowState,
        selectedPatientId: null,
      };
  }
}
