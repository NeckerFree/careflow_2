import { afterEach, describe, expect, it, vi } from 'vitest';
import { PatientVersionConflictError, updatePatientStatus } from './patientsApi';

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
