export type AppointmentWorkflowState = {
  step: 1 | 2 | 3;
  selectedPatientIds: string[];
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
  | { type: "TOGGLE_PATIENT"; patientId: string }
  | { type: "SET_SELECTED_PATIENTS"; patientIds: string[] }
  | { type: "NEXT_STEP" }
  | { type: "PREVIOUS_STEP" }
  | { type: "RESET" };

export const initialAppointmentWorkflowState: AppointmentWorkflowState = {
  step: 1,
  selectedPatientIds: [],
  date: "",
  time: "",
  appointmentType: "",
  notes: "",
  reason: "",
  optionalInformation: "",
};

export function appointmentWorkflowReducer(
  state: AppointmentWorkflowState,
  action: AppointmentWorkflowAction,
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
    case "TOGGLE_PATIENT":
      return {
        ...state,
        selectedPatientIds: state.selectedPatientIds.includes(action.patientId)
          ? state.selectedPatientIds.filter((id) => id !== action.patientId)
          : [...state.selectedPatientIds, action.patientId],
      };
    case "SET_SELECTED_PATIENTS":
      return { ...state, selectedPatientIds: action.patientIds };
    case "NEXT_STEP":
      return { ...state, step: state.step === 1 ? 2 : state.step === 2 ? 3 : 3 };
    case "PREVIOUS_STEP":
      return { ...state, step: state.step === 3 ? 2 : state.step === 2 ? 1 : 1 };
    case "RESET":
      return {
        ...initialAppointmentWorkflowState,
        selectedPatientIds: [],
      };
  }
}
