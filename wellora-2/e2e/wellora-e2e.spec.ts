import { expect, test } from "@playwright/test";

test.describe("WELLORA 2.0 Complete User Journey E2E", () => {
  test("registers, completes onboarding, trains, logs nutrition/recovery, chats with AI Coach, and checks analytics/challenges", async ({
    page,
  }) => {
    const email = `e2e-${Date.now()}@wellora.fit`;
    const password = "StrongPassword1";

    // 1. Landing -> Register
    await page.goto("/");
    await expect(page.getByText("Your Body.")).toBeVisible();
    await page.getByRole("link", { name: /Build Your Profile/i }).click();
    await expect(page).toHaveURL(/\/register/);

    await page.getByLabel("Full Name").fill("E2E Athlete");
    await page.getByLabel("Email Address").fill(email);
    await page.getByLabel("Password").fill(password);
    await page.getByRole("button", { name: /Create Account & Continue/i }).click();

    // 2. Onboarding 4 steps (skip optional biometrics)
    await expect(page).toHaveURL(/\/onboarding/, { timeout: 15000 });
    await page.getByRole("button", { name: /Next Step/i }).click();
    await page.getByRole("button", { name: /Next Step/i }).click();
    await page.getByRole("button", { name: /Next Step/i }).click();
    await page.getByRole("button", { name: /Skip Optional & Finish/i }).click();

    // 3. Dashboard initial real zeroed state
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await expect(page.getByText("Welcome back, E2E Athlete")).toBeVisible();
    await expect(page.getByText("No workout plan scheduled yet")).toBeVisible();

    // 4. Workout Studio: generate starter plan -> run session -> log set -> complete
    await page.getByRole("link", { name: /Workout Studio/i }).first().click();
    await expect(page).toHaveURL(/\/workouts/);
    await page.getByRole("button", { name: /Auto-Build Starter Plan/i }).first().click();
    await expect(page.getByRole("button", { name: /Start Day 1/i })).toBeVisible({
      timeout: 15000,
    });
    await page.getByRole("button", { name: /Start Day 1/i }).click();
    await expect(page.getByText("Session In Progress")).toBeVisible({ timeout: 15000 });

    await page.getByPlaceholder("BW").fill("25");
    await page.getByRole("button", { name: /Save Set & Start Rest Timer/i }).click();
    await expect(page.getByText(/Completed Sets \(1\)/)).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: /Finish & Save/i }).click();
    await expect(page.getByText("All-Time Personal Records").or(page.getByText("Personal Records"))).toBeVisible({
      timeout: 15000,
    });

    // 5. Nutrition: AI Meal Interpreter + Water
    await page.getByRole("link", { name: /Nutrition & Water/i }).first().click();
    await expect(page).toHaveURL(/\/nutrition/);
    await page
      .getByPlaceholder("e.g., 2 rotis, 1 bowl dal, and 1 curd")
      .fill("2 rotis, 1 dal, 1 curd");
    await page.getByRole("button", { name: /Analyze Meal/i }).click();
    await expect(page.getByText("Parsed Items (3)")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Save Interpreted Items/i }).click();
    await expect(page.getByText("Whole Wheat Roti / Chapati").first()).toBeVisible({
      timeout: 15000,
    });

    await page.getByRole("button", { name: "+ 500 ml" }).click();
    await expect(page.getByText(/500\s*\/\s*\d+\s*ml/)).toBeVisible({ timeout: 10000 });

    // 6. Recovery check-in
    await page.getByRole("link", { name: /Recovery/i }).first().click();
    await expect(page).toHaveURL(/\/recovery/);
    await page.getByRole("button", { name: /Save Recovery Check-In/i }).click();
    await expect(page.getByText(/Recovery check-in saved/i)).toBeVisible({ timeout: 10000 });

    // 7. AI Coach chat
    await page.getByRole("link", { name: /AI Coach/i }).first().click();
    await expect(page).toHaveURL(/\/coach/);
    await page.getByRole("button", { name: /Give me a progress summary of my week/i }).click();
    await expect(page.getByText(/PROGRESS SUMMARY/i)).toBeVisible({ timeout: 15000 });

    // 8. Analytics & Challenges
    await page.getByRole("link", { name: /Analytics/i }).first().click();
    await expect(page).toHaveURL(/\/analytics/);
    await expect(page.getByText("Performance Summary Report")).toBeVisible({ timeout: 15000 });

    await page.getByRole("link", { name: /Challenges & PRs/i }).first().click();
    await expect(page).toHaveURL(/\/challenges/);
    await expect(page.getByText("Day One Athlete")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Join Challenge/i }).first().click();
    await expect(page.getByText("Live Progress").first()).toBeVisible({ timeout: 10000 });

    // 9. Dashboard reflects live database state
    await page.getByRole("link", { name: /Dashboard/i }).first().click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText(/1 \/ 3/)).toBeVisible({ timeout: 15000 });
  });
});
