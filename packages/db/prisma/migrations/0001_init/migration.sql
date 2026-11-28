-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UniversityStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CommonStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'ON_LEAVE', 'ALUMNI', 'SUSPENDED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "CalendarEventType" AS ENUM ('HOLIDAY', 'EXAM', 'ACADEMIC_DEADLINE', 'REGISTRATION_PERIOD', 'SEMESTER_BREAK', 'OTHER');

-- CreateEnum
CREATE TYPE "InvitationStatus" AS ENUM ('PENDING', 'ACCEPTED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "VerificationPurpose" AS ENUM ('EMAIL_VERIFY', 'LOGIN_OTP', 'PASSWORD_RESET', 'CHANNEL_LINK');

-- CreateEnum
CREATE TYPE "ClubRole" AS ENUM ('PRESIDENT', 'VICE_PRESIDENT', 'SECRETARY', 'TREASURER', 'FACULTY_COORDINATOR', 'LEAD', 'CORE_MEMBER', 'MEMBER', 'ALUMNI_MENTOR');

-- CreateEnum
CREATE TYPE "EventType" AS ENUM ('IN_PERSON', 'ONLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "EventStatus" AS ENUM ('DRAFT', 'PROPOSED', 'UNDER_REVIEW', 'APPROVED', 'PUBLISHED', 'REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'ONGOING', 'COMPLETED', 'CANCELLED', 'POSTPONED');

-- CreateEnum
CREATE TYPE "EventVisibility" AS ENUM ('PUBLIC', 'INTERNAL', 'PRIVATE');

-- CreateEnum
CREATE TYPE "ProposalStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ApprovalSubjectType" AS ENUM ('EVENT_PROPOSAL', 'EXPENSE_REQUEST', 'VENUE_BOOKING', 'RESOURCE_BOOKING', 'BUDGET_REVISION');

-- CreateEnum
CREATE TYPE "ApprovalRequestStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'CANCELLED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "ApprovalStepStatus" AS ENUM ('PENDING', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'CHANGES_REQUESTED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ApprovalDecisionType" AS ENUM ('APPROVE', 'REJECT', 'REQUEST_REVISION', 'DELEGATE');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'BLOCKED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TaskDependencyType" AS ENUM ('FINISH_TO_START', 'START_TO_START', 'FINISH_TO_FINISH');

-- CreateEnum
CREATE TYPE "ExpenseRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'DISBURSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('RECORDED', 'SETTLED', 'DISPUTED', 'VOIDED');

-- CreateEnum
CREATE TYPE "PaymentMode" AS ENUM ('BANK_TRANSFER', 'UPI', 'CASH', 'CARD', 'CHEQUE', 'REIMBURSEMENT');

-- CreateEnum
CREATE TYPE "SponsorshipStatus" AS ENUM ('PLEDGED', 'CONTRACTED', 'INVOICED', 'PAID', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TransactionType" AS ENUM ('CREDIT', 'DEBIT');

-- CreateEnum
CREATE TYPE "TransactionSourceType" AS ENUM ('SPONSORSHIP', 'TICKET_SALE', 'EXPENSE', 'REIMBURSEMENT', 'GRANT', 'REFUND');

-- CreateEnum
CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'REVERSED');

-- CreateEnum
CREATE TYPE "VenueType" AS ENUM ('AUDITORIUM', 'CLASSROOM', 'LAB', 'SEMINAR_HALL', 'OPEN_GROUND', 'SPORTS_COMPLEX', 'MEETING_ROOM', 'OTHER');

-- CreateEnum
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ResourceStatus" AS ENUM ('AVAILABLE', 'IN_USE', 'UNDER_MAINTENANCE', 'RETIRED');

-- CreateEnum
CREATE TYPE "InventoryMovementType" AS ENUM ('CHECKOUT', 'CHECKIN', 'MAINTENANCE', 'RELOCATION', 'AUDIT_ADJUSTMENT');

-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('TEXT', 'TEXTAREA', 'NUMBER', 'SINGLE_SELECT', 'MULTI_SELECT', 'FILE_UPLOAD', 'BOOLEAN');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'WAITLISTED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('ACTIVE', 'USED', 'CANCELLED', 'TRANSFERRED');

-- CreateEnum
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'OFFERED', 'ACCEPTED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('QR_SCAN', 'MANUAL_SEARCH', 'RFID_NFC', 'FACIAL_RECOGNITION', 'CODE_ENTRY');

-- CreateEnum
CREATE TYPE "AnnouncementAudience" AS ENUM ('ALL', 'STUDENTS', 'FACULTY', 'EVENT_REGISTRANTS', 'CLUB_MEMBERS', 'COMMITTEE_MEMBERS');

-- CreateEnum
CREATE TYPE "AnnouncementPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "DeliveryChannel" AS ENUM ('IN_APP', 'EMAIL', 'WHATSAPP', 'SLACK', 'TELEGRAM', 'SMS', 'PUSH');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'DELIVERED', 'FAILED', 'RETRYING');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('GENERAL', 'EVENT_UPDATE', 'TASK_ASSIGNED', 'APPROVAL_REQUIRED', 'APPROVAL_RESULT', 'SYSTEM_ALERT');

-- CreateEnum
CREATE TYPE "ReadinessStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'READY', 'BLOCKED', 'COMPLETED');

-- CreateEnum
CREATE TYPE "IncidentSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "IncidentStatus" AS ENUM ('OPEN', 'INVESTIGATING', 'MITIGATED', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "LiveUpdateType" AS ENUM ('GENERAL', 'DELAY', 'VENUE_CHANGE', 'EMERGENCY', 'ANNOUNCEMENT', 'RESULTS');

-- CreateEnum
CREATE TYPE "SubmissionStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SCORED', 'DISQUALIFIED');

-- CreateEnum
CREATE TYPE "FeedbackQuestionType" AS ENUM ('RATING', 'TEXT', 'MULTIPLE_CHOICE', 'NPS');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SettlementStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'SETTLED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "ChannelType" AS ENUM ('WEB', 'API', 'WHATSAPP', 'SLACK', 'TELEGRAM', 'INTERNAL');

-- CreateEnum
CREATE TYPE "MessageSenderType" AS ENUM ('USER', 'AGENT', 'SYSTEM', 'TOOL');

-- CreateEnum
CREATE TYPE "AgentRunTriggerType" AS ENUM ('USER_MESSAGE', 'CONFIRMATION_CALLBACK', 'WORKFLOW', 'AUTOMATION', 'SCHEDULE');

-- CreateEnum
CREATE TYPE "AgentRunStatus" AS ENUM ('PENDING', 'RUNNING', 'AWAITING_CONFIRMATION', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RiskTier" AS ENUM ('T0', 'T1', 'T2', 'T3');

-- CreateEnum
CREATE TYPE "ConfirmationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'REJECTED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MemoryScope" AS ENUM ('TENANT', 'EVENT', 'USER');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'REVISED');

-- CreateEnum
CREATE TYPE "StepStatus" AS ENUM ('PENDING', 'RUNNING', 'AWAITING_CONFIRMATION', 'COMPLETED', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "WorkflowTriggerType" AS ENUM ('EVENT_CREATED', 'PROPOSAL_SUBMITTED', 'REGISTRATION_RECEIVED', 'INCIDENT_REPORTED', 'SCHEDULE_CRON', 'MANUAL');

-- CreateEnum
CREATE TYPE "WorkflowInstanceStatus" AS ENUM ('PENDING', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AutomationRunStatus" AS ENUM ('SUCCESS', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'AGENT', 'SYSTEM', 'WORKFLOW', 'SCHEDULER');

-- CreateEnum
CREATE TYPE "StorageProvider" AS ENUM ('LOCAL', 'S3', 'GCS', 'AZURE');

-- CreateEnum
CREATE TYPE "FilePermission" AS ENUM ('READ', 'WRITE', 'ADMIN');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PUBLISHED', 'FAILED', 'RETRYING');

-- CreateTable
CREATE TABLE "universities" (
    "id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "logo_url" TEXT,
    "website" VARCHAR(255),
    "address" TEXT,
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "status" "UniversityStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "universities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campuses" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "address" TEXT,
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "country" VARCHAR(100) DEFAULT 'India',
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "campuses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "campus_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_terms" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "start_date" DATE NOT NULL,
    "end_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_calendars" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "academic_term_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_calendars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_calendar_events" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "academic_calendar_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "event_type" "CalendarEventType" NOT NULL DEFAULT 'HOLIDAY',
    "start_date" TIMESTAMP(3) NOT NULL,
    "end_date" TIMESTAMP(3) NOT NULL,
    "affects_classes" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_calendar_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(20),
    "password_hash" TEXT,
    "full_name" VARCHAR(255) NOT NULL,
    "avatar_url" TEXT,
    "account_status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "is_superadmin" BOOLEAN NOT NULL DEFAULT false,
    "last_login_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_token_hash" VARCHAR(255) NOT NULL,
    "active_membership_id" UUID,
    "ip_address" VARCHAR(50),
    "user_agent" VARCHAR(500),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "email" VARCHAR(255) NOT NULL,
    "code_hash" VARCHAR(255) NOT NULL,
    "purpose" "VerificationPurpose" NOT NULL DEFAULT 'LOGIN_OTP',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "university_memberships" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "campus_id" UUID,
    "department_id" UUID,
    "membership_number" VARCHAR(100),
    "membership_status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "university_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_invitations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "role" VARCHAR(100) NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "invited_by_membership_id" UUID,
    "status" "InvitationStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_profiles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "bio" TEXT,
    "gender" VARCHAR(50),
    "date_of_birth" DATE,
    "emergency_contact" JSONB,
    "address" JSONB,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "university_id" UUID,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "membership_roles" (
    "id" UUID NOT NULL,
    "university_membership_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "scope" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "membership_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clubs" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "campus_id" UUID,
    "department_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(100),
    "logo_url" TEXT,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "clubs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "club_memberships" (
    "id" UUID NOT NULL,
    "club_id" UUID NOT NULL,
    "university_membership_id" UUID NOT NULL,
    "role" "ClubRole" NOT NULL DEFAULT 'MEMBER',
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "club_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committees" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "committee_type" VARCHAR(100) NOT NULL,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "committees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "committee_memberships" (
    "id" UUID NOT NULL,
    "committee_id" UUID NOT NULL,
    "university_membership_id" UUID NOT NULL,
    "designation" VARCHAR(100) NOT NULL,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "left_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "committee_memberships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_categories" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "icon_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "campus_id" UUID,
    "department_id" UUID,
    "club_id" UUID,
    "category_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "short_description" VARCHAR(500),
    "full_description" TEXT,
    "banner_url" TEXT,
    "event_type" "EventType" NOT NULL DEFAULT 'IN_PERSON',
    "status" "EventStatus" NOT NULL DEFAULT 'DRAFT',
    "visibility" "EventVisibility" NOT NULL DEFAULT 'PUBLIC',
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "timezone" VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
    "max_capacity" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_proposals" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "proposed_by_membership_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "rationale" TEXT,
    "expected_outcomes" TEXT,
    "estimated_budget_paise" BIGINT NOT NULL DEFAULT 0,
    "status" "ProposalStatus" NOT NULL DEFAULT 'DRAFT',
    "submitted_at" TIMESTAMP(3),
    "approved_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_versions" (
    "id" UUID NOT NULL,
    "event_proposal_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "changes_summary" TEXT,
    "content_snapshot" JSONB NOT NULL,
    "created_by_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "proposal_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposal_comments" (
    "id" UUID NOT NULL,
    "event_proposal_id" UUID NOT NULL,
    "author_membership_id" UUID NOT NULL,
    "comment" TEXT NOT NULL,
    "is_internal" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposal_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_schedule_items" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "venue_notes" VARCHAR(255),
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_schedule_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_sessions" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "speaker_details" JSONB,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "capacity" INTEGER,
    "session_type" VARCHAR(100),
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_dependencies" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "depends_on_event_id" UUID NOT NULL,
    "dependency_type" VARCHAR(100) NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_documents" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "file_id" UUID,
    "document_type" VARCHAR(100) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "document_url" TEXT,
    "is_public" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_tags" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_tag_assignments" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "event_tag_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_tag_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_policies" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "subject_type" "ApprovalSubjectType" NOT NULL,
    "min_amount_paise" BIGINT,
    "max_amount_paise" BIGINT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_policy_steps" (
    "id" UUID NOT NULL,
    "approval_policy_id" UUID NOT NULL,
    "step_order" INTEGER NOT NULL,
    "step_name" VARCHAR(100) NOT NULL,
    "approver_role_id" UUID,
    "specific_membership_id" UUID,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "escalation_timeout_hours" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_policy_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_subjects" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "subject_type" "ApprovalSubjectType" NOT NULL,
    "event_id" UUID,
    "event_proposal_id" UUID,
    "expense_request_id" UUID,
    "venue_booking_id" UUID,
    "resource_booking_id" UUID,
    "budget_revision_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_subjects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_requests" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "approval_subject_id" UUID NOT NULL,
    "approval_policy_id" UUID,
    "requested_by_membership_id" UUID NOT NULL,
    "status" "ApprovalRequestStatus" NOT NULL DEFAULT 'PENDING',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_request_steps" (
    "id" UUID NOT NULL,
    "approval_request_id" UUID NOT NULL,
    "step_order" INTEGER NOT NULL,
    "step_name" VARCHAR(100) NOT NULL,
    "assigned_membership_id" UUID,
    "assigned_role_id" UUID,
    "status" "ApprovalStepStatus" NOT NULL DEFAULT 'PENDING',
    "due_date" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_request_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_decisions" (
    "id" UUID NOT NULL,
    "approval_request_step_id" UUID NOT NULL,
    "decided_by_membership_id" UUID NOT NULL,
    "decision" "ApprovalDecisionType" NOT NULL,
    "remarks" TEXT,
    "decided_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approval_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approval_delegations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "delegator_membership_id" UUID NOT NULL,
    "delegatee_membership_id" UUID NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "reason" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "approval_delegations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50),
    "description" TEXT,
    "team_lead_membership_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "university_membership_id" UUID NOT NULL,
    "role_in_team" VARCHAR(50) NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "team_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "due_date" TIMESTAMP(3),
    "estimated_hours" INTEGER DEFAULT 0,
    "created_by_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_assignments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "university_membership_id" UUID NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "author_membership_id" UUID NOT NULL,
    "comment" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_dependencies" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "depends_on_task_id" UUID NOT NULL,
    "dependency_type" "TaskDependencyType" NOT NULL DEFAULT 'FINISH_TO_START',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_dependencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_checklists" (
    "id" UUID NOT NULL,
    "task_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "completed_by_membership_id" UUID,
    "completed_at" TIMESTAMP(3),
    "position" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "task_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budgets" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "total_allocated_paise" BIGINT NOT NULL DEFAULT 0,
    "total_spent_paise" BIGINT NOT NULL DEFAULT 0,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_items" (
    "id" UUID NOT NULL,
    "budget_id" UUID NOT NULL,
    "category_name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "allocated_paise" BIGINT NOT NULL DEFAULT 0,
    "spent_paise" BIGINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_revisions" (
    "id" UUID NOT NULL,
    "budget_id" UUID NOT NULL,
    "revision_number" INTEGER NOT NULL,
    "previous_amount_paise" BIGINT NOT NULL,
    "revised_amount_paise" BIGINT NOT NULL,
    "reason" TEXT NOT NULL,
    "requested_by_membership_id" UUID NOT NULL,
    "approved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "budget_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_requests" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "budget_item_id" UUID,
    "requested_by_membership_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "amount_paise" BIGINT NOT NULL,
    "status" "ExpenseRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expenses" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "expense_request_id" UUID,
    "budget_item_id" UUID,
    "payee_name" VARCHAR(255) NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "payment_mode" "PaymentMode" NOT NULL DEFAULT 'BANK_TRANSFER',
    "paid_at" TIMESTAMP(3),
    "status" "ExpenseStatus" NOT NULL DEFAULT 'RECORDED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expense_receipts" (
    "id" UUID NOT NULL,
    "expense_id" UUID NOT NULL,
    "file_id" UUID,
    "receipt_number" VARCHAR(100),
    "receipt_url" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expense_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsors" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "company_name" VARCHAR(255),
    "contact_person" VARCHAR(255),
    "email" VARCHAR(255),
    "phone" VARCHAR(50),
    "website" VARCHAR(255),
    "logo_url" TEXT,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sponsors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsorship_packages" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID,
    "name" VARCHAR(100) NOT NULL,
    "tier" VARCHAR(50),
    "amount_paise" BIGINT NOT NULL,
    "benefits_summary" TEXT,
    "max_slots" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sponsorship_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsorships" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "sponsor_id" UUID NOT NULL,
    "sponsorship_package_id" UUID,
    "agreed_amount_paise" BIGINT NOT NULL,
    "status" "SponsorshipStatus" NOT NULL DEFAULT 'PLEDGED',
    "signed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sponsorships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "financial_transactions" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "transaction_type" "TransactionType" NOT NULL,
    "source_type" "TransactionSourceType" NOT NULL,
    "source_id" UUID,
    "amount_paise" BIGINT NOT NULL,
    "currency" VARCHAR(10) NOT NULL DEFAULT 'INR',
    "reference_number" VARCHAR(100),
    "status" "TransactionStatus" NOT NULL DEFAULT 'COMPLETED',
    "transaction_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "financial_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venues" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "venue_type" "VenueType" NOT NULL DEFAULT 'AUDITORIUM',
    "building" VARCHAR(100),
    "floor" VARCHAR(50),
    "capacity" INTEGER NOT NULL,
    "facilities" JSONB,
    "is_bookable" BOOLEAN NOT NULL DEFAULT true,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),

    CONSTRAINT "venues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "venue_bookings" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "booked_by_membership_id" UUID NOT NULL,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "purpose" VARCHAR(255),
    "setup_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "venue_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_categories" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "campus_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "asset_tag" VARCHAR(100) NOT NULL,
    "serial_number" VARCHAR(100),
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "is_bookable" BOOLEAN NOT NULL DEFAULT true,
    "status" "ResourceStatus" NOT NULL DEFAULT 'AVAILABLE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_bookings" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "booked_by_membership_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "start_time" TIMESTAMP(3) NOT NULL,
    "end_time" TIMESTAMP(3) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "purpose" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "resource_bookings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_inventory_movements" (
    "id" UUID NOT NULL,
    "resource_id" UUID NOT NULL,
    "movement_type" "InventoryMovementType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "from_location" VARCHAR(255),
    "to_location" VARCHAR(255),
    "handled_by_membership_id" UUID NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_inventory_movements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_forms" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "open_at" TIMESTAMP(3) NOT NULL,
    "close_at" TIMESTAMP(3) NOT NULL,
    "max_registrations" INTEGER,
    "is_group_registration_allowed" BOOLEAN NOT NULL DEFAULT false,
    "min_group_size" INTEGER NOT NULL DEFAULT 1,
    "max_group_size" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registration_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_questions" (
    "id" UUID NOT NULL,
    "registration_form_id" UUID NOT NULL,
    "question_text" TEXT NOT NULL,
    "question_type" "QuestionType" NOT NULL DEFAULT 'TEXT',
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registration_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_options" (
    "id" UUID NOT NULL,
    "registration_question_id" UUID NOT NULL,
    "option_label" VARCHAR(255) NOT NULL,
    "option_value" VARCHAR(255) NOT NULL,
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registrations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID,
    "university_membership_id" UUID,
    "registration_form_id" UUID,
    "registration_number" VARCHAR(100) NOT NULL,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'CONFIRMED',
    "qr_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_answers" (
    "id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "registration_question_id" UUID NOT NULL,
    "answer_text" TEXT,
    "answer_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "ticket_code" VARCHAR(100) NOT NULL,
    "ticket_tier" VARCHAR(50) NOT NULL DEFAULT 'GENERAL',
    "price_paise" BIGINT NOT NULL DEFAULT 0,
    "status" "TicketStatus" NOT NULL DEFAULT 'ACTIVE',
    "qr_code_url" TEXT,
    "checked_in_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waitlist_entries" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "user_id" UUID,
    "university_membership_id" UUID,
    "position" INTEGER NOT NULL,
    "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "offered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waitlist_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_records" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "registration_id" UUID,
    "ticket_id" UUID,
    "participant_user_id" UUID,
    "checked_in_by_membership_id" UUID NOT NULL,
    "check_in_time" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "check_in_method" "CheckInMethod" NOT NULL DEFAULT 'QR_SCAN',
    "location_notes" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_groups" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "join_code" VARCHAR(50) NOT NULL,
    "leader_membership_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "registration_groups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_group_members" (
    "id" UUID NOT NULL,
    "registration_group_id" UUID NOT NULL,
    "registration_id" UUID NOT NULL,
    "role" VARCHAR(50) NOT NULL DEFAULT 'MEMBER',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registration_group_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID,
    "template_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "content" TEXT NOT NULL,
    "target_audience" "AnnouncementAudience" NOT NULL DEFAULT 'ALL',
    "priority" "AnnouncementPriority" NOT NULL DEFAULT 'NORMAL',
    "published_at" TIMESTAMP(3),
    "created_by_membership_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_deliveries" (
    "id" UUID NOT NULL,
    "announcement_id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "channel" "DeliveryChannel" NOT NULL DEFAULT 'IN_APP',
    "status" "DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "failed_at" TIMESTAMP(3),
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcement_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "notification_type" "NotificationType" NOT NULL DEFAULT 'GENERAL',
    "action_url" VARCHAR(500),
    "metadata" JSONB,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_preferences" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "channel" "DeliveryChannel" NOT NULL,
    "event_reminders" BOOLEAN NOT NULL DEFAULT true,
    "task_updates" BOOLEAN NOT NULL DEFAULT true,
    "approval_requests" BOOLEAN NOT NULL DEFAULT true,
    "general_announcements" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_templates" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "template_key" VARCHAR(100) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "body" TEXT NOT NULL,
    "channel" "DeliveryChannel" NOT NULL DEFAULT 'IN_APP',
    "variables" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "message_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_readiness_checklists" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "status" "ReadinessStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_readiness_checklists_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_readiness_items" (
    "id" UUID NOT NULL,
    "checklist_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "category" VARCHAR(100),
    "is_mandatory" BOOLEAN NOT NULL DEFAULT true,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "verified_by_membership_id" UUID,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_readiness_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incidents" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "reported_by_membership_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "severity" "IncidentSeverity" NOT NULL DEFAULT 'MEDIUM',
    "status" "IncidentStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "incidents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "incident_updates" (
    "id" UUID NOT NULL,
    "incident_id" UUID NOT NULL,
    "updated_by_membership_id" UUID NOT NULL,
    "update_notes" TEXT NOT NULL,
    "previous_status" "IncidentStatus",
    "new_status" "IncidentStatus" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "incident_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_status_updates" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "author_membership_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "message" TEXT NOT NULL,
    "update_type" "LiveUpdateType" NOT NULL DEFAULT 'GENERAL',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_status_updates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "judging_rubrics" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "max_score" DOUBLE PRECISION NOT NULL DEFAULT 100.0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "judging_rubrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rubric_criteria" (
    "id" UUID NOT NULL,
    "rubric_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "max_points" DOUBLE PRECISION NOT NULL,
    "weight" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rubric_criteria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "judge_assignments" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "judge_membership_id" UUID NOT NULL,
    "rubric_id" UUID,
    "track_or_category" VARCHAR(100),
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "judge_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "registration_id" UUID,
    "team_id" UUID,
    "registration_group_id" UUID,
    "title" VARCHAR(255) NOT NULL,
    "abstract" TEXT,
    "repository_url" VARCHAR(500),
    "live_demo_url" VARCHAR(500),
    "video_url" VARCHAR(500),
    "status" "SubmissionStatus" NOT NULL DEFAULT 'SUBMITTED',
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "submission_files" (
    "id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "file_id" UUID,
    "file_name" VARCHAR(255) NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_type" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submission_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scores" (
    "id" UUID NOT NULL,
    "rubric_id" UUID NOT NULL,
    "judge_assignment_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "total_score" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    "feedback" TEXT,
    "is_finalized" BOOLEAN NOT NULL DEFAULT false,
    "submitted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "scores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "score_items" (
    "id" UUID NOT NULL,
    "score_id" UUID NOT NULL,
    "rubric_criterion_id" UUID NOT NULL,
    "points_awarded" DOUBLE PRECISION NOT NULL,
    "comments" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "score_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "results" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "submission_id" UUID NOT NULL,
    "rank" INTEGER,
    "award_title" VARCHAR(100) NOT NULL,
    "prize_paise" BIGINT NOT NULL DEFAULT 0,
    "announced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificate_templates" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "layout_config" JSONB NOT NULL,
    "background_file_id" UUID,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "certificate_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificates" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "certificate_template_id" UUID NOT NULL,
    "recipient_user_id" UUID,
    "recipient_membership_id" UUID,
    "recipient_name" VARCHAR(255) NOT NULL,
    "certificate_number" VARCHAR(100) NOT NULL,
    "issue_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "file_id" UUID,
    "file_url" TEXT,
    "qr_verification_url" VARCHAR(500),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_forms" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_forms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_questions" (
    "id" UUID NOT NULL,
    "feedback_form_id" UUID NOT NULL,
    "question_text" VARCHAR(500) NOT NULL,
    "question_type" "FeedbackQuestionType" NOT NULL DEFAULT 'RATING',
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "sequence_order" INTEGER NOT NULL DEFAULT 0,
    "options" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedback_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_responses" (
    "id" UUID NOT NULL,
    "feedback_form_id" UUID NOT NULL,
    "user_id" UUID,
    "sentiment_score" DOUBLE PRECISION,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_responses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedback_answers" (
    "id" UUID NOT NULL,
    "feedback_response_id" UUID NOT NULL,
    "feedback_question_id" UUID NOT NULL,
    "answer_text" TEXT,
    "rating_value" DOUBLE PRECISION,
    "selected_options" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "feedback_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_reports" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "generated_by_membership_id" UUID,
    "summary" TEXT NOT NULL,
    "participant_count" INTEGER NOT NULL DEFAULT 0,
    "financial_summary" JSONB,
    "challenges" TEXT,
    "recommendations" TEXT,
    "status" "ReportStatus" NOT NULL DEFAULT 'DRAFT',
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_metrics" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "metric_key" VARCHAR(100) NOT NULL,
    "metric_value" DOUBLE PRECISION NOT NULL,
    "metric_type" VARCHAR(50),
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_settlements" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "settled_by_membership_id" UUID,
    "total_income_paise" BIGINT NOT NULL DEFAULT 0,
    "total_expense_paise" BIGINT NOT NULL DEFAULT 0,
    "net_balance_paise" BIGINT NOT NULL DEFAULT 0,
    "settlement_status" "SettlementStatus" NOT NULL DEFAULT 'DRAFT',
    "settled_at" TIMESTAMP(3),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "event_settlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "active_membership_id" UUID,
    "event_id" UUID,
    "title" VARCHAR(255),
    "channel_type" "ChannelType" NOT NULL DEFAULT 'WEB',
    "external_chat_id" VARCHAR(255),
    "rolling_summary" TEXT,
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "CommonStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_participants" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "user_id" UUID,
    "university_membership_id" UUID,
    "role" VARCHAR(50) NOT NULL DEFAULT 'USER',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversation_participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "reply_to_message_id" UUID,
    "external_message_id" VARCHAR(255),
    "sender_type" "MessageSenderType" NOT NULL DEFAULT 'USER',
    "sender_user_id" UUID,
    "sender_membership_id" UUID,
    "content" TEXT NOT NULL,
    "ui_payload" JSONB,
    "message_metadata" JSONB,
    "tokens_used" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_attachments" (
    "id" UUID NOT NULL,
    "message_id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "caption" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_runs" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "conversation_id" UUID,
    "actor_user_id" UUID,
    "actor_membership_id" UUID,
    "trigger_type" "AgentRunTriggerType" NOT NULL DEFAULT 'USER_MESSAGE',
    "agent_type" VARCHAR(100) NOT NULL,
    "model_name" VARCHAR(100) NOT NULL,
    "prompt_version" VARCHAR(50),
    "toolset_version" VARCHAR(50),
    "status" "AgentRunStatus" NOT NULL DEFAULT 'PENDING',
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "total_tokens" INTEGER,
    "execution_time_ms" INTEGER,
    "error_message" TEXT,
    "heartbeat_at" TIMESTAMP(3),
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_plans" (
    "id" UUID NOT NULL,
    "agent_run_id" UUID NOT NULL,
    "goal" TEXT NOT NULL,
    "plan_summary" TEXT,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_plan_steps" (
    "id" UUID NOT NULL,
    "agent_plan_id" UUID NOT NULL,
    "step_number" INTEGER NOT NULL,
    "action_type" VARCHAR(100) NOT NULL,
    "description" TEXT NOT NULL,
    "input_params" JSONB,
    "output_result" JSONB,
    "status" "StepStatus" NOT NULL DEFAULT 'PENDING',
    "executed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_plan_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_confirmations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "conversation_id" UUID NOT NULL,
    "agent_run_id" UUID NOT NULL,
    "step_id" UUID,
    "tool_name" VARCHAR(100) NOT NULL,
    "risk_tier" "RiskTier" NOT NULL,
    "summary" JSONB NOT NULL,
    "tool_payload" JSONB NOT NULL,
    "payload_hash" VARCHAR(128) NOT NULL,
    "confirmation_token" VARCHAR(255) NOT NULL,
    "status" "ConfirmationStatus" NOT NULL DEFAULT 'PENDING',
    "decided_by_membership_id" UUID,
    "decided_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_confirmations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tool_executions" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "agent_run_id" UUID NOT NULL,
    "step_id" UUID,
    "confirmation_id" UUID,
    "idempotency_key" VARCHAR(255) NOT NULL,
    "tool_name" VARCHAR(100) NOT NULL,
    "risk_tier" "RiskTier" NOT NULL DEFAULT 'T0',
    "tool_input" JSONB NOT NULL,
    "tool_output" JSONB,
    "is_success" BOOLEAN NOT NULL DEFAULT true,
    "error_code" VARCHAR(100),
    "duration_ms" INTEGER,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tool_executions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_memories" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "membership_id" UUID,
    "scope" "MemoryScope" NOT NULL DEFAULT 'USER',
    "agent_type" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100),
    "entity_id" UUID,
    "memory_key" VARCHAR(255) NOT NULL,
    "memory_value" TEXT NOT NULL,
    "confidence_score" DOUBLE PRECISION,
    "expires_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_memories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "memory_sources" (
    "id" UUID NOT NULL,
    "agent_memory_id" UUID NOT NULL,
    "source_type" VARCHAR(100) NOT NULL,
    "source_id" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "memory_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tenant_ai_quotas" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "daily_token_limit" INTEGER NOT NULL DEFAULT 1000000,
    "daily_spend_cap_paise" BIGINT NOT NULL DEFAULT 500000,
    "tokens_used_today" INTEGER NOT NULL DEFAULT 0,
    "spend_today_paise" BIGINT NOT NULL DEFAULT 0,
    "hard_stop_enabled" BOOLEAN NOT NULL DEFAULT true,
    "quota_reset_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenant_ai_quotas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_definitions" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "trigger_type" "WorkflowTriggerType" NOT NULL DEFAULT 'MANUAL',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_versions" (
    "id" UUID NOT NULL,
    "workflow_definition_id" UUID NOT NULL,
    "version_number" INTEGER NOT NULL,
    "definition_graph" JSONB NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_instances" (
    "id" UUID NOT NULL,
    "workflow_version_id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "trigger_entity_type" VARCHAR(100),
    "trigger_entity_id" UUID,
    "status" "WorkflowInstanceStatus" NOT NULL DEFAULT 'PENDING',
    "context_data" JSONB,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_instances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_steps" (
    "id" UUID NOT NULL,
    "workflow_instance_id" UUID NOT NULL,
    "step_key" VARCHAR(100) NOT NULL,
    "step_name" VARCHAR(255) NOT NULL,
    "step_type" VARCHAR(50) NOT NULL,
    "status" "StepStatus" NOT NULL DEFAULT 'PENDING',
    "input_payload" JSONB,
    "output_payload" JSONB,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "workflow_steps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "workflow_events" (
    "id" UUID NOT NULL,
    "workflow_instance_id" UUID NOT NULL,
    "event_name" VARCHAR(100) NOT NULL,
    "payload" JSONB,
    "emitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "workflow_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automations" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "event_id" UUID,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "cron_expression" VARCHAR(100),
    "trigger_config" JSONB NOT NULL,
    "action_config" JSONB NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "automations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automation_runs" (
    "id" UUID NOT NULL,
    "automation_id" UUID NOT NULL,
    "status" "AutomationRunStatus" NOT NULL DEFAULT 'SUCCESS',
    "trigger_event" VARCHAR(100),
    "execution_log" JSONB,
    "duration_ms" INTEGER,
    "executed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "automation_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "channel_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "university_id" UUID,
    "channel_type" "ChannelType" NOT NULL,
    "external_user_id" VARCHAR(255) NOT NULL,
    "handle" VARCHAR(100),
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "channel_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "university_id" UUID,
    "user_id" UUID,
    "actor_membership_id" UUID,
    "actor_type" "ActorType" NOT NULL DEFAULT 'USER',
    "agent_run_id" UUID,
    "correlation_id" VARCHAR(100),
    "action" VARCHAR(100) NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" UUID,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" VARCHAR(50),
    "user_agent" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entity_status_histories" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "entity_type" VARCHAR(100) NOT NULL,
    "entity_id" UUID NOT NULL,
    "from_status" VARCHAR(100),
    "to_status" VARCHAR(100) NOT NULL,
    "actor_type" "ActorType" NOT NULL DEFAULT 'USER',
    "actor_membership_id" UUID,
    "agent_run_id" UUID,
    "reason" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "entity_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "id" UUID NOT NULL,
    "user_id" UUID,
    "idempotency_key" VARCHAR(255) NOT NULL,
    "request_path" VARCHAR(255) NOT NULL,
    "request_params" JSONB,
    "response_status" INTEGER,
    "response_body" JSONB,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "files" (
    "id" UUID NOT NULL,
    "university_id" UUID NOT NULL,
    "file_name" VARCHAR(255) NOT NULL,
    "file_key" VARCHAR(500) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "file_size_bytes" BIGINT NOT NULL,
    "storage_provider" "StorageProvider" NOT NULL DEFAULT 'LOCAL',
    "storage_path" TEXT NOT NULL,
    "bucket_name" VARCHAR(100),
    "checksum" VARCHAR(100),
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "uploaded_by_user_id" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "file_access_grants" (
    "id" UUID NOT NULL,
    "file_id" UUID NOT NULL,
    "user_id" UUID,
    "university_membership_id" UUID,
    "permission" "FilePermission" NOT NULL DEFAULT 'READ',
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),

    CONSTRAINT "file_access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" UUID NOT NULL,
    "university_id" UUID,
    "aggregate_type" VARCHAR(100) NOT NULL,
    "aggregate_id" UUID NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "scheduled_for" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "universities_slug_key" ON "universities"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "universities_code_key" ON "universities"("code");

-- CreateIndex
CREATE INDEX "campuses_university_id_idx" ON "campuses"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "campuses_university_id_code_key" ON "campuses"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "campuses_university_id_id_key" ON "campuses"("university_id", "id");

-- CreateIndex
CREATE INDEX "departments_university_id_idx" ON "departments"("university_id");

-- CreateIndex
CREATE INDEX "departments_campus_id_idx" ON "departments"("campus_id");

-- CreateIndex
CREATE UNIQUE INDEX "departments_university_id_code_key" ON "departments"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_university_id_id_key" ON "departments"("university_id", "id");

-- CreateIndex
CREATE INDEX "academic_terms_university_id_idx" ON "academic_terms"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_university_id_code_key" ON "academic_terms"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_university_id_id_key" ON "academic_terms"("university_id", "id");

-- CreateIndex
CREATE INDEX "academic_calendars_university_id_idx" ON "academic_calendars"("university_id");

-- CreateIndex
CREATE INDEX "academic_calendars_academic_term_id_idx" ON "academic_calendars"("academic_term_id");

-- CreateIndex
CREATE UNIQUE INDEX "academic_calendars_university_id_id_key" ON "academic_calendars"("university_id", "id");

-- CreateIndex
CREATE INDEX "academic_calendar_events_university_id_idx" ON "academic_calendar_events"("university_id");

-- CreateIndex
CREATE INDEX "academic_calendar_events_academic_calendar_id_idx" ON "academic_calendar_events"("academic_calendar_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_session_token_hash_key" ON "user_sessions"("session_token_hash");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

-- CreateIndex
CREATE INDEX "user_sessions_expires_at_idx" ON "user_sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_code_hash_key" ON "verification_tokens"("code_hash");

-- CreateIndex
CREATE INDEX "verification_tokens_email_purpose_idx" ON "verification_tokens"("email", "purpose");

-- CreateIndex
CREATE INDEX "verification_tokens_user_id_idx" ON "verification_tokens"("user_id");

-- CreateIndex
CREATE INDEX "university_memberships_university_id_idx" ON "university_memberships"("university_id");

-- CreateIndex
CREATE INDEX "university_memberships_user_id_idx" ON "university_memberships"("user_id");

-- CreateIndex
CREATE INDEX "university_memberships_campus_id_idx" ON "university_memberships"("campus_id");

-- CreateIndex
CREATE INDEX "university_memberships_department_id_idx" ON "university_memberships"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "university_memberships_university_id_user_id_key" ON "university_memberships"("university_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "university_memberships_university_id_id_key" ON "university_memberships"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "user_invitations_token_key" ON "user_invitations"("token");

-- CreateIndex
CREATE INDEX "user_invitations_university_id_idx" ON "user_invitations"("university_id");

-- CreateIndex
CREATE INDEX "user_invitations_email_idx" ON "user_invitations"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_profiles_user_id_key" ON "user_profiles"("user_id");

-- CreateIndex
CREATE INDEX "roles_university_id_idx" ON "roles"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_university_id_code_key" ON "roles"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");

-- CreateIndex
CREATE INDEX "role_permissions_role_id_idx" ON "role_permissions"("role_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");

-- CreateIndex
CREATE INDEX "membership_roles_university_membership_id_idx" ON "membership_roles"("university_membership_id");

-- CreateIndex
CREATE INDEX "membership_roles_role_id_idx" ON "membership_roles"("role_id");

-- CreateIndex
CREATE UNIQUE INDEX "membership_roles_university_membership_id_role_id_scope_key" ON "membership_roles"("university_membership_id", "role_id", "scope");

-- CreateIndex
CREATE INDEX "clubs_university_id_idx" ON "clubs"("university_id");

-- CreateIndex
CREATE INDEX "clubs_campus_id_idx" ON "clubs"("campus_id");

-- CreateIndex
CREATE INDEX "clubs_department_id_idx" ON "clubs"("department_id");

-- CreateIndex
CREATE UNIQUE INDEX "clubs_university_id_slug_key" ON "clubs"("university_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "clubs_university_id_id_key" ON "clubs"("university_id", "id");

-- CreateIndex
CREATE INDEX "club_memberships_club_id_idx" ON "club_memberships"("club_id");

-- CreateIndex
CREATE INDEX "club_memberships_university_membership_id_idx" ON "club_memberships"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "club_memberships_club_id_university_membership_id_key" ON "club_memberships"("club_id", "university_membership_id");

-- CreateIndex
CREATE INDEX "committees_university_id_idx" ON "committees"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "committees_university_id_id_key" ON "committees"("university_id", "id");

-- CreateIndex
CREATE INDEX "committee_memberships_committee_id_idx" ON "committee_memberships"("committee_id");

-- CreateIndex
CREATE INDEX "committee_memberships_university_membership_id_idx" ON "committee_memberships"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "committee_memberships_committee_id_university_membership_id_key" ON "committee_memberships"("committee_id", "university_membership_id");

-- CreateIndex
CREATE INDEX "event_categories_university_id_idx" ON "event_categories"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_categories_university_id_code_key" ON "event_categories"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "event_categories_university_id_id_key" ON "event_categories"("university_id", "id");

-- CreateIndex
CREATE INDEX "events_university_id_idx" ON "events"("university_id");

-- CreateIndex
CREATE INDEX "events_campus_id_idx" ON "events"("campus_id");

-- CreateIndex
CREATE INDEX "events_department_id_idx" ON "events"("department_id");

-- CreateIndex
CREATE INDEX "events_club_id_idx" ON "events"("club_id");

-- CreateIndex
CREATE INDEX "events_category_id_idx" ON "events"("category_id");

-- CreateIndex
CREATE INDEX "events_start_time_end_time_idx" ON "events"("start_time", "end_time");

-- CreateIndex
CREATE UNIQUE INDEX "events_university_id_slug_key" ON "events"("university_id", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "events_university_id_id_key" ON "events"("university_id", "id");

-- CreateIndex
CREATE INDEX "event_proposals_university_id_idx" ON "event_proposals"("university_id");

-- CreateIndex
CREATE INDEX "event_proposals_event_id_idx" ON "event_proposals"("event_id");

-- CreateIndex
CREATE INDEX "event_proposals_proposed_by_membership_id_idx" ON "event_proposals"("proposed_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_proposals_university_id_id_key" ON "event_proposals"("university_id", "id");

-- CreateIndex
CREATE INDEX "proposal_versions_event_proposal_id_idx" ON "proposal_versions"("event_proposal_id");

-- CreateIndex
CREATE UNIQUE INDEX "proposal_versions_event_proposal_id_version_number_key" ON "proposal_versions"("event_proposal_id", "version_number");

-- CreateIndex
CREATE INDEX "proposal_comments_event_proposal_id_idx" ON "proposal_comments"("event_proposal_id");

-- CreateIndex
CREATE INDEX "proposal_comments_author_membership_id_idx" ON "proposal_comments"("author_membership_id");

-- CreateIndex
CREATE INDEX "event_schedule_items_university_id_idx" ON "event_schedule_items"("university_id");

-- CreateIndex
CREATE INDEX "event_schedule_items_event_id_idx" ON "event_schedule_items"("event_id");

-- CreateIndex
CREATE INDEX "event_sessions_university_id_idx" ON "event_sessions"("university_id");

-- CreateIndex
CREATE INDEX "event_sessions_event_id_idx" ON "event_sessions"("event_id");

-- CreateIndex
CREATE INDEX "event_dependencies_university_id_idx" ON "event_dependencies"("university_id");

-- CreateIndex
CREATE INDEX "event_dependencies_event_id_idx" ON "event_dependencies"("event_id");

-- CreateIndex
CREATE INDEX "event_dependencies_depends_on_event_id_idx" ON "event_dependencies"("depends_on_event_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_dependencies_event_id_depends_on_event_id_key" ON "event_dependencies"("event_id", "depends_on_event_id");

-- CreateIndex
CREATE INDEX "event_documents_university_id_idx" ON "event_documents"("university_id");

-- CreateIndex
CREATE INDEX "event_documents_event_id_idx" ON "event_documents"("event_id");

-- CreateIndex
CREATE INDEX "event_documents_file_id_idx" ON "event_documents"("file_id");

-- CreateIndex
CREATE INDEX "event_tags_university_id_idx" ON "event_tags"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_tags_university_id_slug_key" ON "event_tags"("university_id", "slug");

-- CreateIndex
CREATE INDEX "event_tag_assignments_event_id_idx" ON "event_tag_assignments"("event_id");

-- CreateIndex
CREATE INDEX "event_tag_assignments_event_tag_id_idx" ON "event_tag_assignments"("event_tag_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_tag_assignments_event_id_event_tag_id_key" ON "event_tag_assignments"("event_id", "event_tag_id");

-- CreateIndex
CREATE INDEX "approval_policies_university_id_idx" ON "approval_policies"("university_id");

-- CreateIndex
CREATE INDEX "approval_policies_subject_type_idx" ON "approval_policies"("subject_type");

-- CreateIndex
CREATE UNIQUE INDEX "approval_policies_university_id_id_key" ON "approval_policies"("university_id", "id");

-- CreateIndex
CREATE INDEX "approval_policy_steps_approval_policy_id_idx" ON "approval_policy_steps"("approval_policy_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_policy_steps_approval_policy_id_step_order_key" ON "approval_policy_steps"("approval_policy_id", "step_order");

-- CreateIndex
CREATE INDEX "approval_subjects_university_id_idx" ON "approval_subjects"("university_id");

-- CreateIndex
CREATE INDEX "approval_subjects_event_id_idx" ON "approval_subjects"("event_id");

-- CreateIndex
CREATE INDEX "approval_subjects_event_proposal_id_idx" ON "approval_subjects"("event_proposal_id");

-- CreateIndex
CREATE INDEX "approval_subjects_expense_request_id_idx" ON "approval_subjects"("expense_request_id");

-- CreateIndex
CREATE INDEX "approval_subjects_venue_booking_id_idx" ON "approval_subjects"("venue_booking_id");

-- CreateIndex
CREATE INDEX "approval_subjects_resource_booking_id_idx" ON "approval_subjects"("resource_booking_id");

-- CreateIndex
CREATE INDEX "approval_subjects_budget_revision_id_idx" ON "approval_subjects"("budget_revision_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_subjects_university_id_id_key" ON "approval_subjects"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_requests_approval_subject_id_key" ON "approval_requests"("approval_subject_id");

-- CreateIndex
CREATE INDEX "approval_requests_university_id_idx" ON "approval_requests"("university_id");

-- CreateIndex
CREATE INDEX "approval_requests_approval_policy_id_idx" ON "approval_requests"("approval_policy_id");

-- CreateIndex
CREATE INDEX "approval_requests_requested_by_membership_id_idx" ON "approval_requests"("requested_by_membership_id");

-- CreateIndex
CREATE INDEX "approval_requests_status_idx" ON "approval_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "approval_requests_university_id_approval_subject_id_key" ON "approval_requests"("university_id", "approval_subject_id");

-- CreateIndex
CREATE INDEX "approval_request_steps_approval_request_id_idx" ON "approval_request_steps"("approval_request_id");

-- CreateIndex
CREATE INDEX "approval_request_steps_assigned_membership_id_idx" ON "approval_request_steps"("assigned_membership_id");

-- CreateIndex
CREATE INDEX "approval_request_steps_assigned_role_id_idx" ON "approval_request_steps"("assigned_role_id");

-- CreateIndex
CREATE UNIQUE INDEX "approval_request_steps_approval_request_id_step_order_key" ON "approval_request_steps"("approval_request_id", "step_order");

-- CreateIndex
CREATE INDEX "approval_decisions_approval_request_step_id_idx" ON "approval_decisions"("approval_request_step_id");

-- CreateIndex
CREATE INDEX "approval_decisions_decided_by_membership_id_idx" ON "approval_decisions"("decided_by_membership_id");

-- CreateIndex
CREATE INDEX "approval_delegations_university_id_idx" ON "approval_delegations"("university_id");

-- CreateIndex
CREATE INDEX "approval_delegations_delegator_membership_id_idx" ON "approval_delegations"("delegator_membership_id");

-- CreateIndex
CREATE INDEX "approval_delegations_delegatee_membership_id_idx" ON "approval_delegations"("delegatee_membership_id");

-- CreateIndex
CREATE INDEX "teams_university_id_idx" ON "teams"("university_id");

-- CreateIndex
CREATE INDEX "teams_event_id_idx" ON "teams"("event_id");

-- CreateIndex
CREATE INDEX "teams_team_lead_membership_id_idx" ON "teams"("team_lead_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "teams_event_id_name_key" ON "teams"("event_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "teams_university_id_id_key" ON "teams"("university_id", "id");

-- CreateIndex
CREATE INDEX "team_members_team_id_idx" ON "team_members"("team_id");

-- CreateIndex
CREATE INDEX "team_members_university_membership_id_idx" ON "team_members"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_members_team_id_university_membership_id_key" ON "team_members"("team_id", "university_membership_id");

-- CreateIndex
CREATE INDEX "tasks_university_id_idx" ON "tasks"("university_id");

-- CreateIndex
CREATE INDEX "tasks_event_id_idx" ON "tasks"("event_id");

-- CreateIndex
CREATE INDEX "tasks_team_id_idx" ON "tasks"("team_id");

-- CreateIndex
CREATE INDEX "tasks_status_idx" ON "tasks"("status");

-- CreateIndex
CREATE INDEX "tasks_priority_idx" ON "tasks"("priority");

-- CreateIndex
CREATE UNIQUE INDEX "tasks_university_id_id_key" ON "tasks"("university_id", "id");

-- CreateIndex
CREATE INDEX "task_assignments_task_id_idx" ON "task_assignments"("task_id");

-- CreateIndex
CREATE INDEX "task_assignments_university_membership_id_idx" ON "task_assignments"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_assignments_task_id_university_membership_id_key" ON "task_assignments"("task_id", "university_membership_id");

-- CreateIndex
CREATE INDEX "task_comments_task_id_idx" ON "task_comments"("task_id");

-- CreateIndex
CREATE INDEX "task_comments_author_membership_id_idx" ON "task_comments"("author_membership_id");

-- CreateIndex
CREATE INDEX "task_dependencies_task_id_idx" ON "task_dependencies"("task_id");

-- CreateIndex
CREATE INDEX "task_dependencies_depends_on_task_id_idx" ON "task_dependencies"("depends_on_task_id");

-- CreateIndex
CREATE UNIQUE INDEX "task_dependencies_task_id_depends_on_task_id_key" ON "task_dependencies"("task_id", "depends_on_task_id");

-- CreateIndex
CREATE INDEX "task_checklists_task_id_idx" ON "task_checklists"("task_id");

-- CreateIndex
CREATE INDEX "budgets_university_id_idx" ON "budgets"("university_id");

-- CreateIndex
CREATE INDEX "budgets_event_id_idx" ON "budgets"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "budgets_university_id_id_key" ON "budgets"("university_id", "id");

-- CreateIndex
CREATE INDEX "budget_items_budget_id_idx" ON "budget_items"("budget_id");

-- CreateIndex
CREATE INDEX "budget_revisions_budget_id_idx" ON "budget_revisions"("budget_id");

-- CreateIndex
CREATE UNIQUE INDEX "budget_revisions_budget_id_revision_number_key" ON "budget_revisions"("budget_id", "revision_number");

-- CreateIndex
CREATE INDEX "expense_requests_university_id_idx" ON "expense_requests"("university_id");

-- CreateIndex
CREATE INDEX "expense_requests_event_id_idx" ON "expense_requests"("event_id");

-- CreateIndex
CREATE INDEX "expense_requests_budget_item_id_idx" ON "expense_requests"("budget_item_id");

-- CreateIndex
CREATE INDEX "expense_requests_requested_by_membership_id_idx" ON "expense_requests"("requested_by_membership_id");

-- CreateIndex
CREATE INDEX "expense_requests_status_idx" ON "expense_requests"("status");

-- CreateIndex
CREATE UNIQUE INDEX "expense_requests_university_id_id_key" ON "expense_requests"("university_id", "id");

-- CreateIndex
CREATE INDEX "expenses_university_id_idx" ON "expenses"("university_id");

-- CreateIndex
CREATE INDEX "expenses_event_id_idx" ON "expenses"("event_id");

-- CreateIndex
CREATE INDEX "expenses_expense_request_id_idx" ON "expenses"("expense_request_id");

-- CreateIndex
CREATE INDEX "expenses_budget_item_id_idx" ON "expenses"("budget_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "expenses_university_id_id_key" ON "expenses"("university_id", "id");

-- CreateIndex
CREATE INDEX "expense_receipts_expense_id_idx" ON "expense_receipts"("expense_id");

-- CreateIndex
CREATE INDEX "expense_receipts_file_id_idx" ON "expense_receipts"("file_id");

-- CreateIndex
CREATE INDEX "sponsors_university_id_idx" ON "sponsors"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsors_university_id_id_key" ON "sponsors"("university_id", "id");

-- CreateIndex
CREATE INDEX "sponsorship_packages_university_id_idx" ON "sponsorship_packages"("university_id");

-- CreateIndex
CREATE INDEX "sponsorship_packages_event_id_idx" ON "sponsorship_packages"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsorship_packages_university_id_id_key" ON "sponsorship_packages"("university_id", "id");

-- CreateIndex
CREATE INDEX "sponsorships_university_id_idx" ON "sponsorships"("university_id");

-- CreateIndex
CREATE INDEX "sponsorships_event_id_idx" ON "sponsorships"("event_id");

-- CreateIndex
CREATE INDEX "sponsorships_sponsor_id_idx" ON "sponsorships"("sponsor_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsorships_event_id_sponsor_id_key" ON "sponsorships"("event_id", "sponsor_id");

-- CreateIndex
CREATE INDEX "financial_transactions_university_id_idx" ON "financial_transactions"("university_id");

-- CreateIndex
CREATE INDEX "financial_transactions_event_id_idx" ON "financial_transactions"("event_id");

-- CreateIndex
CREATE INDEX "financial_transactions_transaction_type_idx" ON "financial_transactions"("transaction_type");

-- CreateIndex
CREATE INDEX "financial_transactions_source_type_source_id_idx" ON "financial_transactions"("source_type", "source_id");

-- CreateIndex
CREATE INDEX "venues_university_id_idx" ON "venues"("university_id");

-- CreateIndex
CREATE INDEX "venues_campus_id_idx" ON "venues"("campus_id");

-- CreateIndex
CREATE UNIQUE INDEX "venues_campus_id_code_key" ON "venues"("campus_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "venues_university_id_id_key" ON "venues"("university_id", "id");

-- CreateIndex
CREATE INDEX "venue_bookings_university_id_idx" ON "venue_bookings"("university_id");

-- CreateIndex
CREATE INDEX "venue_bookings_event_id_idx" ON "venue_bookings"("event_id");

-- CreateIndex
CREATE INDEX "venue_bookings_venue_id_idx" ON "venue_bookings"("venue_id");

-- CreateIndex
CREATE INDEX "venue_bookings_venue_id_start_time_end_time_idx" ON "venue_bookings"("venue_id", "start_time", "end_time");

-- CreateIndex
CREATE UNIQUE INDEX "venue_bookings_university_id_id_key" ON "venue_bookings"("university_id", "id");

-- CreateIndex
CREATE INDEX "resource_categories_university_id_idx" ON "resource_categories"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "resource_categories_university_id_code_key" ON "resource_categories"("university_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "resource_categories_university_id_id_key" ON "resource_categories"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "resources_asset_tag_key" ON "resources"("asset_tag");

-- CreateIndex
CREATE INDEX "resources_university_id_idx" ON "resources"("university_id");

-- CreateIndex
CREATE INDEX "resources_campus_id_idx" ON "resources"("campus_id");

-- CreateIndex
CREATE INDEX "resources_category_id_idx" ON "resources"("category_id");

-- CreateIndex
CREATE UNIQUE INDEX "resources_university_id_id_key" ON "resources"("university_id", "id");

-- CreateIndex
CREATE INDEX "resource_bookings_university_id_idx" ON "resource_bookings"("university_id");

-- CreateIndex
CREATE INDEX "resource_bookings_event_id_idx" ON "resource_bookings"("event_id");

-- CreateIndex
CREATE INDEX "resource_bookings_resource_id_idx" ON "resource_bookings"("resource_id");

-- CreateIndex
CREATE INDEX "resource_bookings_resource_id_start_time_end_time_idx" ON "resource_bookings"("resource_id", "start_time", "end_time");

-- CreateIndex
CREATE UNIQUE INDEX "resource_bookings_university_id_id_key" ON "resource_bookings"("university_id", "id");

-- CreateIndex
CREATE INDEX "resource_inventory_movements_resource_id_idx" ON "resource_inventory_movements"("resource_id");

-- CreateIndex
CREATE INDEX "resource_inventory_movements_handled_by_membership_id_idx" ON "resource_inventory_movements"("handled_by_membership_id");

-- CreateIndex
CREATE INDEX "registration_forms_university_id_idx" ON "registration_forms"("university_id");

-- CreateIndex
CREATE INDEX "registration_forms_event_id_idx" ON "registration_forms"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_forms_university_id_id_key" ON "registration_forms"("university_id", "id");

-- CreateIndex
CREATE INDEX "registration_questions_registration_form_id_idx" ON "registration_questions"("registration_form_id");

-- CreateIndex
CREATE INDEX "registration_options_registration_question_id_idx" ON "registration_options"("registration_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "registrations_registration_number_key" ON "registrations"("registration_number");

-- CreateIndex
CREATE INDEX "registrations_university_id_idx" ON "registrations"("university_id");

-- CreateIndex
CREATE INDEX "registrations_event_id_idx" ON "registrations"("event_id");

-- CreateIndex
CREATE INDEX "registrations_user_id_idx" ON "registrations"("user_id");

-- CreateIndex
CREATE INDEX "registrations_university_membership_id_idx" ON "registrations"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "registrations_university_id_id_key" ON "registrations"("university_id", "id");

-- CreateIndex
CREATE INDEX "registration_answers_registration_id_idx" ON "registration_answers"("registration_id");

-- CreateIndex
CREATE INDEX "registration_answers_registration_question_id_idx" ON "registration_answers"("registration_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_answers_registration_id_registration_question__key" ON "registration_answers"("registration_id", "registration_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_ticket_code_key" ON "tickets"("ticket_code");

-- CreateIndex
CREATE INDEX "tickets_registration_id_idx" ON "tickets"("registration_id");

-- CreateIndex
CREATE INDEX "waitlist_entries_university_id_idx" ON "waitlist_entries"("university_id");

-- CreateIndex
CREATE INDEX "waitlist_entries_event_id_idx" ON "waitlist_entries"("event_id");

-- CreateIndex
CREATE INDEX "waitlist_entries_user_id_idx" ON "waitlist_entries"("user_id");

-- CreateIndex
CREATE INDEX "attendance_records_university_id_idx" ON "attendance_records"("university_id");

-- CreateIndex
CREATE INDEX "attendance_records_event_id_idx" ON "attendance_records"("event_id");

-- CreateIndex
CREATE INDEX "attendance_records_registration_id_idx" ON "attendance_records"("registration_id");

-- CreateIndex
CREATE INDEX "attendance_records_ticket_id_idx" ON "attendance_records"("ticket_id");

-- CreateIndex
CREATE INDEX "attendance_records_participant_user_id_idx" ON "attendance_records"("participant_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_groups_join_code_key" ON "registration_groups"("join_code");

-- CreateIndex
CREATE INDEX "registration_groups_university_id_idx" ON "registration_groups"("university_id");

-- CreateIndex
CREATE INDEX "registration_groups_event_id_idx" ON "registration_groups"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_groups_university_id_id_key" ON "registration_groups"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "registration_group_members_registration_id_key" ON "registration_group_members"("registration_id");

-- CreateIndex
CREATE INDEX "registration_group_members_registration_group_id_idx" ON "registration_group_members"("registration_group_id");

-- CreateIndex
CREATE INDEX "announcements_university_id_idx" ON "announcements"("university_id");

-- CreateIndex
CREATE INDEX "announcements_event_id_idx" ON "announcements"("event_id");

-- CreateIndex
CREATE INDEX "announcements_target_audience_idx" ON "announcements"("target_audience");

-- CreateIndex
CREATE INDEX "announcement_deliveries_announcement_id_idx" ON "announcement_deliveries"("announcement_id");

-- CreateIndex
CREATE INDEX "announcement_deliveries_recipient_user_id_idx" ON "announcement_deliveries"("recipient_user_id");

-- CreateIndex
CREATE INDEX "announcement_deliveries_channel_status_idx" ON "announcement_deliveries"("channel", "status");

-- CreateIndex
CREATE INDEX "notifications_user_id_idx" ON "notifications"("user_id");

-- CreateIndex
CREATE INDEX "notifications_is_read_idx" ON "notifications"("is_read");

-- CreateIndex
CREATE INDEX "notification_preferences_user_id_idx" ON "notification_preferences"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "notification_preferences_user_id_channel_key" ON "notification_preferences"("user_id", "channel");

-- CreateIndex
CREATE INDEX "message_templates_university_id_idx" ON "message_templates"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_university_id_template_key_key" ON "message_templates"("university_id", "template_key");

-- CreateIndex
CREATE UNIQUE INDEX "message_templates_university_id_id_key" ON "message_templates"("university_id", "id");

-- CreateIndex
CREATE INDEX "event_readiness_checklists_university_id_idx" ON "event_readiness_checklists"("university_id");

-- CreateIndex
CREATE INDEX "event_readiness_checklists_event_id_idx" ON "event_readiness_checklists"("event_id");

-- CreateIndex
CREATE INDEX "event_readiness_items_checklist_id_idx" ON "event_readiness_items"("checklist_id");

-- CreateIndex
CREATE INDEX "event_readiness_items_verified_by_membership_id_idx" ON "event_readiness_items"("verified_by_membership_id");

-- CreateIndex
CREATE INDEX "incidents_university_id_idx" ON "incidents"("university_id");

-- CreateIndex
CREATE INDEX "incidents_event_id_idx" ON "incidents"("event_id");

-- CreateIndex
CREATE INDEX "incidents_reported_by_membership_id_idx" ON "incidents"("reported_by_membership_id");

-- CreateIndex
CREATE INDEX "incidents_severity_idx" ON "incidents"("severity");

-- CreateIndex
CREATE INDEX "incidents_status_idx" ON "incidents"("status");

-- CreateIndex
CREATE INDEX "incident_updates_incident_id_idx" ON "incident_updates"("incident_id");

-- CreateIndex
CREATE INDEX "incident_updates_updated_by_membership_id_idx" ON "incident_updates"("updated_by_membership_id");

-- CreateIndex
CREATE INDEX "event_status_updates_university_id_idx" ON "event_status_updates"("university_id");

-- CreateIndex
CREATE INDEX "event_status_updates_event_id_idx" ON "event_status_updates"("event_id");

-- CreateIndex
CREATE INDEX "event_status_updates_created_at_idx" ON "event_status_updates"("created_at");

-- CreateIndex
CREATE INDEX "judging_rubrics_university_id_idx" ON "judging_rubrics"("university_id");

-- CreateIndex
CREATE INDEX "judging_rubrics_event_id_idx" ON "judging_rubrics"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "judging_rubrics_university_id_id_key" ON "judging_rubrics"("university_id", "id");

-- CreateIndex
CREATE INDEX "rubric_criteria_rubric_id_idx" ON "rubric_criteria"("rubric_id");

-- CreateIndex
CREATE INDEX "judge_assignments_university_id_idx" ON "judge_assignments"("university_id");

-- CreateIndex
CREATE INDEX "judge_assignments_event_id_idx" ON "judge_assignments"("event_id");

-- CreateIndex
CREATE INDEX "judge_assignments_judge_membership_id_idx" ON "judge_assignments"("judge_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "judge_assignments_event_id_judge_membership_id_key" ON "judge_assignments"("event_id", "judge_membership_id");

-- CreateIndex
CREATE INDEX "submissions_university_id_idx" ON "submissions"("university_id");

-- CreateIndex
CREATE INDEX "submissions_event_id_idx" ON "submissions"("event_id");

-- CreateIndex
CREATE INDEX "submissions_registration_id_idx" ON "submissions"("registration_id");

-- CreateIndex
CREATE INDEX "submissions_team_id_idx" ON "submissions"("team_id");

-- CreateIndex
CREATE INDEX "submissions_registration_group_id_idx" ON "submissions"("registration_group_id");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_university_id_id_key" ON "submissions"("university_id", "id");

-- CreateIndex
CREATE INDEX "submission_files_submission_id_idx" ON "submission_files"("submission_id");

-- CreateIndex
CREATE INDEX "submission_files_file_id_idx" ON "submission_files"("file_id");

-- CreateIndex
CREATE INDEX "scores_rubric_id_idx" ON "scores"("rubric_id");

-- CreateIndex
CREATE INDEX "scores_judge_assignment_id_idx" ON "scores"("judge_assignment_id");

-- CreateIndex
CREATE INDEX "scores_submission_id_idx" ON "scores"("submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "scores_judge_assignment_id_submission_id_key" ON "scores"("judge_assignment_id", "submission_id");

-- CreateIndex
CREATE INDEX "score_items_score_id_idx" ON "score_items"("score_id");

-- CreateIndex
CREATE INDEX "score_items_rubric_criterion_id_idx" ON "score_items"("rubric_criterion_id");

-- CreateIndex
CREATE UNIQUE INDEX "score_items_score_id_rubric_criterion_id_key" ON "score_items"("score_id", "rubric_criterion_id");

-- CreateIndex
CREATE INDEX "results_university_id_idx" ON "results"("university_id");

-- CreateIndex
CREATE INDEX "results_event_id_idx" ON "results"("event_id");

-- CreateIndex
CREATE INDEX "results_submission_id_idx" ON "results"("submission_id");

-- CreateIndex
CREATE INDEX "certificate_templates_university_id_idx" ON "certificate_templates"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "certificate_templates_university_id_id_key" ON "certificate_templates"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "certificates_certificate_number_key" ON "certificates"("certificate_number");

-- CreateIndex
CREATE INDEX "certificates_university_id_idx" ON "certificates"("university_id");

-- CreateIndex
CREATE INDEX "certificates_event_id_idx" ON "certificates"("event_id");

-- CreateIndex
CREATE INDEX "certificates_certificate_template_id_idx" ON "certificates"("certificate_template_id");

-- CreateIndex
CREATE INDEX "certificates_recipient_user_id_idx" ON "certificates"("recipient_user_id");

-- CreateIndex
CREATE INDEX "certificates_recipient_membership_id_idx" ON "certificates"("recipient_membership_id");

-- CreateIndex
CREATE INDEX "feedback_forms_university_id_idx" ON "feedback_forms"("university_id");

-- CreateIndex
CREATE INDEX "feedback_forms_event_id_idx" ON "feedback_forms"("event_id");

-- CreateIndex
CREATE INDEX "feedback_questions_feedback_form_id_idx" ON "feedback_questions"("feedback_form_id");

-- CreateIndex
CREATE INDEX "feedback_responses_feedback_form_id_idx" ON "feedback_responses"("feedback_form_id");

-- CreateIndex
CREATE INDEX "feedback_responses_user_id_idx" ON "feedback_responses"("user_id");

-- CreateIndex
CREATE INDEX "feedback_answers_feedback_response_id_idx" ON "feedback_answers"("feedback_response_id");

-- CreateIndex
CREATE INDEX "feedback_answers_feedback_question_id_idx" ON "feedback_answers"("feedback_question_id");

-- CreateIndex
CREATE UNIQUE INDEX "feedback_answers_feedback_response_id_feedback_question_id_key" ON "feedback_answers"("feedback_response_id", "feedback_question_id");

-- CreateIndex
CREATE INDEX "event_reports_university_id_idx" ON "event_reports"("university_id");

-- CreateIndex
CREATE INDEX "event_reports_event_id_idx" ON "event_reports"("event_id");

-- CreateIndex
CREATE INDEX "event_reports_generated_by_membership_id_idx" ON "event_reports"("generated_by_membership_id");

-- CreateIndex
CREATE INDEX "event_metrics_university_id_idx" ON "event_metrics"("university_id");

-- CreateIndex
CREATE INDEX "event_metrics_event_id_idx" ON "event_metrics"("event_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_metrics_event_id_metric_key_key" ON "event_metrics"("event_id", "metric_key");

-- CreateIndex
CREATE UNIQUE INDEX "event_settlements_event_id_key" ON "event_settlements"("event_id");

-- CreateIndex
CREATE INDEX "event_settlements_university_id_idx" ON "event_settlements"("university_id");

-- CreateIndex
CREATE INDEX "event_settlements_settled_by_membership_id_idx" ON "event_settlements"("settled_by_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "event_settlements_university_id_event_id_key" ON "event_settlements"("university_id", "event_id");

-- CreateIndex
CREATE INDEX "conversations_university_id_idx" ON "conversations"("university_id");

-- CreateIndex
CREATE INDEX "conversations_active_membership_id_idx" ON "conversations"("active_membership_id");

-- CreateIndex
CREATE INDEX "conversations_event_id_idx" ON "conversations"("event_id");

-- CreateIndex
CREATE INDEX "conversations_last_message_at_idx" ON "conversations"("last_message_at");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_university_id_id_key" ON "conversations"("university_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_channel_type_external_chat_id_key" ON "conversations"("channel_type", "external_chat_id");

-- CreateIndex
CREATE INDEX "conversation_participants_conversation_id_idx" ON "conversation_participants"("conversation_id");

-- CreateIndex
CREATE INDEX "conversation_participants_user_id_idx" ON "conversation_participants"("user_id");

-- CreateIndex
CREATE INDEX "conversation_participants_university_membership_id_idx" ON "conversation_participants"("university_membership_id");

-- CreateIndex
CREATE UNIQUE INDEX "conversation_participants_conversation_id_user_id_key" ON "conversation_participants"("conversation_id", "user_id");

-- CreateIndex
CREATE INDEX "messages_conversation_id_created_at_idx" ON "messages"("conversation_id", "created_at");

-- CreateIndex
CREATE INDEX "messages_sender_user_id_idx" ON "messages"("sender_user_id");

-- CreateIndex
CREATE INDEX "messages_sender_membership_id_idx" ON "messages"("sender_membership_id");

-- CreateIndex
CREATE INDEX "messages_reply_to_message_id_idx" ON "messages"("reply_to_message_id");

-- CreateIndex
CREATE INDEX "message_attachments_message_id_idx" ON "message_attachments"("message_id");

-- CreateIndex
CREATE INDEX "message_attachments_file_id_idx" ON "message_attachments"("file_id");

-- CreateIndex
CREATE UNIQUE INDEX "message_attachments_message_id_file_id_key" ON "message_attachments"("message_id", "file_id");

-- CreateIndex
CREATE INDEX "agent_runs_university_id_idx" ON "agent_runs"("university_id");

-- CreateIndex
CREATE INDEX "agent_runs_conversation_id_idx" ON "agent_runs"("conversation_id");

-- CreateIndex
CREATE INDEX "agent_runs_actor_membership_id_idx" ON "agent_runs"("actor_membership_id");

-- CreateIndex
CREATE INDEX "agent_runs_agent_type_idx" ON "agent_runs"("agent_type");

-- CreateIndex
CREATE INDEX "agent_runs_status_idx" ON "agent_runs"("status");

-- CreateIndex
CREATE UNIQUE INDEX "agent_runs_university_id_id_key" ON "agent_runs"("university_id", "id");

-- CreateIndex
CREATE INDEX "agent_plans_agent_run_id_idx" ON "agent_plans"("agent_run_id");

-- CreateIndex
CREATE INDEX "agent_plan_steps_agent_plan_id_idx" ON "agent_plan_steps"("agent_plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_plan_steps_agent_plan_id_step_number_key" ON "agent_plan_steps"("agent_plan_id", "step_number");

-- CreateIndex
CREATE UNIQUE INDEX "agent_confirmations_confirmation_token_key" ON "agent_confirmations"("confirmation_token");

-- CreateIndex
CREATE INDEX "agent_confirmations_university_id_idx" ON "agent_confirmations"("university_id");

-- CreateIndex
CREATE INDEX "agent_confirmations_conversation_id_idx" ON "agent_confirmations"("conversation_id");

-- CreateIndex
CREATE INDEX "agent_confirmations_agent_run_id_idx" ON "agent_confirmations"("agent_run_id");

-- CreateIndex
CREATE INDEX "agent_confirmations_status_expires_at_idx" ON "agent_confirmations"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "tool_executions_idempotency_key_key" ON "tool_executions"("idempotency_key");

-- CreateIndex
CREATE INDEX "tool_executions_university_id_idx" ON "tool_executions"("university_id");

-- CreateIndex
CREATE INDEX "tool_executions_agent_run_id_idx" ON "tool_executions"("agent_run_id");

-- CreateIndex
CREATE INDEX "tool_executions_step_id_idx" ON "tool_executions"("step_id");

-- CreateIndex
CREATE INDEX "tool_executions_tool_name_idx" ON "tool_executions"("tool_name");

-- CreateIndex
CREATE INDEX "agent_memories_university_id_idx" ON "agent_memories"("university_id");

-- CreateIndex
CREATE INDEX "agent_memories_membership_id_idx" ON "agent_memories"("membership_id");

-- CreateIndex
CREATE INDEX "agent_memories_agent_type_idx" ON "agent_memories"("agent_type");

-- CreateIndex
CREATE INDEX "agent_memories_entity_type_entity_id_idx" ON "agent_memories"("entity_type", "entity_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_memories_university_id_scope_membership_id_agent_type_key" ON "agent_memories"("university_id", "scope", "membership_id", "agent_type", "memory_key");

-- CreateIndex
CREATE INDEX "memory_sources_agent_memory_id_idx" ON "memory_sources"("agent_memory_id");

-- CreateIndex
CREATE UNIQUE INDEX "tenant_ai_quotas_university_id_key" ON "tenant_ai_quotas"("university_id");

-- CreateIndex
CREATE INDEX "workflow_definitions_university_id_idx" ON "workflow_definitions"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_definitions_university_id_code_key" ON "workflow_definitions"("university_id", "code");

-- CreateIndex
CREATE INDEX "workflow_versions_workflow_definition_id_idx" ON "workflow_versions"("workflow_definition_id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_versions_workflow_definition_id_version_number_key" ON "workflow_versions"("workflow_definition_id", "version_number");

-- CreateIndex
CREATE INDEX "workflow_instances_university_id_idx" ON "workflow_instances"("university_id");

-- CreateIndex
CREATE INDEX "workflow_instances_workflow_version_id_idx" ON "workflow_instances"("workflow_version_id");

-- CreateIndex
CREATE INDEX "workflow_instances_status_idx" ON "workflow_instances"("status");

-- CreateIndex
CREATE INDEX "workflow_instances_trigger_entity_type_trigger_entity_id_idx" ON "workflow_instances"("trigger_entity_type", "trigger_entity_id");

-- CreateIndex
CREATE INDEX "workflow_steps_workflow_instance_id_idx" ON "workflow_steps"("workflow_instance_id");

-- CreateIndex
CREATE UNIQUE INDEX "workflow_steps_workflow_instance_id_step_key_key" ON "workflow_steps"("workflow_instance_id", "step_key");

-- CreateIndex
CREATE INDEX "workflow_events_workflow_instance_id_idx" ON "workflow_events"("workflow_instance_id");

-- CreateIndex
CREATE INDEX "automations_university_id_idx" ON "automations"("university_id");

-- CreateIndex
CREATE INDEX "automations_event_id_idx" ON "automations"("event_id");

-- CreateIndex
CREATE INDEX "automation_runs_automation_id_idx" ON "automation_runs"("automation_id");

-- CreateIndex
CREATE INDEX "channel_identities_user_id_idx" ON "channel_identities"("user_id");

-- CreateIndex
CREATE INDEX "channel_identities_university_id_idx" ON "channel_identities"("university_id");

-- CreateIndex
CREATE UNIQUE INDEX "channel_identities_channel_type_external_user_id_key" ON "channel_identities"("channel_type", "external_user_id");

-- CreateIndex
CREATE INDEX "audit_logs_university_id_idx" ON "audit_logs"("university_id");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_idx" ON "audit_logs"("user_id");

-- CreateIndex
CREATE INDEX "audit_logs_actor_membership_id_idx" ON "audit_logs"("actor_membership_id");

-- CreateIndex
CREATE INDEX "audit_logs_agent_run_id_idx" ON "audit_logs"("agent_run_id");

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "audit_logs_action_idx" ON "audit_logs"("action");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "entity_status_histories_university_id_idx" ON "entity_status_histories"("university_id");

-- CreateIndex
CREATE INDEX "entity_status_histories_entity_type_entity_id_created_at_idx" ON "entity_status_histories"("entity_type", "entity_id", "created_at");

-- CreateIndex
CREATE INDEX "entity_status_histories_actor_membership_id_idx" ON "entity_status_histories"("actor_membership_id");

-- CreateIndex
CREATE INDEX "entity_status_histories_agent_run_id_idx" ON "entity_status_histories"("agent_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "idempotency_keys_idempotency_key_key" ON "idempotency_keys"("idempotency_key");

-- CreateIndex
CREATE INDEX "idempotency_keys_user_id_idx" ON "idempotency_keys"("user_id");

-- CreateIndex
CREATE INDEX "idempotency_keys_expires_at_idx" ON "idempotency_keys"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "files_file_key_key" ON "files"("file_key");

-- CreateIndex
CREATE INDEX "files_university_id_idx" ON "files"("university_id");

-- CreateIndex
CREATE INDEX "files_uploaded_by_user_id_idx" ON "files"("uploaded_by_user_id");

-- CreateIndex
CREATE INDEX "files_mime_type_idx" ON "files"("mime_type");

-- CreateIndex
CREATE UNIQUE INDEX "files_university_id_id_key" ON "files"("university_id", "id");

-- CreateIndex
CREATE INDEX "file_access_grants_file_id_idx" ON "file_access_grants"("file_id");

-- CreateIndex
CREATE INDEX "file_access_grants_user_id_idx" ON "file_access_grants"("user_id");

-- CreateIndex
CREATE INDEX "file_access_grants_university_membership_id_idx" ON "file_access_grants"("university_membership_id");

-- CreateIndex
CREATE INDEX "outbox_events_university_id_idx" ON "outbox_events"("university_id");

-- CreateIndex
CREATE INDEX "outbox_events_status_scheduled_for_idx" ON "outbox_events"("status", "scheduled_for");

-- CreateIndex
CREATE INDEX "outbox_events_aggregate_type_aggregate_id_idx" ON "outbox_events"("aggregate_type", "aggregate_id");

-- AddForeignKey
ALTER TABLE "campuses" ADD CONSTRAINT "campuses_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_terms" ADD CONSTRAINT "academic_terms_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendars" ADD CONSTRAINT "academic_calendars_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendars" ADD CONSTRAINT "academic_calendars_university_id_academic_term_id_fkey" FOREIGN KEY ("university_id", "academic_term_id") REFERENCES "academic_terms"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_calendar_events" ADD CONSTRAINT "academic_calendar_events_university_id_academic_calendar_i_fkey" FOREIGN KEY ("university_id", "academic_calendar_id") REFERENCES "academic_calendars"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_active_membership_id_fkey" FOREIGN KEY ("active_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_tokens" ADD CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "university_memberships" ADD CONSTRAINT "university_memberships_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "university_memberships" ADD CONSTRAINT "university_memberships_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "university_memberships" ADD CONSTRAINT "university_memberships_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "university_memberships" ADD CONSTRAINT "university_memberships_university_id_department_id_fkey" FOREIGN KEY ("university_id", "department_id") REFERENCES "departments"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_invitations" ADD CONSTRAINT "user_invitations_university_id_invited_by_membership_id_fkey" FOREIGN KEY ("university_id", "invited_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roles" ADD CONSTRAINT "roles_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "membership_roles" ADD CONSTRAINT "membership_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clubs" ADD CONSTRAINT "clubs_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clubs" ADD CONSTRAINT "clubs_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clubs" ADD CONSTRAINT "clubs_university_id_department_id_fkey" FOREIGN KEY ("university_id", "department_id") REFERENCES "departments"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_club_id_fkey" FOREIGN KEY ("club_id") REFERENCES "clubs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committees" ADD CONSTRAINT "committees_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_memberships" ADD CONSTRAINT "committee_memberships_committee_id_fkey" FOREIGN KEY ("committee_id") REFERENCES "committees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "committee_memberships" ADD CONSTRAINT "committee_memberships_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_categories" ADD CONSTRAINT "event_categories_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_university_id_department_id_fkey" FOREIGN KEY ("university_id", "department_id") REFERENCES "departments"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_university_id_club_id_fkey" FOREIGN KEY ("university_id", "club_id") REFERENCES "clubs"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "events" ADD CONSTRAINT "events_university_id_category_id_fkey" FOREIGN KEY ("university_id", "category_id") REFERENCES "event_categories"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_proposals" ADD CONSTRAINT "event_proposals_university_id_proposed_by_membership_id_fkey" FOREIGN KEY ("university_id", "proposed_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_versions" ADD CONSTRAINT "proposal_versions_event_proposal_id_fkey" FOREIGN KEY ("event_proposal_id") REFERENCES "event_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_versions" ADD CONSTRAINT "proposal_versions_created_by_membership_id_fkey" FOREIGN KEY ("created_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_comments" ADD CONSTRAINT "proposal_comments_event_proposal_id_fkey" FOREIGN KEY ("event_proposal_id") REFERENCES "event_proposals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposal_comments" ADD CONSTRAINT "proposal_comments_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_schedule_items" ADD CONSTRAINT "event_schedule_items_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_schedule_items" ADD CONSTRAINT "event_schedule_items_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_sessions" ADD CONSTRAINT "event_sessions_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_sessions" ADD CONSTRAINT "event_sessions_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_dependencies" ADD CONSTRAINT "event_dependencies_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_dependencies" ADD CONSTRAINT "event_dependencies_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_dependencies" ADD CONSTRAINT "event_dependencies_university_id_depends_on_event_id_fkey" FOREIGN KEY ("university_id", "depends_on_event_id") REFERENCES "events"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_documents" ADD CONSTRAINT "event_documents_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_documents" ADD CONSTRAINT "event_documents_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_documents" ADD CONSTRAINT "event_documents_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_tags" ADD CONSTRAINT "event_tags_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_tag_assignments" ADD CONSTRAINT "event_tag_assignments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_tag_assignments" ADD CONSTRAINT "event_tag_assignments_event_tag_id_fkey" FOREIGN KEY ("event_tag_id") REFERENCES "event_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policies" ADD CONSTRAINT "approval_policies_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policy_steps" ADD CONSTRAINT "approval_policy_steps_approval_policy_id_fkey" FOREIGN KEY ("approval_policy_id") REFERENCES "approval_policies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policy_steps" ADD CONSTRAINT "approval_policy_steps_approver_role_id_fkey" FOREIGN KEY ("approver_role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_policy_steps" ADD CONSTRAINT "approval_policy_steps_specific_membership_id_fkey" FOREIGN KEY ("specific_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_event_proposal_id_fkey" FOREIGN KEY ("university_id", "event_proposal_id") REFERENCES "event_proposals"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_expense_request_id_fkey" FOREIGN KEY ("university_id", "expense_request_id") REFERENCES "expense_requests"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_venue_booking_id_fkey" FOREIGN KEY ("university_id", "venue_booking_id") REFERENCES "venue_bookings"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_university_id_resource_booking_id_fkey" FOREIGN KEY ("university_id", "resource_booking_id") REFERENCES "resource_bookings"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_subjects" ADD CONSTRAINT "approval_subjects_budget_revision_id_fkey" FOREIGN KEY ("budget_revision_id") REFERENCES "budget_revisions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_university_id_approval_subject_id_fkey" FOREIGN KEY ("university_id", "approval_subject_id") REFERENCES "approval_subjects"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_university_id_approval_policy_id_fkey" FOREIGN KEY ("university_id", "approval_policy_id") REFERENCES "approval_policies"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_requests" ADD CONSTRAINT "approval_requests_university_id_requested_by_membership_id_fkey" FOREIGN KEY ("university_id", "requested_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_request_steps" ADD CONSTRAINT "approval_request_steps_approval_request_id_fkey" FOREIGN KEY ("approval_request_id") REFERENCES "approval_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_request_steps" ADD CONSTRAINT "approval_request_steps_assigned_membership_id_fkey" FOREIGN KEY ("assigned_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_request_steps" ADD CONSTRAINT "approval_request_steps_assigned_role_id_fkey" FOREIGN KEY ("assigned_role_id") REFERENCES "roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_approval_request_step_id_fkey" FOREIGN KEY ("approval_request_step_id") REFERENCES "approval_request_steps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_decisions" ADD CONSTRAINT "approval_decisions_decided_by_membership_id_fkey" FOREIGN KEY ("decided_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_university_id_delegator_membership_id_fkey" FOREIGN KEY ("university_id", "delegator_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approval_delegations" ADD CONSTRAINT "approval_delegations_university_id_delegatee_membership_id_fkey" FOREIGN KEY ("university_id", "delegatee_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_university_id_team_lead_membership_id_fkey" FOREIGN KEY ("university_id", "team_lead_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_university_id_team_id_fkey" FOREIGN KEY ("university_id", "team_id") REFERENCES "teams"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_university_id_created_by_membership_id_fkey" FOREIGN KEY ("university_id", "created_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_assignments" ADD CONSTRAINT "task_assignments_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_author_membership_id_fkey" FOREIGN KEY ("author_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_dependencies" ADD CONSTRAINT "task_dependencies_depends_on_task_id_fkey" FOREIGN KEY ("depends_on_task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_checklists" ADD CONSTRAINT "task_checklists_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_checklists" ADD CONSTRAINT "task_checklists_completed_by_membership_id_fkey" FOREIGN KEY ("completed_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_items" ADD CONSTRAINT "budget_items_budget_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_revisions" ADD CONSTRAINT "budget_revisions_budget_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_revisions" ADD CONSTRAINT "budget_revisions_requested_by_membership_id_fkey" FOREIGN KEY ("requested_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_budget_item_id_fkey" FOREIGN KEY ("budget_item_id") REFERENCES "budget_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_requests" ADD CONSTRAINT "expense_requests_university_id_requested_by_membership_id_fkey" FOREIGN KEY ("university_id", "requested_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_university_id_expense_request_id_fkey" FOREIGN KEY ("university_id", "expense_request_id") REFERENCES "expense_requests"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_budget_item_id_fkey" FOREIGN KEY ("budget_item_id") REFERENCES "budget_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_receipts" ADD CONSTRAINT "expense_receipts_expense_id_fkey" FOREIGN KEY ("expense_id") REFERENCES "expenses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expense_receipts" ADD CONSTRAINT "expense_receipts_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsors" ADD CONSTRAINT "sponsors_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorship_packages" ADD CONSTRAINT "sponsorship_packages_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorship_packages" ADD CONSTRAINT "sponsorship_packages_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_university_id_sponsor_id_fkey" FOREIGN KEY ("university_id", "sponsor_id") REFERENCES "sponsors"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_university_id_sponsorship_package_id_fkey" FOREIGN KEY ("university_id", "sponsorship_package_id") REFERENCES "sponsorship_packages"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venues" ADD CONSTRAINT "venues_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_bookings" ADD CONSTRAINT "venue_bookings_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_bookings" ADD CONSTRAINT "venue_bookings_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_bookings" ADD CONSTRAINT "venue_bookings_university_id_venue_id_fkey" FOREIGN KEY ("university_id", "venue_id") REFERENCES "venues"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "venue_bookings" ADD CONSTRAINT "venue_bookings_university_id_booked_by_membership_id_fkey" FOREIGN KEY ("university_id", "booked_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_categories" ADD CONSTRAINT "resource_categories_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_university_id_campus_id_fkey" FOREIGN KEY ("university_id", "campus_id") REFERENCES "campuses"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resources" ADD CONSTRAINT "resources_university_id_category_id_fkey" FOREIGN KEY ("university_id", "category_id") REFERENCES "resource_categories"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_university_id_resource_id_fkey" FOREIGN KEY ("university_id", "resource_id") REFERENCES "resources"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_bookings" ADD CONSTRAINT "resource_bookings_university_id_booked_by_membership_id_fkey" FOREIGN KEY ("university_id", "booked_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_inventory_movements" ADD CONSTRAINT "resource_inventory_movements_resource_id_fkey" FOREIGN KEY ("resource_id") REFERENCES "resources"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_inventory_movements" ADD CONSTRAINT "resource_inventory_movements_handled_by_membership_id_fkey" FOREIGN KEY ("handled_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_forms" ADD CONSTRAINT "registration_forms_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_forms" ADD CONSTRAINT "registration_forms_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_questions" ADD CONSTRAINT "registration_questions_registration_form_id_fkey" FOREIGN KEY ("registration_form_id") REFERENCES "registration_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_options" ADD CONSTRAINT "registration_options_registration_question_id_fkey" FOREIGN KEY ("registration_question_id") REFERENCES "registration_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_university_id_university_membership_id_fkey" FOREIGN KEY ("university_id", "university_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_university_id_registration_form_id_fkey" FOREIGN KEY ("university_id", "registration_form_id") REFERENCES "registration_forms"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_answers" ADD CONSTRAINT "registration_answers_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_answers" ADD CONSTRAINT "registration_answers_registration_question_id_fkey" FOREIGN KEY ("registration_question_id") REFERENCES "registration_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_university_id_university_membership_id_fkey" FOREIGN KEY ("university_id", "university_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_university_id_registration_id_fkey" FOREIGN KEY ("university_id", "registration_id") REFERENCES "registrations"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_participant_user_id_fkey" FOREIGN KEY ("participant_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_records" ADD CONSTRAINT "attendance_records_university_id_checked_in_by_membership__fkey" FOREIGN KEY ("university_id", "checked_in_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_groups" ADD CONSTRAINT "registration_groups_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_groups" ADD CONSTRAINT "registration_groups_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_groups" ADD CONSTRAINT "registration_groups_university_id_leader_membership_id_fkey" FOREIGN KEY ("university_id", "leader_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_group_members" ADD CONSTRAINT "registration_group_members_registration_group_id_fkey" FOREIGN KEY ("registration_group_id") REFERENCES "registration_groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_group_members" ADD CONSTRAINT "registration_group_members_registration_id_fkey" FOREIGN KEY ("registration_id") REFERENCES "registrations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_university_id_template_id_fkey" FOREIGN KEY ("university_id", "template_id") REFERENCES "message_templates"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_university_id_created_by_membership_id_fkey" FOREIGN KEY ("university_id", "created_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_deliveries" ADD CONSTRAINT "announcement_deliveries_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_deliveries" ADD CONSTRAINT "announcement_deliveries_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_preferences" ADD CONSTRAINT "notification_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_templates" ADD CONSTRAINT "message_templates_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_readiness_checklists" ADD CONSTRAINT "event_readiness_checklists_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_readiness_checklists" ADD CONSTRAINT "event_readiness_checklists_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_readiness_items" ADD CONSTRAINT "event_readiness_items_checklist_id_fkey" FOREIGN KEY ("checklist_id") REFERENCES "event_readiness_checklists"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_readiness_items" ADD CONSTRAINT "event_readiness_items_verified_by_membership_id_fkey" FOREIGN KEY ("verified_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incidents" ADD CONSTRAINT "incidents_university_id_reported_by_membership_id_fkey" FOREIGN KEY ("university_id", "reported_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_updates" ADD CONSTRAINT "incident_updates_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "incidents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "incident_updates" ADD CONSTRAINT "incident_updates_updated_by_membership_id_fkey" FOREIGN KEY ("updated_by_membership_id") REFERENCES "university_memberships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_status_updates" ADD CONSTRAINT "event_status_updates_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_status_updates" ADD CONSTRAINT "event_status_updates_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_status_updates" ADD CONSTRAINT "event_status_updates_university_id_author_membership_id_fkey" FOREIGN KEY ("university_id", "author_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judging_rubrics" ADD CONSTRAINT "judging_rubrics_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judging_rubrics" ADD CONSTRAINT "judging_rubrics_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rubric_criteria" ADD CONSTRAINT "rubric_criteria_rubric_id_fkey" FOREIGN KEY ("rubric_id") REFERENCES "judging_rubrics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judge_assignments" ADD CONSTRAINT "judge_assignments_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judge_assignments" ADD CONSTRAINT "judge_assignments_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judge_assignments" ADD CONSTRAINT "judge_assignments_university_id_judge_membership_id_fkey" FOREIGN KEY ("university_id", "judge_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "judge_assignments" ADD CONSTRAINT "judge_assignments_university_id_rubric_id_fkey" FOREIGN KEY ("university_id", "rubric_id") REFERENCES "judging_rubrics"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_university_id_registration_id_fkey" FOREIGN KEY ("university_id", "registration_id") REFERENCES "registrations"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_university_id_team_id_fkey" FOREIGN KEY ("university_id", "team_id") REFERENCES "teams"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_university_id_registration_group_id_fkey" FOREIGN KEY ("university_id", "registration_group_id") REFERENCES "registration_groups"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_files" ADD CONSTRAINT "submission_files_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_rubric_id_fkey" FOREIGN KEY ("rubric_id") REFERENCES "judging_rubrics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_judge_assignment_id_fkey" FOREIGN KEY ("judge_assignment_id") REFERENCES "judge_assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scores" ADD CONSTRAINT "scores_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_items" ADD CONSTRAINT "score_items_score_id_fkey" FOREIGN KEY ("score_id") REFERENCES "scores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "score_items" ADD CONSTRAINT "score_items_rubric_criterion_id_fkey" FOREIGN KEY ("rubric_criterion_id") REFERENCES "rubric_criteria"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "results" ADD CONSTRAINT "results_university_id_submission_id_fkey" FOREIGN KEY ("university_id", "submission_id") REFERENCES "submissions"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificate_templates" ADD CONSTRAINT "certificate_templates_background_file_id_fkey" FOREIGN KEY ("background_file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_university_id_certificate_template_id_fkey" FOREIGN KEY ("university_id", "certificate_template_id") REFERENCES "certificate_templates"("university_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_university_id_recipient_membership_id_fkey" FOREIGN KEY ("university_id", "recipient_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_forms" ADD CONSTRAINT "feedback_forms_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_forms" ADD CONSTRAINT "feedback_forms_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_questions" ADD CONSTRAINT "feedback_questions_feedback_form_id_fkey" FOREIGN KEY ("feedback_form_id") REFERENCES "feedback_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_responses" ADD CONSTRAINT "feedback_responses_feedback_form_id_fkey" FOREIGN KEY ("feedback_form_id") REFERENCES "feedback_forms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_responses" ADD CONSTRAINT "feedback_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_answers" ADD CONSTRAINT "feedback_answers_feedback_response_id_fkey" FOREIGN KEY ("feedback_response_id") REFERENCES "feedback_responses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedback_answers" ADD CONSTRAINT "feedback_answers_feedback_question_id_fkey" FOREIGN KEY ("feedback_question_id") REFERENCES "feedback_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_university_id_generated_by_membership_id_fkey" FOREIGN KEY ("university_id", "generated_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_metrics" ADD CONSTRAINT "event_metrics_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_metrics" ADD CONSTRAINT "event_metrics_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_settlements" ADD CONSTRAINT "event_settlements_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_settlements" ADD CONSTRAINT "event_settlements_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_settlements" ADD CONSTRAINT "event_settlements_university_id_settled_by_membership_id_fkey" FOREIGN KEY ("university_id", "settled_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_university_id_active_membership_id_fkey" FOREIGN KEY ("university_id", "active_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_reply_to_message_id_fkey" FOREIGN KEY ("reply_to_message_id") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_sender_membership_id_fkey" FOREIGN KEY ("sender_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_university_id_conversation_id_fkey" FOREIGN KEY ("university_id", "conversation_id") REFERENCES "conversations"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_university_id_actor_membership_id_fkey" FOREIGN KEY ("university_id", "actor_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_plans" ADD CONSTRAINT "agent_plans_agent_run_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_plan_steps" ADD CONSTRAINT "agent_plan_steps_agent_plan_id_fkey" FOREIGN KEY ("agent_plan_id") REFERENCES "agent_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_confirmations" ADD CONSTRAINT "agent_confirmations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_confirmations" ADD CONSTRAINT "agent_confirmations_university_id_conversation_id_fkey" FOREIGN KEY ("university_id", "conversation_id") REFERENCES "conversations"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_confirmations" ADD CONSTRAINT "agent_confirmations_university_id_agent_run_id_fkey" FOREIGN KEY ("university_id", "agent_run_id") REFERENCES "agent_runs"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_confirmations" ADD CONSTRAINT "agent_confirmations_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "agent_plan_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_confirmations" ADD CONSTRAINT "agent_confirmations_university_id_decided_by_membership_id_fkey" FOREIGN KEY ("university_id", "decided_by_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_university_id_agent_run_id_fkey" FOREIGN KEY ("university_id", "agent_run_id") REFERENCES "agent_runs"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_step_id_fkey" FOREIGN KEY ("step_id") REFERENCES "agent_plan_steps"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tool_executions" ADD CONSTRAINT "tool_executions_confirmation_id_fkey" FOREIGN KEY ("confirmation_id") REFERENCES "agent_confirmations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_memories" ADD CONSTRAINT "agent_memories_university_id_membership_id_fkey" FOREIGN KEY ("university_id", "membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "memory_sources" ADD CONSTRAINT "memory_sources_agent_memory_id_fkey" FOREIGN KEY ("agent_memory_id") REFERENCES "agent_memories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tenant_ai_quotas" ADD CONSTRAINT "tenant_ai_quotas_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_definitions" ADD CONSTRAINT "workflow_definitions_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_versions" ADD CONSTRAINT "workflow_versions_workflow_definition_id_fkey" FOREIGN KEY ("workflow_definition_id") REFERENCES "workflow_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_instances" ADD CONSTRAINT "workflow_instances_workflow_version_id_fkey" FOREIGN KEY ("workflow_version_id") REFERENCES "workflow_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_instances" ADD CONSTRAINT "workflow_instances_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_steps" ADD CONSTRAINT "workflow_steps_workflow_instance_id_fkey" FOREIGN KEY ("workflow_instance_id") REFERENCES "workflow_instances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_workflow_instance_id_fkey" FOREIGN KEY ("workflow_instance_id") REFERENCES "workflow_instances"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automations" ADD CONSTRAINT "automations_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automations" ADD CONSTRAINT "automations_university_id_event_id_fkey" FOREIGN KEY ("university_id", "event_id") REFERENCES "events"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_automation_id_fkey" FOREIGN KEY ("automation_id") REFERENCES "automations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_identities" ADD CONSTRAINT "channel_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_identities" ADD CONSTRAINT "channel_identities_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_membership_id_fkey" FOREIGN KEY ("actor_membership_id") REFERENCES "university_memberships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_agent_run_id_fkey" FOREIGN KEY ("agent_run_id") REFERENCES "agent_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entity_status_histories" ADD CONSTRAINT "entity_status_histories_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entity_status_histories" ADD CONSTRAINT "entity_status_histories_university_id_actor_membership_id_fkey" FOREIGN KEY ("university_id", "actor_membership_id") REFERENCES "university_memberships"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "entity_status_histories" ADD CONSTRAINT "entity_status_histories_university_id_agent_run_id_fkey" FOREIGN KEY ("university_id", "agent_run_id") REFERENCES "agent_runs"("university_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "files" ADD CONSTRAINT "files_uploaded_by_user_id_fkey" FOREIGN KEY ("uploaded_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_access_grants" ADD CONSTRAINT "file_access_grants_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_access_grants" ADD CONSTRAINT "file_access_grants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "file_access_grants" ADD CONSTRAINT "file_access_grants_university_membership_id_fkey" FOREIGN KEY ("university_membership_id") REFERENCES "university_memberships"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outbox_events" ADD CONSTRAINT "outbox_events_university_id_fkey" FOREIGN KEY ("university_id") REFERENCES "universities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

