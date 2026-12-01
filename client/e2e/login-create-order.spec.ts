import { test, expect } from '@playwright/test';

test('customer can log in and create an order', async ({ page }) => {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Customer' }).click();
  await page.getByRole('button', { name: /sign in/i }).click();

  await expect(page).toHaveURL(/\/customer/);
  await page.getByPlaceholder('Indiranagar 100ft Rd, Bengaluru').fill('MG Road, Bengaluru');
  await page.getByPlaceholder('Koramangala 4th Block, Bengaluru').fill('HSR Layout, Bengaluru');
  await page.getByPlaceholder('Documents / Electronics').fill('E2E Test Package');
  await page.getByRole('button', { name: /create order/i }).click();

  await expect(page.getByText('E2E Test Package').first()).toBeVisible();
});
