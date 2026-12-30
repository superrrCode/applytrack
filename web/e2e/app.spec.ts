import { expect, test } from "@playwright/test";

test("sign up, track an application through the pipeline, and see it on the dashboard", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;

  await page.goto("/register");
  await page.getByLabel("Name").fill("Test User");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("a-good-password-1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("No applications yet")).toBeVisible();

  // Add an application.
  await page.getByRole("button", { name: "+ Add application" }).click();
  await page.getByLabel("Company").fill("Acme Labs");
  await page.getByLabel("Role").fill("Full Stack Intern");
  await page.getByLabel("Found on").fill("Wellfound");
  const soon = new Date(Date.now() + 10 * 3600_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  await page
    .getByLabel("Next deadline")
    .fill(`${soon.getFullYear()}-${pad(soon.getMonth() + 1)}-${pad(soon.getDate())}T${pad(soon.getHours())}:${pad(soon.getMinutes())}`);
  await page.getByRole("button", { name: "Add", exact: true }).click();

  const applied = page.getByRole("region", { name: "Applied" });
  await expect(applied.getByText("Acme Labs")).toBeVisible();
  await expect(page.getByText("Due in the next 3 days")).toBeVisible();

  // A second application to the same company is caught.
  await page.getByRole("button", { name: "+ Add application" }).click();
  await page.getByLabel("Company").fill("ACME");
  await page.getByLabel("Role").fill("Backend Intern");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("You already applied to")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).last().click();

  // Drag the card to Interview.
  const card = applied.getByTestId("card").filter({ hasText: "Acme Labs" });
  const target = page.getByRole("region", { name: "Interview" });
  const from = (await card.boundingBox())!;
  const to = (await target.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y + 20, { steps: 5 });
  await page.mouse.move(to.x + to.width / 2, to.y + 60, { steps: 10 });
  await page.mouse.up();
  await expect(target.getByText("Acme Labs")).toBeVisible();

  // The move is saved: it survives a reload, and the dashboard counts it as a reply.
  await page.reload();
  await expect(page.getByRole("region", { name: "Interview" }).getByText("Acme Labs")).toBeVisible();
  await page.getByRole("link", { name: "Dashboard" }).click();
  await expect(page.getByText("Response rate")).toBeVisible();
  await expect(page.getByText("100%").first()).toBeVisible();

  // Sign out and back in.
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("a-good-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("region", { name: "Interview" }).getByText("Acme Labs")).toBeVisible();
});

test("wrong password shows an error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("whatever-123");
  await page.getByRole("button", { name: "Sign in" }).click();
  // Next.js adds its own hidden route announcer with role="alert", so look inside the form.
  await expect(page.locator("form").getByRole("alert")).toHaveText("Wrong email or password");
});

test("pages need a session: signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
