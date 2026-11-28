import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import {
  prisma,
  withTenantContext,
  withPublicDiscoveryContext,
  withCertificateVerificationContext,
  StorageProvider,
  FilePermission,
  type Prisma,
  NotificationType,
} from "@eventflow/db";
import type { SessionPrincipal } from "../../core/identity.resolver";
import type {
  CreateCertificateTemplateInput,
  UpdateCertificateTemplateInput,
  IssueCertificatesRequest,
  CertificateTemplateDto,
  CertificateDto,
  CertificateEligibilityDto,
  PublicCertificateVerificationDto,
} from "@eventflow/shared";
import {
  CertificateTemplateNotFoundError,
  CertificateNotFoundError,
  DuplicateCertificateError,
  IneligibleCertificateRecipientError,
  UnauthorizedPostEventActionError,
} from "./post-event.errors";
import { PdfGeneratorService } from "./pdf-generator.service";
import { CertificateEligibilityService } from "./certificate-eligibility.service";
import { LocalStorageAdapter } from "../14-infra/storage/local-storage.adapter";
import { NotificationService } from "../09-comms/notification.service";

export class CertificateService {
  private static storage = new LocalStorageAdapter();

  // =============================================================
  // PERMISSIONS HELPER
  // =============================================================
  public static canManageCertificates(principal: SessionPrincipal): boolean {
    return (
      principal.roles.includes("SUPER_ADMIN") ||
      principal.roles.includes("ADMIN") ||
      principal.roles.includes("ORGANIZER") ||
      principal.permissions.includes("event.manage") ||
      principal.permissions.includes("event.update") ||
      principal.permissions.includes("university.manage")
    );
  }

  // =============================================================
  // CERTIFICATE TEMPLATES
  // =============================================================

  static async createTemplate(
    principal: SessionPrincipal,
    input: CreateCertificateTemplateInput
  ): Promise<CertificateTemplateDto> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("create certificate templates");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const template = await tx.certificateTemplate.create({
        data: {
          universityId: principal.universityId,
          name: input.name,
          description: input.description,
          layoutConfig: input.layoutConfig as any,
          backgroundFileId: input.backgroundFileId,
        },
      });

      return this.serializeTemplate(template);
    });
  }

  static async listTemplates(
    principal: SessionPrincipal
  ): Promise<CertificateTemplateDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const templates = await tx.certificateTemplate.findMany({
        where: { universityId: principal.universityId },
        orderBy: { createdAt: "desc" },
      });

      return templates.map((t) => this.serializeTemplate(t));
    });
  }

  static async getTemplate(
    principal: SessionPrincipal,
    templateId: string
  ): Promise<CertificateTemplateDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const template = await tx.certificateTemplate.findUnique({
        where: { id: templateId },
      });

      if (!template || template.universityId !== principal.universityId) {
        throw new CertificateTemplateNotFoundError(templateId);
      }

      return this.serializeTemplate(template);
    });
  }

  static async updateTemplate(
    principal: SessionPrincipal,
    templateId: string,
    input: UpdateCertificateTemplateInput
  ): Promise<CertificateTemplateDto> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("update certificate templates");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const existing = await tx.certificateTemplate.findUnique({
        where: { id: templateId },
      });

      if (!existing || existing.universityId !== principal.universityId) {
        throw new CertificateTemplateNotFoundError(templateId);
      }

      const updated = await tx.certificateTemplate.update({
        where: { id: templateId },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.description !== undefined ? { description: input.description } : {}),
          ...(input.layoutConfig ? { layoutConfig: input.layoutConfig as any } : {}),
          ...(input.backgroundFileId !== undefined
            ? { backgroundFileId: input.backgroundFileId }
            : {}),
        },
      });

      return this.serializeTemplate(updated);
    });
  }

  // =============================================================
  // ELIGIBILITY PREVIEW
  // =============================================================

  static async previewEligibility(
    principal: SessionPrincipal,
    eventId: string,
    certificateType: import("@eventflow/shared").CertificateType
  ): Promise<CertificateEligibilityDto[]> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("preview certificate eligibility");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const event = await tx.event.findUnique({
        where: { id: eventId },
      });
      if (!event || event.universityId !== principal.universityId) {
        throw new UnauthorizedPostEventActionError("view event certificates");
      }

      return CertificateEligibilityService.evaluateEventEligibility(
        principal.universityId,
        eventId,
        certificateType,
        tx
      );
    });
  }

  // =============================================================
  // CERTIFICATE ISSUANCE
  // =============================================================

  static async issueCertificates(
    principal: SessionPrincipal,
    eventId: string,
    request: IssueCertificatesRequest
  ): Promise<{ issuedCount: number; certificates: CertificateDto[] }> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("issue certificates");
    }

    const templateId = request.certificateTemplateId || (request as any).templateId;
    const { certificateType, awardTitle, recipientUserIds } = request;

    // 1. Load Event, Template & Evaluate eligibility within Tenant Context
    const { event, template, targetRecipients } = await withTenantContext(
      principal.universityId,
      async (tx) => {
        const ev = await tx.event.findUnique({
          where: { id: eventId },
          include: { university: true },
        });
        if (!ev || ev.universityId !== principal.universityId) {
          throw new UnauthorizedPostEventActionError("issue certificates for this event");
        }

        const tmpl = await tx.certificateTemplate.findUnique({
          where: { id: templateId },
        });
        if (!tmpl || tmpl.universityId !== principal.universityId) {
          throw new CertificateTemplateNotFoundError(templateId);
        }

        const allEligible = await CertificateEligibilityService.evaluateEventEligibility(
          principal.universityId,
          eventId,
          certificateType,
          tx
        );

        const recipients = allEligible.filter((item) => {
          if (item.status !== "ELIGIBLE") return false;
          if (recipientUserIds && recipientUserIds.length > 0) {
            return recipientUserIds.includes(item.userId);
          }
          return true;
        });

        return { event: ev, template: tmpl, targetRecipients: recipients };
      }
    );

    if (targetRecipients.length === 0) {
      return { issuedCount: 0, certificates: [] };
    }

    const issuedCertificates: CertificateDto[] = [];
    const appBaseUrl =
      process.env.APP_BASE_URL || process.env.WEB_APP_URL || "http://localhost:3000";

    // 4. Issue each certificate inside transaction with file rendering and outbox notification
    for (const recipient of targetRecipients) {
      try {
        await withTenantContext(principal.universityId, async (tx) => {
          // Double check duplicate active certificate under lock
          const existing = await tx.certificate.findFirst({
            where: {
              eventId,
              recipientUserId: recipient.userId,
              certificateType,
              status: "ISSUED",
            },
          });

          if (existing) {
            return;
          }

          // Find recipient membership
          const membership = await tx.universityMembership.findFirst({
            where: {
              universityId: principal.universityId,
              userId: recipient.userId,
            },
          });

          // Generate unguessable verification token & human-readable certificate number
          const verificationToken = crypto.randomBytes(24).toString("hex");
          const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
          const eventPrefix = event.slug.replace(/[^a-zA-Z0-9]/g, "").slice(0, 4).toUpperCase();
          const typePrefix = certificateType.slice(0, 4);
          const certificateNumber = `CERT-${eventPrefix}-${typePrefix}-${suffix}`;

          const qrVerificationUrl = `${appBaseUrl}/verify/certificate/${verificationToken}`;
          const issueDate = new Date();

          // Render genuine PDF buffer
          const effectiveAward = recipient.awardTitle || awardTitle || null;
          const pdfBuffer = await PdfGeneratorService.generateCertificatePdf({
            recipientName: recipient.fullName,
            universityName: event.university.name,
            eventTitle: event.title,
            eventDate: event.startTime.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
            certificateNumber,
            issueDate: issueDate.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
            certificateType,
            awardTitle: effectiveAward,
            qrVerificationUrl,
            layoutConfig: template.layoutConfig as any,
          });

          // Store PDF buffer into StorageAdapter
          const fileKey = `cert_${verificationToken}.pdf`;
          const storageResult = await CertificateService.storage.put(
            fileKey,
            pdfBuffer,
            "application/pdf",
            principal.universityId
          );

          // Create File record
          const file = await tx.file.create({
            data: {
              universityId: principal.universityId,
              fileName: `${certificateNumber}.pdf`,
              fileKey,
              mimeType: "application/pdf",
              fileSizeBytes: BigInt(pdfBuffer.length),
              storageProvider: StorageProvider.LOCAL,
              storagePath: storageResult.storagePath,
              checksum: storageResult.checksum,
              isPublic: true,
              uploadedByUserId: principal.userId,
            },
          });

          // Grant recipient READ access to file
          if (membership) {
            await tx.fileAccessGrant.create({
              data: {
                fileId: file.id,
                userId: recipient.userId,
                universityMembershipId: membership.id,
                permission: FilePermission.READ,
              },
            });
          }

          // Persist Certificate
          const cert = await tx.certificate.create({
            data: {
              universityId: principal.universityId,
              eventId,
              certificateTemplateId: template.id,
              recipientUserId: recipient.userId,
              recipientMembershipId: membership?.id,
              recipientName: recipient.fullName,
              certificateNumber,
              certificateType,
              status: "ISSUED",
              verificationToken,
              issueDate,
              fileId: file.id,
              fileUrl: `/api/certificates/${file.id}/download`,
              qrVerificationUrl,
              metadata: {
                awardTitle: effectiveAward,
                verificationToken,
              },
            },
          });

          // Dispatch in-app notification
          await NotificationService.createOperationalNotification(tx, {
            userId: recipient.userId,
            universityId: principal.universityId,
            title: "Official Certificate Issued",
            message: `Your ${certificateType.toLowerCase()} certificate for "${event.title}" is now available in My Certificates.`,
            notificationType: NotificationType.EVENT_UPDATE,
            actionUrl: `/my-certificates`,
            metadata: { certificateId: cert.id, certificateNumber: cert.certificateNumber },
          }).catch(() => {});

          issuedCertificates.push(this.serializeCertificate(cert, event.title, event.university.name));
        });
      } catch (err: any) {
        if (err.code === "P2002") {
          // Unique constraint violation (concurrent issuance) - gracefully skip
          continue;
        }
        throw err;
      }
    }

    return {
      issuedCount: issuedCertificates.length,
      certificates: issuedCertificates,
    };
  }

  // =============================================================
  // CERTIFICATE RETRIEVAL & DOWNLOAD
  // =============================================================

  static async listMyCertificates(
    principal: SessionPrincipal
  ): Promise<CertificateDto[]> {
    return withTenantContext(principal.universityId, async (tx) => {
      const certificates = await tx.certificate.findMany({
        where: {
          universityId: principal.universityId,
          recipientUserId: principal.userId,
        },
        include: {
          event: true,
          university: true,
        },
        orderBy: { issueDate: "desc" },
      });

      return certificates.map((c) =>
        this.serializeCertificate(c, c.event.title, c.university.name)
      );
    });
  }

  static async listEventCertificates(
    principal: SessionPrincipal,
    eventId: string
  ): Promise<CertificateDto[]> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("view event certificates");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const certificates = await tx.certificate.findMany({
        where: {
          universityId: principal.universityId,
          eventId,
        },
        include: {
          event: true,
          university: true,
        },
        orderBy: { issueDate: "desc" },
      });

      return certificates.map((c) =>
        this.serializeCertificate(c, c.event.title, c.university.name)
      );
    });
  }

  static async getCertificate(
    principal: SessionPrincipal,
    certificateId: string
  ): Promise<CertificateDto> {
    return withTenantContext(principal.universityId, async (tx) => {
      const cert = await tx.certificate.findUnique({
        where: { id: certificateId },
        include: { event: true, university: true },
      });

      if (!cert || cert.universityId !== principal.universityId) {
        throw new CertificateNotFoundError(certificateId);
      }

      // Allow recipient or organizers
      if (cert.recipientUserId !== principal.userId && !this.canManageCertificates(principal)) {
        throw new UnauthorizedPostEventActionError("view this certificate");
      }

      return this.serializeCertificate(cert, cert.event.title, cert.university.name);
    });
  }

  static async downloadCertificate(
    principal: SessionPrincipal,
    certificateId: string
  ): Promise<{ buffer: Buffer; fileName: string; mimeType: string }> {
    return withTenantContext(principal.universityId, async (tx) => {
      const cert = await tx.certificate.findUnique({
        where: { id: certificateId },
        include: { file: true, event: true },
      });

      if (!cert || cert.universityId !== principal.universityId) {
        throw new CertificateNotFoundError(certificateId);
      }

      if (cert.recipientUserId !== principal.userId && !this.canManageCertificates(principal)) {
        throw new UnauthorizedPostEventActionError("download this certificate");
      }

      if (!cert.file) {
        throw new CertificateNotFoundError(certificateId);
      }

      const stream = await CertificateService.storage.getStream(cert.file.storagePath);
      const chunks: Buffer[] = [];
      for await (const chunk of stream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const buffer = Buffer.concat(chunks);

      return {
        buffer,
        fileName: cert.file.fileName || `${cert.certificateNumber}.pdf`,
        mimeType: "application/pdf",
      };
    });
  }

  static async revokeCertificate(
    principal: SessionPrincipal,
    certificateId: string,
    reason: string
  ): Promise<CertificateDto> {
    if (!this.canManageCertificates(principal)) {
      throw new UnauthorizedPostEventActionError("revoke certificates");
    }

    return withTenantContext(principal.universityId, async (tx) => {
      const cert = await tx.certificate.findUnique({
        where: { id: certificateId },
        include: { event: true, university: true },
      });

      if (!cert || cert.universityId !== principal.universityId) {
        throw new CertificateNotFoundError(certificateId);
      }

      const updated = await tx.certificate.update({
        where: { id: certificateId },
        data: {
          status: "REVOKED",
          revokedAt: new Date(),
          revocationReason: reason,
          revokedByMembershipId: principal.membershipId,
        },
        include: { event: true, university: true },
      });

      return this.serializeCertificate(updated, updated.event.title, updated.university.name);
    });
  }

  // =============================================================
  // PUBLIC UNGUARDED VERIFICATION
  // =============================================================

  static async verifyPublicCertificate(
    tokenOrNumber: string
  ): Promise<PublicCertificateVerificationDto> {
    // Narrow unauthenticated capability query: exposes strictly the single certificate matching token or number
    const cert = await withCertificateVerificationContext(tokenOrNumber, async (tx) => {
      const matchingCertificate = await (tx as any).certificate.findFirst({
        where: {
          OR: [
            { verificationToken: tokenOrNumber },
            { certificateNumber: tokenOrNumber },
          ],
        },
      });
      if (!matchingCertificate) return null;

      // The public credential capability intentionally cannot read whole event or
      // university rows. The database function returns only their display names
      // after independently matching the same credential.
      const names = await tx.$queryRaw<Array<{ event_title: string; university_name: string }>>`
        SELECT event_title, university_name
        FROM app.public_certificate_display_names(${tokenOrNumber})
      `;
      if (!names[0]) throw new Error("Public certificate display details unavailable");
      return {
        ...matchingCertificate,
        event: { title: names[0].event_title },
        university: { name: names[0].university_name },
      };
    });

    if (!cert) {
      return {
        valid: false,
        status: "INVALID",
        recipientName: "Unknown",
        certificateNumber: tokenOrNumber,
        certificateType: "PARTICIPATION",
        universityName: "EventFlow Verified Credential Network",
        eventTitle: "Not Found",
        issueDate: "",
      };
    }

    const awardTitle = (cert.metadata as any)?.awardTitle || null;

    if (cert.status === "REVOKED") {
      return {
        valid: false,
        status: "REVOKED",
        recipientName: cert.recipientName,
        certificateNumber: cert.certificateNumber,
        certificateType: cert.certificateType as any,
        universityName: cert.university.name,
        eventTitle: cert.event.title,
        issueDate: cert.issueDate.toISOString(),
        awardTitle,
        revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
        revocationReason: cert.revocationReason,
      };
    }

    return {
      valid: true,
      status: "ISSUED",
      recipientName: cert.recipientName,
      certificateNumber: cert.certificateNumber,
      certificateType: cert.certificateType as any,
      universityName: cert.university.name,
      eventTitle: cert.event.title,
      issueDate: cert.issueDate.toISOString(),
      awardTitle,
    };
  }

  // =============================================================
  // SERIALIZATION HELPERS
  // =============================================================

  private static serializeTemplate(template: any): CertificateTemplateDto {
    return {
      id: template.id,
      universityId: template.universityId,
      name: template.name,
      description: template.description,
      layoutConfig: template.layoutConfig as any,
      backgroundFileId: template.backgroundFileId,
      status: template.status,
      createdAt: template.createdAt.toISOString(),
      updatedAt: template.updatedAt.toISOString(),
    };
  }

  private static serializeCertificate(
    cert: any,
    eventTitle?: string,
    universityName?: string
  ): CertificateDto {
    return {
      id: cert.id,
      universityId: cert.universityId,
      eventId: cert.eventId,
      certificateTemplateId: cert.certificateTemplateId,
      recipientUserId: cert.recipientUserId,
      recipientMembershipId: cert.recipientMembershipId,
      recipientName: cert.recipientName,
      certificateNumber: cert.certificateNumber,
      certificateType: cert.certificateType as any,
      status: cert.status as any,
      verificationToken: cert.verificationToken,
      issueDate: cert.issueDate.toISOString(),
      fileId: cert.fileId,
      fileUrl: cert.fileUrl,
      qrVerificationUrl: cert.qrVerificationUrl,
      metadata: cert.metadata as any,
      revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
      revocationReason: cert.revocationReason,
      eventTitle,
      universityName,
      createdAt: cert.createdAt.toISOString(),
    };
  }
}
