import { test, expect } from "@playwright/test";

test("landing page and login/register navigation load cleanly", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("ChapterAtoZ").first()).toBeVisible();
  await page.getByRole("link", { name: /Owners: 7-Day Free Trial|List Your Library|List Library/i }).first().click();
  await expect(page).toHaveURL(/\/register/);
  await expect(page.getByText(/Step 1\s*\/\s*3/i)).toBeVisible();
});
