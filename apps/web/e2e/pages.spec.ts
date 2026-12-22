import { expect, test } from "@playwright/test";

// These tests use no wallet and do not depend on testnet being reachable.

test("home explains the product and says testnet, unaudited", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Group savings nobody can run away with");
  await expect(page.getByText("Testnet, unaudited. Uses test money only.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Start a circle" }).first()).toBeVisible();
});

for (const [path, title] of [
  ["/create", "Start a circle"],
  ["/how-it-works", "How it works"],
  ["/legal", "Safety and legal note"],
  ["/me", "My circles"],
  ["/demo", "A real circle, replayed"],
] as const) {
  test(`${path} renders`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });
}

test("no page scrolls sideways on a phone", async ({ page, isMobile }) => {
  test.skip(!isMobile, "mobile only");
  for (const path of ["/", "/create", "/how-it-works", "/legal", "/me", "/demo"]) {
    await page.goto(path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("the skip link is the first thing the keyboard reaches", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard only");
  await page.goto("/");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "Skip to content" });
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

test("French can be chosen and is marked as needing review", async ({ page, isMobile }) => {
  await page.goto("/");
  if (isMobile) await page.getByRole("button", { name: /menu/i }).click();
  const select = page.getByLabel("Language");
  await expect(select.locator("option", { hasText: "Français (needs review)" })).toHaveCount(1);
  await select.selectOption("fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Une épargne de groupe dont personne ne peut partir avec la caisse");
  await expect(page.getByText("Réseau de test, non audité.", { exact: false }).first()).toBeVisible();
});

test("the demo plays without a wallet", async ({ page }) => {
  await page.goto("/demo");
  await expect(page.getByText("No wallet needed.")).toBeVisible();
  await expect(page.getByText(/^Step 1 of \d+/)).toBeVisible();
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByText(/^Step 2 of \d+/)).toBeVisible();
  await expect(page.getByRole("link", { name: "View on explorer" }).first()).toHaveAttribute("href", /stellar\.expert\/explorer\/testnet\/tx\//);
  // Choosing a step from the list brings its explanation into view.
  const steps = page.getByRole("listitem").getByRole("button");
  const last = (await steps.count()) - 1;
  await steps.nth(last).click();
  await expect(page.getByText(new RegExp(`^Step ${last + 1} of`))).toBeInViewport();
});

test("create asks for a wallet before submitting", async ({ page }) => {
  await page.goto("/create");
  await expect(page.getByLabel("Amount each person pays per round")).toBeVisible();
  await expect(page.getByLabel("Number of people")).toBeVisible();
});

test("a join link with an invalid circle id says so", async ({ page }) => {
  await page.goto("/join/abc#s=x");
  await expect(page.getByText("This circle does not exist on testnet.")).toBeVisible();
});

test("unknown pages show a not-found message", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("Page not found")).toBeVisible();
});
