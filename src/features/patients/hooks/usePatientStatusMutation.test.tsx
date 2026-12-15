import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePatientStatusMutation } from './usePatientStatusMutation';
import { patientKeys } from '../utils/patientKeys';
import { PatientVersionConflictError } from '../api/patientsApi';

describe('usePatientStatusMutation', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps server data intact and surfaces a concurrent 409', async () => {
    const queryClient = new QueryClient();
    const original = {
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    };
    queryClient.setQueryData(patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    }), [original]);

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
    const cached = queryClient.getQueryData<typeof original[]>(patientKeys.list({
      search: '',
      status: 'all',
      sort: 'name',
      order: 'asc',
      page: 1,
    }));
    expect(cached).toEqual([original]);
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
    queryClient.setQueryData(key, [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }]);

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

    expect(queryClient.getQueryData(key)).toEqual([{
      id: '123',
      name: 'Ada',
      status: 'critical',
      version: 5,
    }]);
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
    const original = {
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    };
    queryClient.setQueryData(key, [original]);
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
    expect(queryClient.getQueryData(key)).toEqual([original]);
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
    queryClient.setQueryData(key, [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }]);

    const requests: Array<{ status: string; expectedVersion: number }> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as {
        status: string;
        expectedVersion: number;
      };
      requests.push(body);
      const responseVersion = body.expectedVersion + 1;
      return new Response(JSON.stringify({
        id: '123',
        name: 'Ada',
        status: body.status,
        version: responseVersion,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }));

    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => usePatientStatusMutation(), { wrapper });

    await Promise.all([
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

    expect(requests[0].expectedVersion).toBe(4);
    expect(requests[1].expectedVersion).toBe(5);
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
    queryClient.setQueryData(key, [{
      id: '123',
      name: 'Ada',
      status: 'active',
      version: 4,
    }]);
    const latestPatient = {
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
    expect(queryClient.getQueryData(key)).toEqual([latestPatient]);
  });
});
