// features/appointments/types/appointmentFilters.ts
import type { AppointmentStatus } from "./appointment";

export type AppointmentFilters = {
  status?: AppointmentStatus;
  patientId?: number;
  date?: string;
};
