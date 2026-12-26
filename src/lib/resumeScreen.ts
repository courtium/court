const dashboardPages = new Set([
  "profile",
  "referral",
  "rewards",
  "identity-verification",
  "recommendations",
  "dates",
  "location",
  "report-user",
  "matching-audit",
])

export function normalizeResumeScreen(screen: string): string {
  return dashboardPages.has(screen) ? "dashboard" : screen
}
