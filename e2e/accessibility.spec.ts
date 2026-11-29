import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('AirWise Commons Real-Browser WCAG 2.2 AA Audit', () => {
  test('Landing page has zero WCAG 2.2 AA violations', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();

    expect(results.violations).toEqual([]);
  });

  test('Workspace tabs conform to WCAG 2.2 AA standards', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Open Action Workspace/i }).click();
    await expect(page.getByRole('tablist')).toBeVisible();

    const tabs = [
      /Live Air & Forecast/i,
      /Daily Plan/i,
      /Indoor Hacks/i,
      /Commute/i,
      /Community Hub/i,
      /Impact Log/i,
      /AI Assistant/i,
      /Family Profile/i,
    ];

    for (const tabName of tabs) {
      await page.getByRole('tab', { name: tabName }).click();
      await page.waitForTimeout(200);
      const scan = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(scan.violations, `Violations on tab ${tabName}`).toEqual([]);
    }
  });
});
