import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PropsWithChildren } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import AppointmentManagement from './AppointmentManagement';

describe('AppointmentManagement', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('validates step one and preserves draft values after backward navigation', async () => {
    const queryClient = new QueryClient();
    const wrapper = ({ children }: PropsWithChildren) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const user = userEvent.setup();

    render(
      <AppointmentManagement
        patients={[{ id: '123', name: 'Ada Lovelace', status: 'active', version: 1 }]}
      />,
      { wrapper },
    );

    expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: 'Ada Lovelace' }));
    await user.type(screen.getByLabelText('Date'), '2030-01-10');
    await user.type(screen.getByLabelText('Time'), '10:30');
    await user.selectOptions(screen.getByLabelText('Appointment type'), 'Consultation');
    await user.click(screen.getByRole('button', { name: 'Next' }));

    await user.type(screen.getByLabelText('Notes'), 'Bring records');
    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.getByLabelText('Date')).toHaveValue('2030-01-10');
  });
});
