import path from "node:path";
import fs from "node:fs";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import {
  prisma,
  AccountStatus,
  MembershipStatus,
  CommonStatus,
  FilePermission,
} from "@eventflow/db";
import { createServer } from "../../src/server";
import { LocalStorageAdapter } from "../../src/modules/14-infra/storage/local-storage.adapter";
import { FileService } from "../../src/modules/14-infra/file.service";
import { IdentityResolver, type SessionPrincipal } from "../../src/core/identity.resolver";
import { ConversationService } from "../../src/modules/13-agent/conversation.service";

describe("Secure FileService & Authenticated Endpoints (Prompt 39)", () => {
  const app = createServer();

  let univA: any;
  let univB: any;
  let userA: any;
  let userB: any;
  let userOtherMember: any;
  let memberA: any;
  let memberB: any;
  let memberOther: any;
  let tokenA: string;
  let tokenB: string;
  let tokenOther: string;
  let principalA: SessionPrincipal;

  const testStorageDir = path.resolve(process.cwd(), ".test-storage-prompt39");
  let testStorage: LocalStorageAdapter;
  let testFileService: FileService;

  const createdFileIds: string[] = [];

  // Valid file buffers for signature checks
  const validPdfBuffer = Buffer.from("%PDF-1.7\n%Test PDF binary stream data\n%%EOF");
  const validPngBuffer = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  const validJpgBuffer = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const validWebpBuffer = Buffer.concat([
    Buffer.from([0x52, 0x49, 0x46, 0x46]), // RIFF
    Buffer.from([0x24, 0x00, 0x00, 0x00]), // Length
    Buffer.from([0x57, 0x45, 0x42, 0x50]), // WEBP
    Buffer.from("VP8 test data"),
  ]);

  beforeAll(async () => {
    // 1. Create two test universities for cross-tenant isolation testing
    univA = await prisma.university.create({
      data: {
        name: `IIT Bombay File Test ${Date.now()}`,
        slug: `iitb-file-${Date.now()}`,
        code: `IITB-${Date.now()}`,
        status: CommonStatus.ACTIVE,
      },
    });

    univB = await prisma.university.create({
      data: {
        name: `BITS Pilani File Test ${Date.now()}`,
        slug: `bits-file-${Date.now()}`,
        code: `BITS-${Date.now()}`,
        status: CommonStatus.ACTIVE,
      },
    });

    // 2. Create test users
    userA = await prisma.user.create({
      data: {
        email: `uploader.a.${Date.now()}@iitb.ac.in`,
        passwordHash: "hash-a",
        fullName: "Aarav Uploader",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    userOtherMember = await prisma.user.create({
      data: {
        email: `peer.member.${Date.now()}@iitb.ac.in`,
        passwordHash: "hash-peer",
        fullName: "Priya Peer",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    userB = await prisma.user.create({
      data: {
        email: `outsider.b.${Date.now()}@bits.ac.in`,
        passwordHash: "hash-b",
        fullName: "Bhavin BITS",
        accountStatus: AccountStatus.ACTIVE,
      },
    });

    // 3. Create active memberships
    memberA = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: userA.id,
        membershipNumber: `MEM-A-${Date.now()}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    memberOther = await prisma.universityMembership.create({
      data: {
        universityId: univA.id,
        userId: userOtherMember.id,
        membershipNumber: `MEM-PEER-${Date.now()}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    memberB = await prisma.universityMembership.create({
      data: {
        universityId: univB.id,
        userId: userB.id,
        membershipNumber: `MEM-B-${Date.now()}`,
        membershipStatus: MembershipStatus.ACTIVE,
      },
    });

    // 4. Create active sessions & tokens
    const sessA = await IdentityResolver.createSession({
      userId: userA.id,
      activeMembershipId: memberA.id,
      ttlSeconds: 3600,
    });
    tokenA = sessA.rawToken;
    principalA = await IdentityResolver.resolve(tokenA);

    const sessOther = await IdentityResolver.createSession({
      userId: userOtherMember.id,
      activeMembershipId: memberOther.id,
      ttlSeconds: 3600,
    });
    tokenOther = sessOther.rawToken;

    const sessB = await IdentityResolver.createSession({
      userId: userB.id,
      activeMembershipId: memberB.id,
      ttlSeconds: 3600,
    });
    tokenB = sessB.rawToken;
  });

  afterAll(async () => {
    // Clean up created files and access grants
    if (createdFileIds.length > 0) {
      await prisma.fileAccessGrant.deleteMany({
        where: { fileId: { in: createdFileIds } },
      });
      await prisma.messageAttachment.deleteMany({
        where: { fileId: { in: createdFileIds } },
      });
      await prisma.file.deleteMany({
        where: { id: { in: createdFileIds } },
      });
    }

    // Clean up memberships, sessions, users, universities
    const userIds = [userA?.id, userOtherMember?.id, userB?.id].filter(Boolean);
    if (userIds.length > 0) {
      await prisma.userSession.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.universityMembership.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    const univIds = [univA?.id, univB?.id].filter(Boolean);
    if (univIds.length > 0) {
      await prisma.university.deleteMany({
        where: { id: { in: univIds } },
      });
    }

    // Clean up test storage directory
    if (fs.existsSync(testStorageDir)) {
      fs.rmSync(testStorageDir, { recursive: true, force: true });
    }
  });

  // =============================================================
  // PART 1: File Upload & Validation Tests
  // =============================================================
  describe("Part 1: File Upload & Validation (POST /api/files/upload)", () => {
    it("rejects upload when caller is unauthenticated", async () => {
      const res = await request(app)
        .post("/api/files/upload")
        .attach("file", validPdfBuffer, "event-schedule.pdf");

      expect(res.status).toBe(401);
    });

    it("uploads valid PDF document and creates uploader READ access grant", async () => {
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPdfBuffer, "annual-symposium-proposal.pdf");

      expect(res.status).toBe(201);
      expect(res.body.file).toBeDefined();
      expect(res.body.file.fileName).toBe("annual-symposium-proposal.pdf");
      expect(res.body.file.mimeType).toBe("application/pdf");
      expect(res.body.file.universityId).toBe(univA.id);
      expect(res.body.file.isPublic).toBe(false);
      expect(res.body.file.uploadedByUserId).toBe(userA.id);

      createdFileIds.push(res.body.file.id);

      // Verify access grant in database
      const grant = await prisma.fileAccessGrant.findFirst({
        where: {
          fileId: res.body.file.id,
          userId: userA.id,
          permission: FilePermission.READ,
        },
      });
      expect(grant).not.toBeNull();
    });

    it("uploads valid PNG and JPEG images successfully", async () => {
      const resPng = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPngBuffer, "event-banner.png");

      expect(resPng.status).toBe(201);
      expect(resPng.body.file.mimeType).toBe("image/png");
      createdFileIds.push(resPng.body.file.id);

      const resJpg = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validJpgBuffer, "campus-auditorium.jpg");

      expect(resJpg.status).toBe(201);
      expect(resJpg.body.file.mimeType).toBe("image/jpeg");
      createdFileIds.push(resJpg.body.file.id);
    });

    it("uploads valid WebP image successfully", async () => {
      const resWebp = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validWebpBuffer, "poster.webp");

      expect(resWebp.status).toBe(201);
      expect(resWebp.body.file.mimeType).toBe("image/webp");
      createdFileIds.push(resWebp.body.file.id);
    });

    it("rejects prohibited executable file extensions", async () => {
      const exeBuffer = Buffer.from("MZ\x90\x00executable binary");
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", exeBuffer, "malicious_tool.exe");

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("FILE_VALIDATION_FAILED");
      expect(res.body.error.message).toMatch(/Prohibited file extension/i);
    });

    it("rejects MIME spoofing (PDF extension with invalid binary content)", async () => {
      const fakePdfBuffer = Buffer.from("NOT_A_REAL_PDF_HEADER_CONTENT");
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", fakePdfBuffer, "fake_doc.pdf");

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("FILE_VALIDATION_FAILED");
      expect(res.body.error.message).toMatch(/signature does not match/i);
    });

    it("rejects empty files (0 bytes)", async () => {
      const emptyBuffer = Buffer.alloc(0);
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", emptyBuffer, "empty.pdf");

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("FILE_VALIDATION_FAILED");
    });

    it("sanitizes filenames attempting directory traversal", async () => {
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPdfBuffer, "../../etc/passwd.pdf");

      expect(res.status).toBe(201);
      // Traversal characters ../ must be cleaned from original filename
      expect(res.body.file.fileName).not.toContain("..");
      expect(res.body.file.fileName).not.toContain("/");
      expect(res.body.file.fileName).toMatch(/passwd\.pdf$/);
      createdFileIds.push(res.body.file.id);
    });
  });

  // =============================================================
  // PART 2: Access Grants & Download Authorization Tests
  // =============================================================
  describe("Part 2: Access Grants & Download Authorization", () => {
    let uploadedFileId: string;

    beforeAll(async () => {
      // Upload a private file owned by User A in University A
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPdfBuffer, "confidential-budget.pdf");

      uploadedFileId = res.body.file.id;
      createdFileIds.push(uploadedFileId);
    });

    it("allows file uploader to download their own private file", async () => {
      const res = await request(app)
        .get(`/api/files/${uploadedFileId}/download`)
        .set("Authorization", `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
      expect(res.headers["x-content-type-options"]).toBe("nosniff");
      expect(res.headers["content-disposition"]).toMatch(/attachment/);
    });

    it("denies download to peer member in same university when no grant exists", async () => {
      const res = await request(app)
        .get(`/api/files/${uploadedFileId}/download`)
        .set("Authorization", `Bearer ${tokenOther}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FILE_ACCESS_DENIED");
    });

    it("allows peer member to download once an explicit FileAccessGrant is granted", async () => {
      // User A grants READ access to User Other
      await prisma.fileAccessGrant.create({
        data: {
          fileId: uploadedFileId,
          userId: userOtherMember.id,
          universityMembershipId: memberOther.id,
          permission: FilePermission.READ,
        },
      });

      const res = await request(app)
        .get(`/api/files/${uploadedFileId}/download`)
        .set("Authorization", `Bearer ${tokenOther}`);

      expect(res.status).toBe(200);
      expect(res.headers["content-type"]).toBe("application/pdf");
    });

    it("rejects download when FileAccessGrant has expired", async () => {
      // Set the grant's expiresAt in the past
      await prisma.fileAccessGrant.updateMany({
        where: {
          fileId: uploadedFileId,
          userId: userOtherMember.id,
        },
        data: {
          expiresAt: new Date(Date.now() - 60000), // 1 minute ago
        },
      });

      const res = await request(app)
        .get(`/api/files/${uploadedFileId}/download`)
        .set("Authorization", `Bearer ${tokenOther}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FILE_GRANT_EXPIRED");
    });

    it("enforces cross-tenant isolation: denies access to member of another university", async () => {
      const res = await request(app)
        .get(`/api/files/${uploadedFileId}/download`)
        .set("Authorization", `Bearer ${tokenB}`);

      // Must be 404 (does not exist in tenant B) to avoid leaking existence
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("FILE_NOT_FOUND");
    });
  });

  // =============================================================
  // PART 3: Signed Expiring Download URLs
  // =============================================================
  describe("Part 3: Signed Expiring Download Capability URLs", () => {
    let testDocId: string;

    beforeAll(async () => {
      const res = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPdfBuffer, "signed-test-doc.pdf");

      testDocId = res.body.file.id;
      createdFileIds.push(testDocId);
    });

    it("generates a signed download URL for authorized uploader", async () => {
      const res = await request(app)
        .get(`/api/files/${testDocId}/signed-url?expiresInSeconds=120`)
        .set("Authorization", `Bearer ${tokenA}`);

      expect(res.status).toBe(200);
      expect(res.body.downloadUrl).toBeDefined();
      expect(res.body.downloadUrl).toContain(`/api/files/${testDocId}/download?token=`);
      expect(res.body.expiresAt).toBeDefined();

      // Download using the capability URL without Authorization header
      const downloadRes = await request(app).get(res.body.downloadUrl);
      expect(downloadRes.status).toBe(200);
      expect(downloadRes.headers["content-type"]).toBe("application/pdf");
    });

    it("rejects signed download capability when token signature is tampered", async () => {
      const res = await request(app)
        .get(`/api/files/${testDocId}/signed-url`)
        .set("Authorization", `Bearer ${tokenA}`);

      const tamperedUrl = res.body.downloadUrl + "TAMPERED";
      const downloadRes = await request(app).get(tamperedUrl);

      expect(downloadRes.status).toBe(403);
      expect(downloadRes.body.error.code).toBe("FILE_ACCESS_DENIED");
    });
  });

  // =============================================================
  // PART 4: Message Attachment Linking & Invariant Validation
  // =============================================================
  describe("Part 4: Message Attachment Linking Invariant (Section 13)", () => {
    let validFileA: any;
    let crossTenantFileB: any;
    let conversationA: any;

    beforeAll(async () => {
      // 1. Create file in University A
      const resA = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenA}`)
        .attach("file", validPdfBuffer, "univ-a-doc.pdf");
      validFileA = resA.body.file;
      createdFileIds.push(validFileA.id);

      // 2. Create file in University B
      const resB = await request(app)
        .post("/api/files/upload")
        .set("Authorization", `Bearer ${tokenB}`)
        .attach("file", validPdfBuffer, "univ-b-doc.pdf");
      crossTenantFileB = resB.body.file;
      createdFileIds.push(crossTenantFileB.id);

      // 3. Create a conversation in University A
      conversationA = await ConversationService.createConversation(principalA, {
        title: "Attachment Security Test Conversation",
      });

      // Add userOther as participant in conversationA
      await prisma.conversationParticipant.create({
        data: {
          conversationId: conversationA.id,
          userId: userOtherMember.id,
          universityMembershipId: memberOther.id,
          role: "USER",
        },
      });
    });

    afterAll(async () => {
      if (conversationA) {
        await prisma.messageAttachment.deleteMany({
          where: { message: { conversationId: conversationA.id } },
        });
        await prisma.message.deleteMany({
          where: { conversationId: conversationA.id },
        });
        await prisma.conversation.delete({
          where: { id: conversationA.id },
        });
      }
    });

    it("allows sending a message with an authorized attachment owned by caller", async () => {
      const res = await request(app)
        .post(`/api/conversations/${conversationA.id}/messages`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          content: "Please review the attached event proposal document.",
          attachments: [validFileA.id],
        });

      expect(res.status).toBe(201);
      expect(res.body.message.attachments).toHaveLength(1);
      expect(res.body.message.attachments[0].fileId).toBe(validFileA.id);
    });

    it("rejects attaching a file belonging to another university (cross-tenant invariant)", async () => {
      const res = await request(app)
        .post(`/api/conversations/${conversationA.id}/messages`)
        .set("Authorization", `Bearer ${tokenA}`)
        .send({
          content: "Attempting to attach University B's private file",
          attachments: [crossTenantFileB.id],
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_MESSAGE_INPUT");
      expect(res.body.error.message).toMatch(/not found or belongs to another university/i);
    });

    it("rejects attaching a private file when caller has no access grant", async () => {
      const res = await request(app)
        .post(`/api/conversations/${conversationA.id}/messages`)
        .set("Authorization", `Bearer ${tokenOther}`)
        .send({
          content: "Peer attempting to attach User A's private file without a grant",
          attachments: [validFileA.id],
        });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("INVALID_MESSAGE_INPUT");
      expect(res.body.error.message).toMatch(/Caller has no active access grant/i);
    });
  });
});
