export class JudgingError extends Error {
  constructor(message: string, public readonly code: string, public readonly status: number = 400) {
    super(message);
    this.name = this.constructor.name;
  }
}

export class JudgingRubricNotFoundError extends JudgingError {
  constructor(rubricId: string) {
    super(`Judging rubric with ID '${rubricId}' was not found.`, "RUBRIC_NOT_FOUND", 404);
  }
}

export class RubricImmutableError extends JudgingError {
  constructor(rubricId: string, reason?: string) {
    super(
      `Judging rubric '${rubricId}' is locked and immutable because scores have already been recorded.${reason ? ` ${reason}` : ""}`,
      "RUBRIC_IMMUTABLE",
      409
    );
  }
}

export class JudgeAssignmentNotFoundError extends JudgingError {
  constructor(assignmentIdOrMembershipId: string) {
    super(`Judge assignment for '${assignmentIdOrMembershipId}' was not found.`, "JUDGE_ASSIGNMENT_NOT_FOUND", 404);
  }
}

export class JudgeAlreadyAssignedError extends JudgingError {
  constructor(membershipId: string) {
    super(`Judge with membership '${membershipId}' is already assigned to this event.`, "JUDGE_ALREADY_ASSIGNED", 409);
  }
}

export class JudgeConflictOfInterestError extends JudgingError {
  constructor(message?: string) {
    super(
      message || "Conflict of interest detected: Judges cannot evaluate their own submissions.",
      "JUDGE_CONFLICT_OF_INTEREST",
      403
    );
  }
}

export class SubmissionNotFoundError extends JudgingError {
  constructor(submissionId: string) {
    super(`Submission with ID '${submissionId}' was not found.`, "SUBMISSION_NOT_FOUND", 404);
  }
}

export class SubmissionImmutableError extends JudgingError {
  constructor(submissionId: string, currentStatus: string) {
    super(
      `Submission '${submissionId}' cannot be modified because it is in '${currentStatus}' status.`,
      "SUBMISSION_IMMUTABLE",
      409
    );
  }
}

export class DuplicateSubmissionError extends JudgingError {
  constructor(eventId: string) {
    super(`You have already created a submission for event '${eventId}'.`, "DUPLICATE_SUBMISSION", 409);
  }
}

export class NotRegisteredForEventError extends JudgingError {
  constructor(eventId: string) {
    super(`Must be an active registered participant of event '${eventId}' to submit a project.`, "NOT_REGISTERED", 403);
  }
}

export class ScoreNotFoundError extends JudgingError {
  constructor(scoreId: string) {
    super(`Score with ID '${scoreId}' was not found.`, "SCORE_NOT_FOUND", 404);
  }
}

export class ScoreAlreadyFinalizedError extends JudgingError {
  constructor(scoreId: string) {
    super(`Score '${scoreId}' is already finalized and cannot be modified.`, "SCORE_ALREADY_FINALIZED", 409);
  }
}

export class MissingCriteriaScoresError extends JudgingError {
  constructor(missingCount: number) {
    super(
      `Cannot finalize evaluation: ${missingCount} required criteria have not been scored.`,
      "MISSING_CRITERIA_SCORES",
      422
    );
  }
}

export class ResultsAlreadyPublishedError extends JudgingError {
  constructor() {
    super("Event results have already been published and cannot be modified.", "RESULTS_ALREADY_PUBLISHED", 409);
  }
}

export class UnauthorizedJudgingActionError extends JudgingError {
  constructor(action: string, requiredRole: string) {
    super(
      `Unauthorized action '${action}'. Required permissions/roles: ${requiredRole}.`,
      "UNAUTHORIZED_JUDGING_ACTION",
      403
    );
  }
}
