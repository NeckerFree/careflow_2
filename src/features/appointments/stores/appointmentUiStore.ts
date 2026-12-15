// features/appointments/stores/appointmentUiStore.ts
import { create } from "zustand";

type AppointmentUiState = {
  isAppointmentModalOpen: boolean;
  openAppointmentModal: () => void;
  closeAppointmentModal: () => void;
};

export const useAppointmentUiStore = create<AppointmentUiState>((set) => ({
  isAppointmentModalOpen: false,
  openAppointmentModal: () => set({ isAppointmentModalOpen: true }),
  closeAppointmentModal: () => set({ isAppointmentModalOpen: false }),
}));
