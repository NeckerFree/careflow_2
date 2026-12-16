// features/patients/components/PatientList.test.tsx
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import PatientList from './PatientList';
import { usePatientUiStore } from '../stores/patientUiStore';
import { usePatients } from '../hooks/usePatients';
import { queryKeys as patientKeys } from '../queries/queryKeys';
import type { PatientPage } from '../api/patientsApi';
import type { Patient } from '../types/patient';

describe('PatientList status conflict', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    usePatientUiStore.setState({ selectedPatientId: null });
  });

  it('shows the latest patient and requires an explicit review retry', async () => {
    const user = userEvent.setup();
    const queryClient = new QueryClient();
    const filters = {
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc' as const,
      page: 1,
    };
    const original = {
      id: '123',
      name: 'Ada',
      status: 'active' as const,
      version: 4,
    };
    let serverPatient: Patient = original;
    queryClient.setQueryData<PatientPage>(
      patientKeys.list(filters),
      { items: [original], totalPages: 1 },
    );
    const requests: Array<{ status: string; expectedVersion: number }> = [];

    vi.stubGlobal('fetch', vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      if (init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as {
          status: string;
          expectedVersion: number;
        };
        requests.push(body);
        if (body.expectedVersion === 4) {
          serverPatient = {
            id: '123',
            name: 'Ada',
            status: 'inactive',
            version: 5,
          };
          return new Response(JSON.stringify({
            message: 'Conflict',
            latestPatient: serverPatient,
          }), {
            status: 409,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        serverPatient = {
          id: '123',
          name: 'Ada',
          status: body.status as Patient['status'],
          version: 6,
        };
        return new Response(JSON.stringify({
          ...serverPatient,
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({
        items: [serverPatient],
        totalPages: 1,
      }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    }));

    function Harness() {
      const patientsQuery = usePatients(filters);
      if (!patientsQuery.data) return <p>Loading patients...</p>;

      return (
        <PatientList
          patients={patientsQuery.data.items}
          selectedPatientId={null}
          onSelectPatient={() => undefined}
        />
      );
    }

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    render(<Harness />, { wrapper });

    await user.selectOptions(screen.getByLabelText('Status for Ada'), 'critical');

    expect(await screen.findByRole('alert')).toHaveTextContent('Conflict');
    await waitFor(() => {
      expect(screen.getByLabelText('Status for Ada')).toHaveValue('inactive');
    });
    expect(screen.getByRole('button', {
      name: 'Review and retry with latest version',
    })).toBeVisible();

    await user.click(screen.getByRole('button', {
      name: 'Review and retry with latest version',
    }));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toEqual({
      status: 'critical',
      expectedVersion: 5,
    });
  });
});
