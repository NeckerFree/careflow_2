// features/appointments/components/AppointmentManagement.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppointmentManagement from './AppointmentManagement';
import { usePatientUiStore } from '../../patients/stores/patientUiStore';

describe('AppointmentManagement', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    usePatientUiStore.setState({ selectedPatientId: null });
  });

  function renderAppointmentManagement() {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));

    return render(
      <AppointmentManagement
        patients={[
          { id: '123', name: 'Ada Lovelace', status: 'active', version: 1 },
          { id: '456', name: 'Grace Hopper', status: 'critical', version: 1 },
        ]}
      />,
      { wrapper },
    );
  }

  it('validates step one and preserves draft values after backward navigation', async () => {
    const user = userEvent.setup();
    renderAppointmentManagement();

    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: 'Ada Lovelace' }));
    await user.type(screen.getByLabelText('Date'), '2030-01-10');
    await user.type(screen.getByLabelText('Time'), '10:30');
    await user.selectOptions(screen.getByLabelText('Appointment type'), 'Consultation');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    await user.type(screen.getByLabelText('Notes'), 'Bring records');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-10');
  });

  it('keeps the dirty draft when the shared patient changes and Keep draft is chosen', async () => {
    const user = userEvent.setup();
    renderAppointmentManagement();

    await user.click(screen.getByRole('radio', { name: 'Ada Lovelace' }));
    await user.type(screen.getByLabelText('Date'), '2030-01-10');

    act(() => usePatientUiStore.getState().selectPatient('456'));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The shared patient selection changed',
    );
    await user.click(screen.getByRole('button', { name: 'Keep draft' }));

    expect(screen.getByRole('radio', { name: 'Ada Lovelace' })).toBeChecked();
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-10');
  });

  it('replaces the draft patient when Use selected patient is chosen', async () => {
    const user = userEvent.setup();
    renderAppointmentManagement();

    await user.click(screen.getByRole('radio', { name: 'Ada Lovelace' }));
    act(() => usePatientUiStore.getState().selectPatient('456'));
    await user.click(screen.getByRole('button', { name: 'Use selected patient' }));

    expect(screen.getByRole('radio', { name: 'Grace Hopper' })).toBeChecked();
  });

  it('preserves the draft and can retry after a server validation error', async () => {
    const user = userEvent.setup();
    let postCount = 0;
    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST') {
        postCount += 1;
        if (postCount === 1) {
          return new Response(JSON.stringify({
            message: 'Validation failed',
            errors: { date: ['Must be in the future'] },
          }), {
            status: 422,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify({
          id: 1,
          patientId: 123,
          date: '2030-01-10',
          time: '10:30',
          status: 'scheduled',
          reason: '',
        }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }));

    const queryClient = new QueryClient();
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    render(
      <AppointmentManagement
        patients={[{ id: '123', name: 'Ada Lovelace', status: 'active', version: 1 }]}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('radio', { name: 'Ada Lovelace' }));
    await user.type(screen.getByLabelText('Date'), '2030-01-10');
    await user.type(screen.getByLabelText('Time'), '10:30');
    await user.selectOptions(screen.getByLabelText('Appointment type'), 'Consultation');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create appointment' }));

    expect(await screen.findByText('Must be in the future')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Fix appointment fields' }));
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-10');

    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create appointment' }));

    await waitFor(() => expect(postCount).toBe(2));
  });

  it('locks navigation and editing while submission is pending', async () => {
    const user = userEvent.setup();
    let resolvePost!: (response: Response) => void;

    vi.stubGlobal('fetch', vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return new Promise<Response>((resolve) => {
          resolvePost = resolve;
        });
      }
      return Promise.resolve(new Response(JSON.stringify([]), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    }));

    const queryClient = new QueryClient();
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    render(
      <AppointmentManagement
        patients={[{ id: '123', name: 'Ada Lovelace', status: 'active', version: 1 }]}
      />,
      { wrapper },
    );

    await user.click(screen.getByRole('radio', { name: 'Ada Lovelace' }));
    await user.type(screen.getByLabelText('Date'), '2030-01-10');
    await user.type(screen.getByLabelText('Time'), '10:30');
    await user.selectOptions(screen.getByLabelText('Appointment type'), 'Consultation');
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.click(screen.getByRole('button', { name: 'Create appointment' }));

    expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Creating...' })).toBeDisabled();

    resolvePost(new Response(JSON.stringify({
      id: 1,
      patientId: 123,
      date: '2030-01-10',
      time: '10:30',
      status: 'scheduled',
      reason: '',
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
  });
});
