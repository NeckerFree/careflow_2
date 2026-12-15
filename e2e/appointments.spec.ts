// e2e/appointments.spec.ts
import { expect, test } from '@playwright/test';

test('completes an appointment workflow', async ({ page }) => {
  await page.route('**/api/patients', async (route) => {
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify([
        { id: '123', name: 'Ada Lovelace', status: 'active', version: 1 },
      ]),
    });
  });
  await page.route('**/api/appointments', async (route) => {
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 1,
        patientId: 123,
        date: '2027-01-10',
        time: '10:30',
        status: 'scheduled',
        reason: '',
      }),
    });
  });

  await page.goto('/app/appointments');
  await page.getByRole('checkbox', { name: 'Ada Lovelace' }).check();
  await page.getByLabel('Date').fill('2027-01-10');
  await page.getByLabel('Time').fill('10:30');
  await page.getByLabel('Appointment type').selectOption('Consultation');
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: 'Create appointment' }).click();

  await expect(page.getByText('Appointment Management')).toBeVisible();
  await expect(page.getByText('Ada Lovelace', { exact: true }).last()).toBeVisible();
});
