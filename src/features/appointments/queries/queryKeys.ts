// features/appointments/queries/queryKeys.ts
import type { AppointmentFilters } from "../types/appointmentFilters";

export const queryKeys = {
  all: ["appointments"] as const,
  lists: () => [...queryKeys.all, "list"] as const,
  list: (filters?: AppointmentFilters) =>
    [...queryKeys.lists(), filters] as const,
  details: () => [...queryKeys.all, "detail"] as const,
  detail: (id: string | number) => [...queryKeys.details(), id] as const,
};
