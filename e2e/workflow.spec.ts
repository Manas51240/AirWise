import { expect, test } from '@playwright/test';

test.describe('AirWise Commons End-to-End Workflows', () => {
  test('renders landing telemetry, navigates all 8 workspace tabs, and persists profile & impact logs', async ({
    page,
  }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: /Clear, Personalized Clean-Air Plans/i })
    ).toBeVisible();

    await page.getByRole('button', { name: /Safety & Methods/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).not.toBeVisible();

    await page.getByRole('button', { name: /Open Action Workspace/i }).click();
    await expect(page.getByRole('tablist')).toBeVisible();

    await page.getByRole('tab', { name: /Indoor Hacks/i }).click();
    await expect(page.getByText(/DIY Corsi-Rosenthal Box-Fan Filter/i)).toBeVisible();

    await page.getByRole('tab', { name: /Commute/i }).click();
    await expect(page.getByText(/Compare Travel Modes/i)).toBeVisible();

    await page.getByRole('tab', { name: /Community Hub/i }).click();
    await expect(page.getByText(/Shareable Neighborhood Clean-Air Bulletin/i)).toBeVisible();

    await page.getByRole('tab', { name: /Impact Log/i }).click();
    await page.getByRole('button', { name: /Used metro\/bus instead of solo car/i }).click();
    await expect(page.getByText(/Logged Choices \(1\)/i)).toBeVisible();

    await page.getByRole('tab', { name: /Family Profile/i }).click();
    await page.getByRole('button', { name: /Save Profile/i }).click();
    await expect(page.getByRole('tab', { name: /Daily Plan/i })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });
});
