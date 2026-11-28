"use client";

import React from "react";
import { useParams } from "next/navigation";
import { InstitutionOnboardingWizard } from "../../../../components/onboarding/InstitutionOnboardingWizard";

export default function InstitutionOnboardingStagePage() {
  const params = useParams<{ stage?: string }>();
  const stage = typeof params?.stage === "string" ? params.stage : undefined;
  return <InstitutionOnboardingWizard initialStage={stage} />;
}
