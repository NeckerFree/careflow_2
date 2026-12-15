import type { Appointment, CreateAppointment } from "../types/appointment";
import { apiUrl } from "../../shared/api/apiConfig";

export type AppointmentApiFieldErrors = Record<string, string[]>;

export class AppointmentApiError extends Error {
  readonly fieldErrors: AppointmentApiFieldErrors;

  constructor(message: string, fieldErrors: AppointmentApiFieldErrors = {}) {
    super(message);
    this.name = "AppointmentApiError";
    this.fieldErrors = fieldErrors;
  }
}

export async function createAppointment(
  appointment: CreateAppointment,
  { signal }: { signal?: AbortSignal } = {},
): Promise<Appointment> {
  const response = await fetch(apiUrl("/appointments"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": appointment.idempotencyKey ?? crypto.randomUUID(),
    },
    body: JSON.stringify(appointment),
    signal,
  });

  if (!response.ok) {
    let fieldErrors: AppointmentApiFieldErrors = {};
    let message = `Failed to create appointment: ${response.statusText}`;

    try {
      const body = await response.json() as {
        message?: string;
        errors?: AppointmentApiFieldErrors | Record<string, string>;
      };
      if (body.message) message = body.message;
      if (body.errors) {
        fieldErrors = Object.fromEntries(
          Object.entries(body.errors).map(([field, error]) => [
            field,
            Array.isArray(error) ? error : [error],
          ]),
        );
      }
    } catch {
      // Keep the HTTP status fallback when the response is not JSON.
    }

    throw new AppointmentApiError(message, fieldErrors);
  }

  return response.json();
}
