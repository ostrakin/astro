import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const FIXTURES_DIR = path.resolve(__dirname, '../fixtures');
const ORION_FIXTURE = path.join(FIXTURES_DIR, 'orion-sky.png');
const NOT_SKY_FIXTURE = path.join(FIXTURES_DIR, 'not-sky.png');

function attachErrorListeners(page: Page) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  return {
    assertNoErrors() {
      expect(consoleErrors, `Unexpected console.error: ${consoleErrors.join(' | ')}`).toEqual([]);
      expect(pageErrors, `Unexpected pageerror: ${pageErrors.join(' | ')}`).toEqual([]);
    },
  };
}

async function ensureMockModeEnabled(page: Page) {
  const toggle = page.getByTestId('mock-mode-toggle');
  await expect(toggle).toBeVisible();
  const checked = await toggle.getAttribute('aria-checked');
  if (checked !== 'true') {
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-checked', 'true');
  }
}

async function uploadFixtureAndWaitForResult(page: Page, fixturePath: string) {
  await ensureMockModeEnabled(page);
  const fileInput = page.getByTestId('file-input');
  await fileInput.setInputFiles(fixturePath);

  // Progress indicator appears while analyzing
  const progress = page.getByTestId('analysis-progress');
  await expect(progress).toBeVisible({ timeout: 5000 });
}

test.describe('AstroLens E2E', () => {
  test('Scenario 1: Upload orion-sky.png in MOCK_MODE, render SVG markers, and sync marker click with object card', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);

    await page.goto('/');
    await uploadFixtureAndWaitForResult(page, ORION_FIXTURE);

    // Wait for markers to render
    const markers = page.locator('[data-testid^="marker-"]');
    await expect(markers.first()).toBeVisible({ timeout: 15000 });
    const markerCount = await markers.count();
    expect(markerCount).toBeGreaterThan(0);

    // Pick a marker (use the second one if available so we verify selection changes)
    const targetMarker = markerCount > 1 ? markers.nth(1) : markers.first();
    const markerTestId = await targetMarker.getAttribute('data-testid');
    expect(markerTestId).toBeTruthy();
    const objectId = markerTestId!.replace(/^marker-/, '');

    await targetMarker.click();

    const targetCard = page.getByTestId(`object-card-${objectId}`);
    await expect(targetCard).toBeVisible();
    await expect(targetCard).toHaveAttribute('aria-pressed', 'true');

    errors.assertNoErrors();
  });

  test('Scenario 2: Marker bounding boxes stay inside sky image bounding box on Desktop and Mobile', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);

    const viewports = [
      { name: 'Desktop', width: 1280, height: 800 },
      { name: 'Mobile', width: 390, height: 844 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await uploadFixtureAndWaitForResult(page, ORION_FIXTURE);

      const markers = page.locator('[data-testid^="marker-"]');
      await expect(markers.first()).toBeVisible({ timeout: 15000 });

      const skyImage = page.locator('img.astro-sky-image');
      await expect(skyImage).toBeVisible();

      const imgBox = await skyImage.boundingBox();
      expect(imgBox, `${vp.name}: sky image boundingBox should exist`).not.toBeNull();

      const count = await markers.count();
      expect(count).toBeGreaterThan(0);

      for (let i = 0; i < count; i++) {
        const markerBox = await markers.nth(i).boundingBox();
        expect(markerBox, `${vp.name}: marker #${i} boundingBox should exist`).not.toBeNull();

        // Allow 2px tolerance for subpixel SVG stroke rendering
        expect(markerBox!.x, `${vp.name} marker #${i} left`).toBeGreaterThanOrEqual(imgBox!.x - 2);
        expect(markerBox!.y, `${vp.name} marker #${i} top`).toBeGreaterThanOrEqual(imgBox!.y - 2);
        expect(
          markerBox!.x + markerBox!.width,
          `${vp.name} marker #${i} right`
        ).toBeLessThanOrEqual(imgBox!.x + imgBox!.width + 2);
        expect(
          markerBox!.y + markerBox!.height,
          `${vp.name} marker #${i} bottom`
        ).toBeLessThanOrEqual(imgBox!.y + imgBox!.height + 2);
      }
    }

    errors.assertNoErrors();
  });

  test('Scenario 3: Upload not-sky.png shows Russian empty state with recommendation and 0 markers', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);

    await page.goto('/');
    await uploadFixtureAndWaitForResult(page, NOT_SKY_FIXTURE);

    const notSkySection = page.getByTestId('not-sky-state');
    await expect(notSkySection).toBeVisible({ timeout: 15000 });
    await expect(notSkySection).toContainText('На фото не найдено космических объектов');
    await expect(notSkySection).toContainText('Рекомендация:');

    await expect(page.locator('[data-testid^="marker-"]')).toHaveCount(0);

    errors.assertNoErrors();
  });

  test('Scenario 4: Toggle night-red mode and toggle SVG/map labels visibility', async ({
    page,
  }) => {
    const errors = attachErrorListeners(page);

    await page.goto('/');

    // Toggle Night Red Mode
    const nightToggle = page.getByTestId('night-mode-toggle');
    await expect(nightToggle).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('html')).not.toHaveClass(/night-red/);

    await nightToggle.click();
    await expect(nightToggle).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('html')).toHaveClass(/night-red/);

    // Upload Orion photo to test label toggle
    await uploadFixtureAndWaitForResult(page, ORION_FIXTURE);
    const markers = page.locator('[data-testid^="marker-"]');
    await expect(markers.first()).toBeVisible({ timeout: 15000 });

    const labelsToggle = page.getByTestId('toggle-labels');
    await expect(labelsToggle).toHaveAttribute('aria-pressed', 'true');

    // Labels container is the sibling div of the SVG overlay inside the map
    const labelItems = page.locator('svg[aria-label="Интерактивная карта объектов на снимке"] + div > div');
    const initialLabelCount = await labelItems.count();
    expect(initialLabelCount).toBeGreaterThan(0);

    // Hide labels
    await labelsToggle.click();
    await expect(labelsToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(labelItems).toHaveCount(0);

    // Show labels again
    await labelsToggle.click();
    await expect(labelsToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(labelItems).toHaveCount(initialLabelCount);

    errors.assertNoErrors();
  });
});
