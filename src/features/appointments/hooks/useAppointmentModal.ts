// features/appointments/hooks/useAppointmentModal.ts
import { useAppointmentUiStore } from "../stores/appointmentUiStore";

export function useAppointmentModal() {
  const isOpen = useAppointmentUiStore(
    (state) => state.isAppointmentModalOpen,
  );
  const open = useAppointmentUiStore(
    (state) => state.openAppointmentModal,
  );
  const close = useAppointmentUiStore(
    (state) => state.closeAppointmentModal,
  );

  return { isOpen, open, close };
}
