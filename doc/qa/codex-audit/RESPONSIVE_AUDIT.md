# Responsive inspection status

At approximately 390px, the student event workspace's `Open sidebar menu` control had no visible effect. Source confirms the mobile drawer reuses an `AppSidebar` whose root class is `hidden lg:flex`. At 1440px, the administrator sidebar was visible and navigable. The explicit viewport override was reset at the end of the browser inspection. 320px, 768px, 1024px and 1920px still require dedicated checks, including overflow and tables.

On 2026-11-27, after concurrent uncommitted shell changes, the preserved Student dashboard in the default narrow browser viewport opened a visible mobile drawer with an accessible `Mobile navigation menu` container and participant links (BR-025). This is a partial recheck; explicit breakpoint sizes, focus behavior, escape/close behavior and navigation actions remain unverified. The original failure is retained.
