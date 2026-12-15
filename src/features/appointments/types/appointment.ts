export type AppointmentStatus = "scheduled" | "confirmed" | "completed" | "canceled";
export type Appointment = {
    id: number;
    patientId: number;
    patientName?: string;
    date: string;
    time: string;
    status: AppointmentStatus;
    reason: string;
    appointmentType?: string;
    notes?: string;
    optionalInformation?: string;
}
export type CreateAppointment = {
    patientId: number;
    date: string;
    time: string;
    reason: string;
    appointmentType?: string;
    notes?: string;
    optionalInformation?: string;
    idempotencyKey?: string;
};

// export interface Appointment {
//   id: string;
//   patientId: string;
//   patientName: string;
//   date: string;
//   time: string;
//   reason: string;
//   appointmentType?: string;
//   notes?: string;
//   optionalInformation?: string;
// }