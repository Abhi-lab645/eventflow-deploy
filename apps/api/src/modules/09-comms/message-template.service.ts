import { prisma, withTenantContext, Prisma, DeliveryChannel } from "@eventflow/db";
import { type MessageTemplateDto, type CreateMessageTemplateInput } from "@eventflow/shared";
import { type SessionPrincipal } from "../../core/identity.resolver";
import { TemplateNotFoundError, CommunicationError } from "./communication.errors";

export class MessageTemplateService {
  /**
   * Creates a reusable message template within the university.
   */
  static async createTemplate(
    principal: SessionPrincipal,
    input: CreateMessageTemplateInput
  ): Promise<MessageTemplateDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const existing = await tx.messageTemplate.findFirst({
          where: {
            universityId: principal.universityId,
            templateKey: input.templateKey,
          },
        });

        if (existing) {
          throw new CommunicationError(
            `Template with key '${input.templateKey}' already exists in this university.`,
            409,
            "TEMPLATE_KEY_EXISTS"
          );
        }

        const template = await tx.messageTemplate.create({
          data: {
            universityId: principal.universityId,
            templateKey: input.templateKey,
            title: input.title,
            body: input.body,
            channel: input.channel,
            variables: (input.variables || []) as Prisma.InputJsonValue,
          },
        });

        return {
          id: template.id,
          universityId: template.universityId,
          templateKey: template.templateKey,
          title: template.title,
          body: template.body,
          channel: template.channel as DeliveryChannel,
          variables: (template.variables as string[]) || [],
          createdAt: template.createdAt.toISOString(),
          updatedAt: template.updatedAt.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Lists message templates for the current university.
   */
  static async listTemplates(principal: SessionPrincipal): Promise<MessageTemplateDto[]> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const templates = await tx.messageTemplate.findMany({
          where: { universityId: principal.universityId },
          orderBy: { createdAt: "desc" },
        });

        return templates.map((t) => ({
          id: t.id,
          universityId: t.universityId,
          templateKey: t.templateKey,
          title: t.title,
          body: t.body,
          channel: t.channel as DeliveryChannel,
          variables: (t.variables as string[]) || [],
          createdAt: t.createdAt.toISOString(),
          updatedAt: t.updatedAt.toISOString(),
        }));
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }

  /**
   * Retrieves a template by ID or key.
   */
  static async getTemplate(
    principal: SessionPrincipal,
    idOrKey: string
  ): Promise<MessageTemplateDto> {
    return withTenantContext(
      principal.universityId,
      async (tx) => {
        const template = await tx.messageTemplate.findFirst({
          where: {
            universityId: principal.universityId,
            OR: [{ id: idOrKey }, { templateKey: idOrKey }],
          },
        });

        if (!template) {
          throw new TemplateNotFoundError(idOrKey);
        }

        return {
          id: template.id,
          universityId: template.universityId,
          templateKey: template.templateKey,
          title: template.title,
          body: template.body,
          channel: template.channel as DeliveryChannel,
          variables: (template.variables as string[]) || [],
          createdAt: template.createdAt.toISOString(),
          updatedAt: template.updatedAt.toISOString(),
        };
      },
      { userId: principal.userId, membershipId: principal.membershipId }
    );
  }
}
