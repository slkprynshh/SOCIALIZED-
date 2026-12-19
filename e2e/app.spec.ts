import { expect, test } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const axePath = require.resolve('axe-core');

test.describe('Project X Full-Stack E2E (React + Express API)', () => {
  test('connects to live Express API (no mock banner), loads Home feed, and meets timing & WCAG contrast budgets', async ({
    page,
  }) => {
    const startMs = Date.now();
    await page.goto('/');
    await expect(page.getByText('Malleswaram, Bengaluru')).toBeVisible();
    const coldLoadMs = Date.now() - startMs;

    // Live Express API mode must NOT display the Development Mock Backend banner
    await expect(page.getByText(/Development Mock Backend/i)).toHaveCount(0);

    // Verify cold start in local Chromium is well below 2000ms
    expect(coldLoadMs).toBeLessThan(2000);

    // Real-browser WCAG 2.2 AA audit including computed CSS color-contrast in Light mode
    await page.addScriptTag({ path: axePath });
    const lightAxe = await page.evaluate(async () => {
      const win = window as unknown as {
        axe: { run: (ctx: Document, opts?: object) => Promise<{ violations: Array<{ id: string; impact?: string; nodes: unknown[] }> }> };
      };
      return win.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
    });
    expect(lightAxe.violations).toEqual([]);

    // Measure interactive Like feedback latency against live Express API
    const likeBtn = page.getByRole('button', { name: /like post/i }).first();
    const clickStart = performance.now();
    await likeBtn.click();
    await expect(page.getByRole('button', { name: /unlike post/i }).first()).toBeVisible();
    const interactionMs = performance.now() - clickStart;
    expect(interactionMs).toBeLessThan(300);

    // Navigate across all 5 primary routes + Settings and verify Dark mode contrast
    await page.goto('/explore');
    await expect(page.getByRole('searchbox', { name: /search project x/i })).toBeVisible();

    await page.goto('/create');
    await expect(page.getByRole('heading', { name: /create/i })).toBeVisible();

    await page.goto('/motion');
    await expect(page.getByRole('heading', { name: /motion/i })).toBeVisible();

    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /aarav mehta/i })).toBeVisible();

    await page.goto('/settings');
    const themeSelect = page.getByLabel(/appearance/i);
    await themeSelect.selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.addScriptTag({ path: axePath });
    const darkAxe = await page.evaluate(async () => {
      const win = window as unknown as {
        axe: { run: (ctx: Document, opts?: object) => Promise<{ violations: Array<{ id: string; impact?: string; nodes: unknown[] }> }> };
      };
      return win.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
    });
    expect(darkAxe.violations).toEqual([]);
  });

  test('publishes a post in Create through the live Express API and displays it on Home', async ({
    page,
  }) => {
    await page.goto('/create');
    await page.getByRole('button', { name: /load sample frame/i }).click();
    await page.getByLabel(/caption/i).fill('Live Express API test post from Pune #pune');
    await page.getByRole('button', { name: /publish post/i }).click();

    await expect(page.getByText(/Published after server scan and verification!/i)).toBeVisible({
      timeout: 5000,
    });

    await page.getByRole('button', { name: /view on home feed/i }).click();
    await expect(page.getByText(/Live Express API test post from Pune/i)).toBeVisible();
  });
});
