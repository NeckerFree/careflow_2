// features/appointments/index.ts
export { default as AppointmentManagement } from "./components/AppointmentManagement";
export { useAppointmentModal } from "./hooks/useAppointmentModal";
export { useAppointments } from "./hooks/useAppointments";

export type {
  Appointment,
  AppointmentStatus,
  CreateAppointment,
} from "./types/appointment";
export type { AppointmentFilters } from "./types/appointmentFilters";

export {
  appointmentWorkflowReducer,
  initialAppointmentWorkflowState,
  canTransitionWorkflowStep,
} from "./workflows/appointmentWorkflow";
export type {
  AppointmentWorkflowAction,
  AppointmentWorkflowState,
} from "./workflows/appointmentWorkflow";
