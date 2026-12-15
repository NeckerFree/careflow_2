import { describe, expect, it } from 'vitest';
import type { Patient } from '../types/patient';
import { filterPatientPage } from './filterPatientPage';

const patient = (overrides: Partial<Patient>): Patient => ({
  id: '123',
  name: 'Ada Lovelace',
  status: 'active',
  version: 1,
  identification: 'P-123',
  ...overrides,
});

describe('filterPatientPage', () => {
  it('searches names and identification without matching unrelated text', () => {
    const result = filterPatientPage(
      [patient({}), patient({ id: '456', name: 'Grace Hopper', identification: 'P-456' })],
      { search: 'p-123', status: 'all', sort: 'name', order: 'asc', page: 1 },
    );

    expect(result.items.map((item) => item.id)).toEqual(['123']);
  });

  it('combines status filtering and pagination', () => {
    const patients = Array.from({ length: 12 }, (_, index) =>
      patient({ id: String(index), status: index < 11 ? 'critical' : 'active' }),
    );
    const result = filterPatientPage(patients, {
      search: '',
      status: 'critical',
      sort: 'name',
      order: 'asc',
      page: 1,
    });

    expect(result.totalPages).toBe(2);
    expect(result.items).toHaveLength(10);
  });
});
