"use client";

import React from "react";
import { parseGenerativeCardPayload } from "../../lib/cards/schemas";
import { ConfirmationCard } from "./ConfirmationCard";
import { OptionComparisonCard } from "./OptionComparisonCard";
import { ApprovalDecisionCard } from "./ApprovalDecisionCard";
import { TicketQrCard } from "./TicketQrCard";
import { BudgetTableCard } from "./BudgetTableCard";
import { LeaderboardCard } from "./LeaderboardCard";
import { GenerativeCardFallback } from "./GenerativeCardFallback";

interface GenerativeUiCardRendererProps {
  payload: unknown;
  onSelectOption?: (optionId: string) => void;
  onConfirmationDecision?: () => void;
  className?: string;
}

export function GenerativeUiCardRenderer({
  payload,
  onSelectOption,
  onConfirmationDecision,
  className,
}: GenerativeUiCardRendererProps) {
  if (!payload) {
    return null;
  }

  // Runtime validation and discriminator normalization
  const result = parseGenerativeCardPayload(payload);

  if (!result.success) {
    return (
      <GenerativeCardFallback
        cardType={result.rawCardType}
        error={result.error}
        className={className}
      />
    );
  }

  const { data } = result;

  switch (data.cardType) {
    case "CONFIRMATION_CARD":
      return <ConfirmationCard payload={data} className={className} onDecisionSuccess={onConfirmationDecision} />;
    case "OPTION_COMPARISON_CARD":
      return (
        <OptionComparisonCard
          payload={data}
          onSelectOption={onSelectOption}
          className={className}
        />
      );
    case "APPROVAL_DECISION_CARD":
      return <ApprovalDecisionCard payload={data} className={className} />;
    case "TICKET_QR_CARD":
      return <TicketQrCard payload={data} className={className} />;
    case "BUDGET_TABLE_CARD":
    case "BUDGET_CARD":
      return <BudgetTableCard payload={data} className={className} />;
    case "LEADERBOARD_CARD":
      return <LeaderboardCard payload={data} className={className} />;
    default: {
      // Exhaustive fallback
      const exhaustiveCheck: never = data;
      return (
        <GenerativeCardFallback
          cardType={(exhaustiveCheck as any)?.cardType}
          error="Unknown card type"
          className={className}
        />
      );
    }
  }
}
