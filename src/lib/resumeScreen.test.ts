import { strict as assert } from "node:assert"
import { test } from "node:test"
import { normalizeResumeScreen } from "./resumeScreen.ts"

test("dashboard pages return to the dashboard", () => {
  for (const screen of ["profile", "referral", "rewards", "identity-verification", "recommendations", "dates", "location", "report-user", "matching-audit"]) {
    assert.equal(normalizeResumeScreen(screen), "dashboard", screen)
  }
})

test("onboarding screens retain their resume position", () => {
  for (const screen of ["dashboard", "payment", "main-payment", "questionnaire", "selfie"]) {
    assert.equal(normalizeResumeScreen(screen), screen)
  }
})
