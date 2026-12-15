// features/patients/api/patientsApi.test.ts
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getPatients,
  PatientVersionConflictError,
  updatePatientStatus,
} from './patientsApi';

describe('getPatients', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends filters as query parameters', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ items: [], totalPages: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));

    await getPatients({
      search: 'Ada',
      status: 'active',
      sort: 'name',
      order: 'asc',
      page: 2,
    });

    const [url] = vi.mocked(fetch).mock.calls[0];
    expect(String(url)).toContain('search=Ada');
    expect(String(url)).toContain('status=active');
    expect(String(url)).toContain('page=2');
  });
});

describe('updatePatientStatus', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the expected version and parses successful responses', async () => {
    const patient = { id: '123', name: 'Ada', status: 'inactive', version: 2 };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(
      new Response(JSON.stringify(patient), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ));

    await expect(updatePatientStatus(123, 'inactive', 1)).resolves.toEqual(patient);

    const [, init] = vi.mocked(fetch).mock.calls[0];
    expect(JSON.parse(String(init?.body))).toEqual({
      status: 'inactive',
      expectedVersion: 1,
    });
  });

  it('raises a typed conflict when another user changes the version', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 409 })));

    await expect(updatePatientStatus(123, 'critical', 1)).rejects.toBeInstanceOf(
      PatientVersionConflictError,
    );
  });
});
