// features/patients/hooks/usePatientStatusMutation.test.tsx
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePatientStatusMutation } from './usePatientStatusMutation';
import { queryKeys as patientKeys } from '../queries/queryKeys';
import { PatientVersionConflictError } from '../api/patientsApi';
import type { PatientPage } from '../api/patientsApi';
import type { Patient } from '../types/patient';

describe('usePatientStatusMutation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps server data intact and surfaces a concurrent 409', async () => {
    const queryClient = new QueryClient();
    const original: Patient = {
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    };
    queryClient.setQueryData<PatientPage>(patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    }), { items: [original], totalPages: 1 });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 409 })));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await expect(result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 3,
    })).rejects.toThrow();

    await waitFor(() => expect(result.current.isError).toBe(true));
    const cached = queryClient.getQueryData<PatientPage>(patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    }));
    expect(cached).toEqual({ items: [original], totalPages: 1 });
  });

  it('removes a patient from an incompatible status-filtered cache after success', async () => {
    const queryClient = new QueryClient();
    const activeKey = patientKeys.list({
      search: '',
      status: 'active',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(activeKey, {
      items: [{
        id: '123',
        name: 'Ada',
        status: 'active',
        version: 4,
      }],
      totalPages: 1,
    });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 5,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 4,
    });

    expect(queryClient.getQueryData<PatientPage>(activeKey)).toEqual({
      items: [],
      totalPages: 1,
    });
  });

  it('reconciles the returned patient and new version after success', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(key, { items: [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }], totalPages: 1 });

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 5,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } })));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 4,
    });

    expect(queryClient.getQueryData<PatientPage>(key)).toEqual({ items: [{
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 5,
    }], totalPages: 1 });
  });

  it('keeps the cached status unchanged while the server mutation is pending', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(key, { items: [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }], totalPages: 1 });

    let resolveFetch!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    })));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    const mutation = result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 4,
    });

    await waitFor(() => {
      expect(queryClient.getQueryData<PatientPage>(key)?.items[0].status).toBe('active');
    });

    resolveFetch(new Response(JSON.stringify({
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 5,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await mutation;
  });

  it('keeps cache unchanged after HTTP 500 and invalidates for refresh', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    const original: Patient = {
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    };
    queryClient.setQueryData<PatientPage>(key, { items: [original], totalPages: 1 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response('', { status: 500, statusText: 'Server Error' }),
    ));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await expect(result.current.mutateAsync({
      patientId: 123,
      status: 'inactive',
      expectedVersion: 4,
    })).rejects.toThrow('Failed to update patient status');
    expect(queryClient.getQueryData<PatientPage>(key)).toEqual({ items: [original], totalPages: 1 });
  });

  it('serializes rapid mutations and uses the latest cached version', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(key, { items: [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }], totalPages: 1 });

    const requests: Array<{ status: string; expectedVersion: number }> = [];
    let resolveFirst!: (response: Response) => void;
    let resolveSecond!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn((_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        status: string;
        expectedVersion: number;
      };
      requests.push(body);
      if (requests.length === 1) {
        return new Promise<Response>((resolve) => {
          resolveFirst = resolve;
        });
      }
      return new Promise<Response>((resolve) => {
        resolveSecond = resolve;
      });
    }));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    const firstMutation = result.current.mutateAsync({
      patientId: 123,
      status: 'inactive',
      expectedVersion: 4,
    });
    const secondMutation = result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 4,
    });

    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      status: 'inactive',
      expectedVersion: 4,
    });
    expect(requests).toHaveLength(1);

    resolveFirst(new Response(JSON.stringify({
      id: '123',
      name: 'Ada',
      status: 'inactive',
      version: 5,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]).toEqual({
      status: 'critical',
      expectedVersion: 5,
    });

    resolveSecond(new Response(JSON.stringify({
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 6,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));

    await Promise.all([firstMutation, secondMutation]);
    expect(queryClient.getQueryData<PatientPage>(key)).toEqual({
      items: [{
        id: '123',
        name: 'Ada',
        status: 'critical',
        version: 6,
      }],
      totalPages: 1,
    });
  });

  it('uses the unchanged cached version when the first rapid mutation fails', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(key, {
      items: [{
        id: '123',
        name: 'Ada',
        status: 'active',
        version: 4,
      }],
      totalPages: 1,
    });

    const requests: Array<{ status: string; expectedVersion: number }> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        status: string;
        expectedVersion: number;
      };
      requests.push(body);
      if (requests.length === 1) {
        return new Response('', { status: 500, statusText: 'Server Error' });
      }
      return new Response(JSON.stringify({
        id: '123',
        name: 'Ada',
        status: body.status,
        version: 5,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    const outcomes = await Promise.allSettled([
      result.current.mutateAsync({
        patientId: 123,
        status: 'inactive',
        expectedVersion: 4,
      }),
      result.current.mutateAsync({
        patientId: 123,
        status: 'critical',
        expectedVersion: 4,
      }),
    ]);

    expect(outcomes[0].status).toBe('rejected');
    expect(outcomes[1].status).toBe('fulfilled');
    expect(requests).toEqual([
      { status: 'inactive', expectedVersion: 4 },
      { status: 'critical', expectedVersion: 4 },
    ]);
  });

  it('reconciles an explicit latest patient returned with HTTP 409', async () => {
    const queryClient = new QueryClient();
    const key = patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    });
    queryClient.setQueryData<PatientPage>(key, { items: [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }], totalPages: 1 });
    const latestPatient: Patient = {
      id: '123',
      name: 'Ada',
      status: 'inactive',
      version: 5,
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({ message: 'Conflict', latestPatient }),
      { status: 409, headers: { 'Content-Type': 'application/json' } },
    )));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await expect(result.current.mutateAsync({
      patientId: 123,
      status: 'critical',
      expectedVersion: 4,
    })).rejects.toBeInstanceOf(PatientVersionConflictError);
    expect(queryClient.getQueryData<PatientPage>(key)).toEqual({
      items: [latestPatient],
      totalPages: 1,
    });
  });
});
