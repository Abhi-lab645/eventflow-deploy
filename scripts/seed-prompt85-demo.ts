import { PrismaClient } from "@eventflow/db";

const adminPrisma = new PrismaClient({
  datasources: {
    db: {
      url: "postgresql://postgres:password@localhost:5432/eventflow?schema=public",
    },
  },
});

async function main() {
  console.log("Seeding Prompt 85 Executive Reports & Financial Reconciliation Demo Data...");

  const univ = await adminPrisma.university.findFirstOrThrow({
    where: { slug: "iit-bengaluru" },
  });

  const event = await adminPrisma.event.findFirstOrThrow({
    where: { id: "986d9148-f555-4742-8fad-e722d632b121" },
  });

  const leadMember = await adminPrisma.universityMembership.findFirst({
    where: { universityId: univ.id },
  });

  // 1. Seed Event Metric key-values
  const metricEntries = [
    { key: "attendance_registered_count", value: 150 },
    { key: "attendance_attended_count", value: 135 },
    { key: "attendance_turnout_rate_percent", value: 90 },
    { key: "attendance_session_checkins_total", value: 220 },
    { key: "task_total_count", value: 20 },
    { key: "task_completed_count", value: 19 },
    { key: "task_completion_rate_percent", value: 95 },
    { key: "incident_total_count", value: 3 },
    { key: "incident_resolved_count", value: 3 },
    { key: "incident_critical_count", value: 0 },
    { key: "incident_resolution_rate_percent", value: 100 },
    { key: "feedback_total_responses", value: 45 },
    { key: "feedback_average_rating", value: 4.8 },
    { key: "feedback_nps_score", value: 78 },
    { key: "certificates_issued_count", value: 135 },
    { key: "competition_submissions_count", value: 24 },
    { key: "awards_published_count", value: 3 },
    { key: "financial_budget_utilization_percent", value: 84 },
  ];

  for (const m of metricEntries) {
    await adminPrisma.eventMetric.upsert({
      where: {
        eventId_metricKey: {
          eventId: event.id,
          metricKey: m.key,
        },
      },
      create: {
        universityId: univ.id,
        eventId: event.id,
        metricKey: m.key,
        metricValue: m.value,
        metricType: "NUMERIC",
      },
      update: {
        metricValue: m.value,
        calculatedAt: new Date(),
      },
    });
  }
  console.log("Upserted EventMetric records for", event.id);

  // 2. Ensure an Executive Report exists
  let report = await adminPrisma.eventReport.findFirst({
    where: { eventId: event.id },
  });

  if (!report) {
    report = await adminPrisma.eventReport.create({
      data: {
        universityId: univ.id,
        eventId: event.id,
        generatedByMembershipId: leadMember?.id || null,
        publishedByMembershipId: leadMember?.id || null,
        summary:
          "The 2026 National Robotics & AI Championship concluded with record-breaking participation across 24 collegiate innovation teams. Operational execution achieved a 95% task completion rate, 90% verified turnout, and an outstanding Net Promoter Score of +78.",
        challenges:
          "Badge printing lines experienced peak waiting times during morning registrations. Wi-Fi density in Demonstration Hall B approached bandwidth threshold.",
        recommendations:
          "Deploy self-service QR check-in kiosks at future editions and expand venue bandwidth allocation.",
        participantCount: 135,
        financialSummary: {
          totalIncomePaise: "25000000",
          totalExpensePaise: "42000000",
          netBalancePaise: "-17000000",
          budgetAllocatedPaise: "50000000",
          utilizationPercent: 84,
        },
        status: "PUBLISHED",
        version: 1,
        sourceSnapshot: {
          turnoutRatePercent: 90,
          attendedCount: 135,
          registeredCount: 150,
        },
        publishedAt: new Date(),
      },
    });
    console.log("Created Published EventReport:", report.id);
  }

  // 3. Ensure Event Settlement exists
  let settlement = await adminPrisma.eventSettlement.findFirst({
    where: { eventId: event.id },
  });

  if (!settlement) {
    settlement = await adminPrisma.eventSettlement.create({
      data: {
        universityId: univ.id,
        eventId: event.id,
        settledByMembershipId: leadMember?.id || null,
        totalIncomePaise: 25000000n,
        totalExpensePaise: 42000000n,
        netBalancePaise: -17000000n,
        settlementStatus: "SETTLED",
        version: 1,
        settledAt: new Date(),
        notes: "All financial ledgers, sponsor grants, vendor receipts, and disbursements verified.",
        reconciliationSnapshot: {
          allocatedBudgetPaise: "50000000",
          totalIncomePaise: "25000000",
          totalExpensePaise: "42000000",
          netBalancePaise: "-17000000",
          isBalanced: true,
          canSettle: true,
        },
      },
    });
    console.log("Created Settled EventSettlement:", settlement.id);
  }

  console.log("Prompt 85 Demo Data Seeding Complete!");
}

main()
  .catch((e) => {
    console.error("Error seeding Prompt 85 demo:", e);
    process.exit(1);
  })
  .finally(async () => {
    await adminPrisma.$disconnect();
  });
