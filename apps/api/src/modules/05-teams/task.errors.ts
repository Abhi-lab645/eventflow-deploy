export class TaskError extends Error {
  constructor(
    message: string,
    public readonly code: string = "TASK_ERROR"
  ) {
    super(message);
    this.name = "TaskError";
  }
}

export class TaskNotFoundError extends TaskError {
  constructor(message = "Task not found.") {
    super(message, "TASK_NOT_FOUND");
    this.name = "TaskNotFoundError";
  }
}

export class TaskForbiddenError extends TaskError {
  constructor(message = "You are not authorized to perform this task operation.") {
    super(message, "TASK_FORBIDDEN");
    this.name = "TaskForbiddenError";
  }
}

export class TaskConflictError extends TaskError {
  constructor(message = "Task conflict.", code = "TASK_CONFLICT") {
    super(message, code);
    this.name = "TaskConflictError";
  }
}

export class TaskValidationError extends TaskError {
  constructor(message = "Validation error.", code = "VALIDATION_FAILED") {
    super(message, code);
    this.name = "TaskValidationError";
  }
}

export class TaskDependencyCycleError extends TaskConflictError {
  constructor(
    message = "Cyclic task dependency detected. A task cannot depend on a downstream task."
  ) {
    super(message, "DEPENDENCY_CYCLE");
    this.name = "TaskDependencyCycleError";
  }
}

export class TaskBlockedError extends TaskError {
  constructor(
    message = "Task cannot transition because prerequisite dependencies are not yet satisfied."
  ) {
    super(message, "TASK_BLOCKED");
    this.name = "TaskBlockedError";
  }
}
