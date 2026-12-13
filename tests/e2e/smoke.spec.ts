import { test, expect } from "@playwright/test";

test("landing page and login/register navigation load cleanly", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("LibraryOS India")).toBeVisible();
  await page.getByRole("link", { name: /Start 7-Day Free Trial/i }).click();
  await expect(page).toHaveURL(/\/register/);
  await expect(page.getByText(/Step 1 of 3/i)).toBeVisible();
});
