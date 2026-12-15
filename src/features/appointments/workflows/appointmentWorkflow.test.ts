import { describe, expect, it } from 'vitest';
import {
  appointmentWorkflowReducer,
  initialAppointmentWorkflowState,
} from './appointmentWorkflow';

describe('appointmentWorkflowReducer', () => {
  it('preserves the draft while moving backward and forward', () => {
    const stepTwo = appointmentWorkflowReducer(
      initialAppointmentWorkflowState,
      { type: 'SET_DATE', value: '2027-01-10' },
    );
    const withNotes = appointmentWorkflowReducer(stepTwo, {
      type: 'SET_NOTES',
      value: 'Bring records',
    });

    const next = appointmentWorkflowReducer(withNotes, { type: 'NEXT_STEP' });
    const previous = appointmentWorkflowReducer(next, { type: 'PREVIOUS_STEP' });

    expect(previous.step).toBe(1);
    expect(previous.notes).toBe('Bring records');
  });

  it('does not mix reset with the previous selected patients', () => {
    const selected = appointmentWorkflowReducer(initialAppointmentWorkflowState, {
      type: 'SET_SELECTED_PATIENTS',
      patientIds: ['123'],
    });

    expect(appointmentWorkflowReducer(selected, { type: 'RESET' }).selectedPatientIds).toEqual([]);
  });
});
