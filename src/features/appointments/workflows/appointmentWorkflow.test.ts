// features/appointments/workflows/appointmentWorkflow.test.ts
import { describe, expect, it } from 'vitest';
import {
  appointmentWorkflowReducer,
  initialAppointmentWorkflowState,
  canTransitionWorkflowStep,
} from './appointmentWorkflow';

describe('appointmentWorkflowReducer', () => {
  it('preserves the draft while moving backward and forward', () => {
    let stepTwo = appointmentWorkflowReducer(initialAppointmentWorkflowState, {
      type: 'SET_SELECTED_PATIENT',
      patientId: '123',
    });
    stepTwo = appointmentWorkflowReducer(stepTwo, { type: 'SET_DATE', value: '2027-01-10' });
    stepTwo = appointmentWorkflowReducer(stepTwo, { type: 'SET_TIME', value: '10:30' });
    stepTwo = appointmentWorkflowReducer(stepTwo, {
      type: 'SET_APPOINTMENT_TYPE',
      value: 'Consultation',
    });
    const withNotes = appointmentWorkflowReducer(stepTwo, {
      type: 'SET_NOTES',
      value: 'Bring records',
    });

    const next = appointmentWorkflowReducer(withNotes, { type: 'NEXT_STEP' });
    const previous = appointmentWorkflowReducer(next, { type: 'PREVIOUS_STEP' });

    expect(previous.step).toBe(1);
    expect(previous.notes).toBe('Bring records');
  });

  it('does not advance when step 1 is invalid', () => {
    expect(
      appointmentWorkflowReducer(initialAppointmentWorkflowState, { type: 'NEXT_STEP' }).step,
    ).toBe(1);
  });

  it('validates step 1 transition eligibility', () => {
    expect(
      canTransitionWorkflowStep(initialAppointmentWorkflowState, 2, new Date('2027-01-10T16:00:00')),
    ).toBe(false);
  });

  it('rejects a time that already passed today', () => {
    const state = {
      ...initialAppointmentWorkflowState,
      selectedPatientId: '123',
      date: '2027-01-10',
      time: '10:00',
      appointmentType: 'Consultation',
    };
    const now = new Date('2027-01-10T16:00:00');

    expect(canTransitionWorkflowStep(state, 2, now)).toBe(false);
  });

  it('accepts a future time today', () => {
    const state = {
      ...initialAppointmentWorkflowState,
      selectedPatientId: '123',
      date: '2027-01-10',
      time: '17:30',
      appointmentType: 'Consultation',
    };
    const now = new Date('2027-01-10T16:00:00');

    expect(canTransitionWorkflowStep(state, 2, now)).toBe(true);
  });

  it('does not mix reset with the previous selected patients', () => {
    const selected = appointmentWorkflowReducer(initialAppointmentWorkflowState, {
      type: 'SET_SELECTED_PATIENT',
      patientId: '123',
    });

    expect(appointmentWorkflowReducer(selected, { type: 'RESET' }).selectedPatientId).toBeNull();
  });
});
