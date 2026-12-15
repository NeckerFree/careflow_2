// features/appointments/hooks/useAppointments.ts
import { useQuery } from "@tanstack/react-query";
import { getAppointments } from "../api/appointmentApi";
import type { AppointmentFilters } from "../types/appointmentFilters";
import { queryKeys as appointmentKeys } from "../queries/queryKeys";

export function useAppointments(filters: AppointmentFilters = {}) {
  return useQuery({
    queryKey: appointmentKeys.list(filters),
    queryFn: ({ signal }) => getAppointments(filters, { signal }),
  });
}
