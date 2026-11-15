import { expect, test } from "@playwright/test";

const email = process.env.FINQUEST_E2E_EMAIL;
const password = process.env.FINQUEST_E2E_PASSWORD;

test("fresh browser context requires participant authentication", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/round-1");
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Investigator email")).toBeVisible();
  await context.close();
});

test("participant runs real Python, sees errors and preserves a draft", async ({ page }) => {
  test.skip(!email || !password, "FINQUEST_E2E_EMAIL and FINQUEST_E2E_PASSWORD are required for hosted Auth.");
  await page.goto("/login");
  await page.getByLabel("Investigator email").fill(email!);
  await page.getByLabel("Access phrase").fill(password!);
  await page.getByRole("button", { name: "Enter investigation" }).click();
  await expect(page).toHaveURL(/\/welcome/);
  await page.getByRole("button", { name: "Skip introduction" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole("link", { name: /Enter Round 1/ }).click();
  await expect(page).toHaveURL(/\/cinematic/);
  await page.getByRole("button", { name: "Skip to Workspace" }).click();
  await expect(page).toHaveURL(/\/round-1/);

  const editor = page.getByLabel("Python analysis draft");
  await editor.fill("print(10 + 20)");
  await page.getByRole("button", { name: "Run Code" }).click();
  await expect(page.getByTestId("execution-stdout")).toContainText("30", { timeout: 60_000 });

  await editor.fill("print('Hello'");
  await page.getByRole("button", { name: "Run Code" }).click();
  await page.getByRole("tab", { name: "Errors" }).click();
  await expect(page.getByTestId("execution-stderr")).toContainText("SyntaxError", { timeout: 60_000 });

  await editor.fill("print('draft survives refresh')");
  await page.getByRole("button", { name: "Save Draft" }).click();
  await expect(page.getByText("Draft code and investigation notes saved to the team vault.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Python analysis draft")).toHaveValue("print('draft survives refresh')");
  await expect(page.getByRole("link", { name: "Open Final Submission" })).toBeVisible();
});
