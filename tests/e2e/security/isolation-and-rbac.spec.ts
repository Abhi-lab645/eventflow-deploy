import { expect, test } from "@playwright/test";
import {
  E2E_API_URL,
  E2E_DB_NAME,
  E2E_WEB_URL,
  createLifecycleAdminPrisma,
  createLifecycleAppPrisma,
} from "../helpers/env";
import { loadCheckpoint, saveCheckpoint } from "../helpers/lifecycle-state";
import {
  apiRequestInPage,
  captureScreenshot,
  newAuthenticatedContext,
} from "../helpers/browser-session";
import { SYNTHETIC_PASSWORD, SYNTHETIC_PERSONAS } from "../fixtures/personas";

function personaEmail(key: string): string {
  const found = SYNTHETIC_PERSONAS.find((p) => p.key === key);
  if (!found) throw new Error(`Unknown persona key: ${key}`);
  return found.email;
}

const TENANT_B_SLUG = "beta-tech-university-e2e";
const TENANT_B_CODE = "BTU";
const TENANT_B_EMAIL = "tenantb.admin@betatech.edu.test";

test.describe("Stage P: Multi-Tenant Isolation, RLS & File/RBAC Security", () => {
  test("enforces strict cross-tenant isolation in UI, REST APIs, files, and Postgres RLS", async ({
    browser,
  }) => {
    const checkpoint = loadCheckpoint(E2E_DB_NAME);
    if (!checkpoint.completedStages.includes("STAGE_N_CLOSURE_VERIFICATION")) {
      throw new Error("Stage P requires Stages D-N to be completed first.");
    }

    const eventId = checkpoint.eventId!;
    const adminDb = createLifecycleAdminPrisma(E2E_DB_NAME);
    const appDb = createLifecycleAppPrisma(E2E_DB_NAME);

    let tenantBId: string;

    try {
      // 1. Provision isolated Tenant B (Beta Tech University) & Admin/Organizer account
      const tenantAUser = await adminDb.user.findUniqueOrThrow({
        where: { email: personaEmail("organizer") },
        select: { passwordHash: true },
      });

      const existingUniB = await adminDb.university.findUnique({
        where: { slug: TENANT_B_SLUG },
      });

      const uniB =
        existingUniB ??
        (await adminDb.university.create({
          data: {
            name: "Beta Tech University (Tenant B)",
            slug: TENANT_B_SLUG,
            code: TENANT_B_CODE,
            timezone: "Asia/Kolkata",
            currency: "INR",
            status: "ACTIVE",
          },
        }));
      tenantBId = uniB.id;

      // Ensure UNIVERSITY_ADMIN + ORGANIZER roles exist for Tenant B (with base permissions)
      const perms = await adminDb.permission.findMany({
        where: { code: { in: ["event.read", "event.create", "event.update", "approval.read", "budget.read", "finance.read"] } },
      });
      for (const roleCode of ["UNIVERSITY_ADMIN", "ORGANIZER"]) {
        let roleB = await adminDb.role.findFirst({
          where: { universityId: tenantBId, code: roleCode },
        });
        if (!roleB) {
          roleB = await adminDb.role.create({
            data: {
              universityId: tenantBId,
              code: roleCode,
              name: roleCode === "UNIVERSITY_ADMIN" ? "Tenant B Admin" : "Tenant B Organizer",
              isSystem: false,
            },
          });
          for (const p of perms) {
            await adminDb.rolePermission.upsert({
              where: { roleId_permissionId: { roleId: roleB.id, permissionId: p.id } },
              create: { roleId: roleB.id, permissionId: p.id },
              update: {},
            });
          }
        }
      }

      let userB = await adminDb.user.findUnique({ where: { email: TENANT_B_EMAIL } });
      if (!userB) {
        userB = await adminDb.user.create({
          data: {
            email: TENANT_B_EMAIL,
            fullName: "Tenant B Isolation Tester",
            passwordHash: tenantAUser.passwordHash,
            accountStatus: "ACTIVE",
          },
        });
      }

      let memB = await adminDb.universityMembership.findFirst({
        where: { universityId: tenantBId, userId: userB.id },
      });
      if (!memB) {
        memB = await adminDb.universityMembership.create({
          data: {
            universityId: tenantBId,
            userId: userB.id,
            membershipNumber: "BTU-ADMIN-001",
            membershipStatus: "ACTIVE",
          },
        });
      }

      const roleBAdmin = await adminDb.role.findFirstOrThrow({
        where: { universityId: tenantBId, code: "UNIVERSITY_ADMIN" },
      });
      await adminDb.membershipRole.upsert({
        where: {
          universityMembershipId_roleId_scope: {
            universityMembershipId: memB.id,
            roleId: roleBAdmin.id,
            scope: "UNIVERSITY",
          },
        },
        create: {
          universityMembershipId: memB.id,
          roleId: roleBAdmin.id,
          scope: "UNIVERSITY",
        },
        update: {},
      });

      // 2. Log in as Tenant B Admin/Organizer in real Chromium UI
      const tenantBCtx = await newAuthenticatedContext(browser, {
        email: TENANT_B_EMAIL,
        password: SYNTHETIC_PASSWORD,
      });

      try {
        // UI must show ZERO Tenant A records in events, proposals, approvals, budgets, venues
        for (const path of ["/events", "/proposals", "/approvals", "/budgets", "/venues"]) {
          await tenantBCtx.page.goto(`${E2E_WEB_URL}${path}`, { waitUntil: "load" });
          const bodyText = await tenantBCtx.page.locator("body").innerText();
          expect(bodyText).not.toContain("National University Innovation");
          expect(bodyText).not.toContain("EventFlow Test University");
        }
        await captureScreenshot(tenantBCtx.page, "stage-p-tenant-b-isolated-events.png");

        // Cross-tenant REST API probes MUST reject (403/404) or yield empty non-existence results without leaking Tenant A records
        const strictDeniedGets = [
          `/api/v1/events/${eventId}`,
          `/api/events/${eventId}/budget`,
          `/api/events/${eventId}/registrations`,
          `/api/events/${eventId}/submissions`,
          `/api/events/${eventId}/finance/reconciliation`,
          ...(checkpoint.reportId ? [`/api/events/${eventId}/reports/${checkpoint.reportId}`] : []),
        ];
        for (const apiPath of strictDeniedGets) {
          const res = await apiRequestInPage(tenantBCtx.page, "GET", apiPath);
          expect([403, 404], `Cross-tenant GET ${apiPath} leaked with status ${res.status}`).toContain(
            res.status
          );
        }

        const emptyScopedGets: Array<{ path: string; checkEmpty: (data: any) => boolean }> = [
          { path: `/api/events/${eventId}/certificates`, checkEmpty: (d) => Array.isArray(d.certificates) && d.certificates.length === 0 },
          { path: `/api/events/${eventId}/reports`, checkEmpty: (d) => Array.isArray(d.reports) && d.reports.length === 0 },
          { path: `/api/events/${eventId}/settlement`, checkEmpty: (d) => d.settlement === null },
        ];
        for (const item of emptyScopedGets) {
          const res = await apiRequestInPage<any>(tenantBCtx.page, "GET", item.path);
          const blockedOrEmpty = [403, 404].includes(res.status) || (res.status === 200 && item.checkEmpty(res.data));
          expect(blockedOrEmpty, `Cross-tenant GET ${item.path} leaked Tenant A data: ${JSON.stringify(res.data)}`).toBe(true);
        }

        const crossPostRes = await apiRequestInPage(
          tenantBCtx.page,
          "POST",
          `/api/events/${eventId}/settlement/draft`,
          { notes: "Cross-tenant attack" }
        );
        expect([403, 404]).toContain(crossPostRes.status);

        // Tenant B approval inbox must contain 0 Tenant A requests
        const approvalsB = await apiRequestInPage<{ items?: Array<{ universityId?: string }> }>(
          tenantBCtx.page,
          "GET",
          `/api/v1/approvals/inbox`
        );
        if (approvalsB.status === 200 && Array.isArray(approvalsB.data.items)) {
          expect(
            approvalsB.data.items.some((i) => i.universityId === checkpoint.universityId)
          ).toBe(false);
        }

        // 3. File Security: Tenant A submission file download blocked for Unauth, Tenant B, & Tampered tokens
        const subFile = await adminDb.submissionFile.findFirst({
          where: { submission: { eventId }, fileId: { not: null } },
          select: { fileId: true },
        });
        expect(subFile?.fileId).toBeTruthy();

        const tenantBFileRes = await tenantBCtx.page.context().request.get(
          `${E2E_API_URL}/api/files/${subFile!.fileId}/download`
        );
        expect([401, 403, 404]).toContain(tenantBFileRes.status());

        const anonCtx = await browser.newContext();
        try {
          const anonFileRes = await anonCtx.request.get(
            `${E2E_API_URL}/api/files/${subFile!.fileId}/download`
          );
          expect([401, 403]).toContain(anonFileRes.status());

          const forgedTokenRes = await anonCtx.request.get(
            `${E2E_API_URL}/api/files/${subFile!.fileId}/download?token=tampered-forged-sig-123`
          );
          expect([401, 403]).toContain(forgedTokenRes.status());
        } finally {
          await anonCtx.close();
        }
      } finally {
        await tenantBCtx.context.close();
      }

      // 4. Direct Postgres Restricted Role (`eventflow_app`) RLS Proof
      // Query WITHOUT setting Tenant A's app.university_id (scoped to Tenant B instead)
      // Strict tenant tables (proposals, registrations, budgets, expenses, submissions, settlements) MUST return 0 rows,
      // and even public-readable events cannot be modified under Tenant B RLS (0 rows updated).
      const rlsCountsWithoutTenant = await appDb.$transaction(async (tx) => {
        await tx.$executeRawUnsafe(`SET LOCAL ROLE eventflow_app`);
        await tx.$executeRaw`SELECT set_config('app.university_id', ${tenantBId}, true)`;
        const prop = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM event_proposals WHERE event_id = $1::uuid`,
          eventId
        );
        const reg = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM registrations WHERE event_id = $1::uuid`,
          eventId
        );
        const bud = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM budgets WHERE event_id = $1::uuid`,
          eventId
        );
        const exp = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM expenses WHERE event_id = $1::uuid`,
          eventId
        );
        const sub = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM submissions WHERE event_id = $1::uuid`,
          eventId
        );
        const setl = await tx.$queryRawUnsafe<Array<{ count: string }>>(
          `SELECT COUNT(*)::text AS count FROM event_settlements WHERE event_id = $1::uuid`,
          eventId
        );
        const updatedCount = await tx.$executeRawUnsafe(
          `UPDATE events SET title = 'CROSS_TENANT_TAMPER' WHERE id = $1::uuid`,
          eventId
        );
        return {
          proposals: Number(prop[0]?.count ?? 0),
          registrations: Number(reg[0]?.count ?? 0),
          budgets: Number(bud[0]?.count ?? 0),
          expenses: Number(exp[0]?.count ?? 0),
          submissions: Number(sub[0]?.count ?? 0),
          settlements: Number(setl[0]?.count ?? 0),
          eventMutations: Number(updatedCount ?? 0),
        };
      });
      expect(rlsCountsWithoutTenant).toEqual({
        proposals: 0,
        registrations: 0,
        budgets: 0,
        expenses: 0,
        submissions: 0,
        settlements: 0,
        eventMutations: 0,
      });

      // 5. Additional RBAC negative spot-checks (Student & Volunteer)
      const [stuCtx, volCtx] = await Promise.all([
        newAuthenticatedContext(browser, { email: personaEmail("student01"), password: SYNTHETIC_PASSWORD }),
        newAuthenticatedContext(browser, { email: personaEmail("volunteerA"), password: SYNTHETIC_PASSWORD }),
      ]);
      try {
        const stuApprovals = await apiRequestInPage(stuCtx.page, "GET", `/api/v1/approvals/inbox`);
        expect(stuApprovals.status).toBe(403);

        const stuCertIssue = await apiRequestInPage(
          stuCtx.page,
          "POST",
          `/api/events/${eventId}/certificates/issue`,
          { certificateTemplateId: checkpoint.certificateTemplateId, certificateType: "PARTICIPATION" }
        );
        expect(stuCertIssue.status).toBe(403);

        const volBudget = await apiRequestInPage(volCtx.page, "POST", `/api/events/${eventId}/budget`, {
          totalAllocatedRupees: 5000,
          items: [],
        });
        expect([400, 403]).toContain(volBudget.status);
      } finally {
        await Promise.all([stuCtx.context.close(), volCtx.context.close()]);
      }

      saveCheckpoint(
        {
          currentStage: "STAGE_P_SECURITY_VERIFIED",
          completedStages: ["STAGE_P_SECURITY_VERIFIED"],
        },
        E2E_DB_NAME
      );
    } finally {
      await adminDb.$disconnect();
      await appDb.$disconnect();
    }
  });
});
