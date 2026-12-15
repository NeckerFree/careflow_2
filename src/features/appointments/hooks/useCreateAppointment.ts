// features/appointments/hooks/useCreateAppointment.ts
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createAppointment } from "../api/appointmentApi";
import type { CreateAppointment } from "../types/appointment";
import { queryKeys as appointmentKeys } from "../queries/queryKeys";

export function useCreateAppointment() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (appointment: CreateAppointment) => createAppointment(appointment),
    retry: (failureCount, error) =>
      failureCount < 1 && !(error instanceof Error && error.name === "AppointmentApiError"),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: appointmentKeys.lists() });
    },
  });
}
