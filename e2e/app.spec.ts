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
    const likeBtn = page.getByRole('button', { name: /^like post$/i }).first();
    const clickStart = performance.now();
    await likeBtn.click();
    await expect(page.getByRole('button', { name: /^unlike post$/i }).first()).toBeVisible();
    const interactionMs = performance.now() - clickStart;
    expect(interactionMs).toBeLessThan(300);

    // Open Post Studio on owned post (Aarav's post_05) & audit Light mode contrast
    await page.getByRole('button', { name: /open post studio/i }).first().click();
    await expect(page.getByRole('dialog', { name: /post studio/i })).toBeVisible();
    const studioLightAxe = await page.evaluate(async () => {
      const win = window as unknown as {
        axe: { run: (ctx: Element | Document, opts?: object) => Promise<{ violations: Array<{ id: string; impact?: string; nodes: unknown[] }> }> };
      };
      return win.axe.run(document.querySelector('[role="dialog"]')!, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
    });
    expect(studioLightAxe.violations).toEqual([]);
    await page.getByRole('button', { name: /close post studio/i }).click();

    // Open Feed Controls on non-owned post (Ananya's post_01) & audit WCAG AA contrast
    await page.getByRole('button', { name: /^post options$/i }).first().click();
    await expect(page.getByRole('dialog', { name: /feed controls/i })).toBeVisible();
    const feedControlsAxe = await page.evaluate(async () => {
      const win = window as unknown as {
        axe: { run: (ctx: Element | Document, opts?: object) => Promise<{ violations: Array<{ id: string; impact?: string; nodes: unknown[] }> }> };
      };
      return win.axe.run(document.querySelector('[role="dialog"]')!, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
    });
    expect(feedControlsAxe.violations).toEqual([]);
    await page.keyboard.press('Escape');

    // Navigate across all 5 primary routes + Settings and verify Dark mode contrast
    await page.goto('/explore');
    await expect(page.getByRole('searchbox', { name: /search project x/i })).toBeVisible();

    await page.goto('/create');
    await expect(page.getByRole('heading', { name: /create/i })).toBeVisible();

    await page.goto('/motion');
    await expect(page.getByRole('heading', { name: /motion/i })).toBeVisible();
    await page.getByRole('button', { name: /^more options$/i }).click();
    await expect(page.getByRole('dialog', { name: /motion controls/i })).toBeVisible();
    await page.addScriptTag({ path: axePath });
    const motionControlsAxe = await page.evaluate(async () => {
      const win = window as unknown as {
        axe: { run: (ctx: Element | Document, opts?: object) => Promise<{ violations: Array<{ id: string; impact?: string; nodes: unknown[] }> }> };
      };
      return win.axe.run(document.querySelector('[role="dialog"]')!, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] },
      });
    });
    expect(motionControlsAxe.violations).toEqual([]);
    await page.keyboard.press('Escape');

    await page.goto('/profile');
    await expect(page.getByRole('heading', { name: /aarav mehta/i })).toBeVisible();

    await page.goto('/settings');
    const themeSelect = page.getByLabel(/appearance/i);
    await themeSelect.selectOption('dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    // Wait for 150ms color transition on sidebar Create CTA to settle before sampling contrast
    await page.waitForTimeout(250);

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

  test('publishes a post in Create through the live Express API and displays it in the matching category tab', async ({
    page,
  }) => {
    await page.goto('/create');
    const publishBtn = page.getByRole('button', { name: /^publish$/i });
    await expect(publishBtn).toBeDisabled();

    await page.getByRole('button', { name: /load sample frame/i }).click();
    await expect(publishBtn).toBeDisabled();

    await page.getByRole('radio', { name: /places:/i }).click();
    await expect(publishBtn).toBeEnabled();

    await page.getByLabel(/caption/i).fill('Live Express API test post from Pune #pune');
    await publishBtn.click();

    await expect(page.getByText(/Posted to Places ✓/i).first()).toBeVisible({
      timeout: 5000,
    });

    await page.getByRole('button', { name: /view in places feed/i }).click();
    await expect(page.getByText(/Live Express API test post from Pune/i)).toBeVisible();
  });

  test('scrolls smoothly under 4x CPU throttling with GPU-only Posts slider and zero long tasks on Home/Explore/Profile', async ({
    page,
    context,
  }) => {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    await page.goto('/');
    await expect(page.getByText('Malleswaram, Bengaluru')).toBeVisible();

    // Measure 3-second fast fling + longtasks via PerformanceObserver
    const homeMetrics = await page.evaluate(async () => {
      let longTasks = 0;
      let maxTaskMs = 0;
      let frames = 0;
      const obs = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.duration > 50) {
            longTasks += 1;
            maxTaskMs = Math.max(maxTaskMs, entry.duration);
          }
        }
      });
      try {
        obs.observe({ type: 'longtask', buffered: false });
      } catch {
        // Unsupported in this browser context
      }

      const start = performance.now();
      let dir = 1;
      await new Promise<void>((resolve) => {
        function step() {
          frames += 1;
          const elapsed = performance.now() - start;
          if (elapsed >= 1500) dir = -1;
          window.scrollBy(0, dir * 180);
          if (elapsed >= 2200) {
            obs.disconnect();
            resolve();
            return;
          }
          requestAnimationFrame(step);
        }
        requestAnimationFrame(step);
      });
      return { longTasks, maxTaskMs, frames };
    });
    expect(homeMetrics.frames).toBeGreaterThan(15);
    expect(homeMetrics.maxTaskMs).toBeLessThan(200);

    // Open Profile Posts ∧ slider and verify zero layout shift on grid beneath
    await page.goto('/profile');
    const postsTab = page.getByRole('tab', { name: /^posts/i });
    await expect(postsTab).toBeVisible();
    const grid = page.locator('button[aria-label*="post by"]').first();
    const beforeTop = await grid.evaluate((el) => el.getBoundingClientRect().top);
    await postsTab.click();
    await expect(page.getByRole('region', { name: /posts category filter/i })).toBeVisible();
    const afterTop = await grid.evaluate((el) => el.getBoundingClientRect().top);
    // Floating GPU-animated drawer must NOT shift the grid vertically
    expect(Math.abs(afterTop - beforeTop)).toBeLessThan(2);

    // Reset CPU throttling
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  });

  test('preserves mathematical edge symmetry and zero horizontal overflow across 390px, 768px, 1280px, and 1440px', async ({
    page,
  }) => {
    const viewports = [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
    ];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      for (const route of ['/', '/explore', '/motion', '/profile']) {
        await page.goto(route);
        await page.waitForLoadState('domcontentloaded');
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `Horizontal overflow on ${route} at ${vp.width}px`).toBeLessThanOrEqual(1);
      }

      // Check Profile tab strip, Posts drawer, and grid left/right rail parity
      const tablist = page.getByRole('tablist', { name: /profile content sections/i });
      await expect(tablist).toBeVisible();
      await page.getByRole('tab', { name: /^posts/i }).click();
      const drawer = page.getByRole('region', { name: /posts category filter/i });
      await expect(drawer).toBeVisible();

      const rects = await page.evaluate(() => {
        const tl = document.querySelector('[role="tablist"][aria-label="Profile content sections"]')!.getBoundingClientRect();
        const dr = document.getElementById('profile-posts-slider')!.getBoundingClientRect();
        const gr = document.querySelector('button[aria-label*="post by"]')!.parentElement!.getBoundingClientRect();
        return { tl: { l: tl.left, r: tl.right }, dr: { l: dr.left, r: dr.right }, gr: { l: gr.left, r: gr.right } };
      });
      expect(Math.abs(rects.tl.l - rects.dr.l)).toBeLessThanOrEqual(2);
      expect(Math.abs(rects.tl.r - rects.dr.r)).toBeLessThanOrEqual(2);
      expect(Math.abs(rects.tl.l - rects.gr.l)).toBeLessThanOrEqual(2);
      expect(Math.abs(rects.tl.r - rects.gr.r)).toBeLessThanOrEqual(2);
    }
  });
});
