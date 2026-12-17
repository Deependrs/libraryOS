import { test, expect } from "@playwright/test";

const MOBILE_PUBLIC_ROUTES = [
  "/",
  "/about",
  "/help",
  "/libraries",
  "/student/login",
  "/student/timer",
  "/student/games/water-ring-toss",
  "/reviews/submit",
  "/login",
  "/register",
];

test.describe("Android mobile viewport layout, overlap & PWA checks", () => {
  for (const route of MOBILE_PUBLIC_ROUTES) {
    test(`${route} renders without JS errors, horizontal overflow, or header overlap at 360px`, async ({
      page,
    }) => {
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto(route, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(350);

      // 1. Zero uncaught runtime errors
      expect(pageErrors, `Uncaught page errors on ${route}`).toEqual([]);

      // 2. Zero horizontal overflow on 360px Android viewport
      const layoutMetrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const headerEls = Array.from(
          document.querySelectorAll<HTMLElement>("header a, header button")
        ).filter((el) => {
          const style = window.getComputedStyle(el);
          const rect = el.getBoundingClientRect();
          return (
            style.display !== "none" &&
            style.visibility !== "hidden" &&
            rect.width > 0 &&
            rect.height > 0
          );
        });

        const headerRects = headerEls.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.innerText || el.getAttribute("aria-label") || "").trim().slice(0, 32),
            left: Math.round(r.left),
            right: Math.round(r.right),
            top: Math.round(r.top),
            bottom: Math.round(r.bottom),
          };
        });

        const overlaps: string[] = [];
        for (let i = 0; i < headerRects.length; i++) {
          const a = headerRects[i];
          if (a.right > window.innerWidth + 1 || a.left < -1) {
            overlaps.push(`Out of bounds: "${a.text}" [${a.left}..${a.right}]`);
          }
          for (let j = i + 1; j < headerRects.length; j++) {
            const b = headerRects[j];
            const horizOverlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const vertOverlap = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (horizOverlap > 2 && vertOverlap > 2) {
              overlaps.push(`Header overlap between "${a.text}" and "${b.text}"`);
            }
          }
        }

        return {
          scrollWidth: doc.scrollWidth,
          innerWidth: window.innerWidth,
          overlaps,
        };
      });

      expect(
        layoutMetrics.scrollWidth,
        `Horizontal overflow detected on ${route}: scrollWidth=${layoutMetrics.scrollWidth} > innerWidth=${layoutMetrics.innerWidth}`
      ).toBeLessThanOrEqual(layoutMetrics.innerWidth + 1);

      expect(layoutMetrics.overlaps, `Header overlaps on ${route}`).toEqual([]);
    });
  }

  test("mobile drawer opens cleanly and manifest.webmanifest is valid for Android install", async ({
    page,
    request,
  }) => {
    await page.goto("/", { waitUntil: "domcontentloaded" });

    const openBtn = page.getByRole("button", { name: "Open navigation menu" });
    await expect(openBtn).toBeVisible();
    await openBtn.click();

    const drawer = page.getByRole("dialog", { name: "Mobile navigation" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Student Login" })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Owner Login" })).toBeVisible();

    await page.getByRole("button", { name: "Close navigation menu" }).click();
    await expect(drawer).toBeHidden();

    const manifestRes = await request.get("/manifest.webmanifest");
    expect(manifestRes.status()).toBe(200);
    const manifestJson = await manifestRes.json();
    expect(manifestJson.short_name).toBe("ChapterAtoZ");
    expect(manifestJson.display).toBe("standalone");
    expect(Array.isArray(manifestJson.icons)).toBe(true);
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(3);

    // Verify Owner Reviews & Student Reviews filter in place without navigating to /app or /student
    await page.getByRole("tab", { name: /Owner Reviews/i }).click();
    await expect(page).toHaveURL(/\/#?$|\//);
    expect(page.url()).not.toContain("/app");

    await page.getByRole("tab", { name: /Student Reviews/i }).click();
    expect(page.url()).not.toContain("/student");
  });
});
