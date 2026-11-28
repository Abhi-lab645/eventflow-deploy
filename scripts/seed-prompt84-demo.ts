import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import {
  prisma,
  FeedbackQuestionType,
} from "@eventflow/db";
import { PdfGeneratorService } from "../apps/api/src/modules/12-post-event/pdf-generator.service";

async function main() {
  console.log("Seeding Prompt 84 Verifiable Digital Certificates & Feedback Demo Data...");

  const univ = await prisma.university.findFirstOrThrow({
    where: { slug: "iit-bengaluru" },
  });

  const event = await prisma.event.findFirstOrThrow({
    where: { id: "986d9148-f555-4742-8fad-e722d632b121" },
  });

  const rohan = await prisma.user.findFirstOrThrow({
    where: { email: "student.rohan@iitb.ac.in" },
    include: { memberships: { where: { universityId: univ.id } } },
  });

  const vikram = await prisma.user.findFirstOrThrow({
    where: { email: "student.vikram@iitb.ac.in" },
    include: { memberships: { where: { universityId: univ.id } } },
  });

  const rohanMem = rohan.memberships[0];
  const vikramMem = vikram.memberships[0];

  // 1. Seed or find Certificate Templates
  let templateClassic = await prisma.certificateTemplate.findFirst({
    where: { universityId: univ.id, name: "IITB Standard Participation Certificate" },
  });
  if (!templateClassic) {
    templateClassic = await prisma.certificateTemplate.create({
      data: {
        universityId: univ.id,
        name: "IITB Standard Participation Certificate",
        description: "Official institutional certificate of participation for university summits and workshops.",
        layoutConfig: {
          orientation: "LANDSCAPE",
          style: "CLASSIC",
          title: "Certificate of Participation",
          bodyTemplate: "This is to certify that {{recipientName}} has actively participated in {{eventTitle}} conducted at {{universityName}}.",
          signatoryName: "Dr. Suresh Kumar",
          signatoryTitle: "Dean of Student Affairs",
          accentColor: "#176B63",
          showQrCode: true,
          showIssueDate: true,
          showCertificateNumber: true,
        },
        status: "ACTIVE",
      },
    });
    console.log("Created Classic Template:", templateClassic.id);
  }

  let templateExcellence = await prisma.certificateTemplate.findFirst({
    where: { universityId: univ.id, name: "National Championship Excellence & Achievement" },
  });
  if (!templateExcellence) {
    templateExcellence = await prisma.certificateTemplate.create({
      data: {
        universityId: univ.id,
        name: "National Championship Excellence & Achievement",
        description: "Prestigious certificate awarded to podium winners, finalists, and outstanding technical innovators.",
        layoutConfig: {
          orientation: "LANDSCAPE",
          style: "MODERN",
          title: "Certificate of Excellence",
          bodyTemplate: "In recognition of outstanding technical innovation and superior performance in {{eventTitle}}.",
          signatoryName: "Prof. K. Radhakrishnan",
          signatoryTitle: "Director & Patron",
          accentColor: "#71357B",
          showQrCode: true,
          showIssueDate: true,
          showCertificateNumber: true,
        },
        status: "ACTIVE",
      },
    });
    console.log("Created Excellence Template:", templateExcellence.id);
  }

  // 2. Storage Setup for Generated PDFs
  const uploadDir = path.resolve(process.cwd(), "uploads");
  await fs.mkdir(uploadDir, { recursive: true });

  // 3. Issue Achievement Certificate for Rohan
  let certRohan = await prisma.certificate.findFirst({
    where: { eventId: event.id, recipientUserId: rohan.id, certificateType: "ACHIEVEMENT" },
  });
  if (!certRohan) {
    const certNum = `CERT-ROBO-ACHV-${Date.now().toString().slice(-4)}`;
    const token = crypto.randomBytes(24).toString("hex");
    const webUrl = process.env.WEB_URL || "http://localhost:3000";
    const qrUrl = `${webUrl}/verify/certificate/${token}`;

    const pdfBuffer = await PdfGeneratorService.generateCertificatePdf({
      recipientName: rohan.fullName,
      eventTitle: event.title,
      universityName: univ.name,
      certificateNumber: certNum,
      certificateType: "ACHIEVEMENT",
      awardTitle: "1st Place Grand Champion - Autonomous Quadcopter Navigation",
      issueDate: new Date(),
      template: {
        orientation: "LANDSCAPE",
        style: "MODERN",
        title: "Certificate of Excellence",
        bodyTemplate: (templateExcellence.layoutConfig as any)?.bodyTemplate || "In recognition of excellence.",
        signatoryName: (templateExcellence.layoutConfig as any)?.signatoryName || "Director",
        signatoryTitle: (templateExcellence.layoutConfig as any)?.signatoryTitle || "IIT Bengaluru",
        accentColor: "#71357B",
        showQrCode: true,
        showIssueDate: true,
        showCertificateNumber: true,
      },
      qrVerificationUrl: qrUrl,
    });

    const fileStoragePath = path.join(uploadDir, `cert_${certNum}.pdf`);
    await fs.writeFile(fileStoragePath, pdfBuffer);

    // Create file record
    const file = await prisma.file.create({
      data: {
        universityId: univ.id,
        uploadedByUserId: rohan.id,
        fileName: `${certNum}.pdf`,
        fileKey: `cert_${token}.pdf`,
        fileSizeBytes: BigInt(pdfBuffer.length),
        mimeType: "application/pdf",
        storageProvider: "LOCAL",
        storagePath: fileStoragePath,
        isPublic: true,
      },
    });

    certRohan = await prisma.certificate.create({
      data: {
        universityId: univ.id,
        eventId: event.id,
        certificateTemplateId: templateExcellence.id,
        recipientUserId: rohan.id,
        recipientMembershipId: rohanMem.id,
        recipientName: rohan.fullName,
        certificateNumber: certNum,
        certificateType: "ACHIEVEMENT",
        status: "ISSUED",
        verificationToken: token,
        issueDate: new Date(),
        fileId: file.id,
        metadata: { awardTitle: "1st Place Grand Champion - Autonomous Quadcopter Navigation" },
      },
    });
    console.log("Issued Achievement Certificate for Rohan:", certRohan.certificateNumber);
  }

  // 4. Issue Participation Certificate for Vikram
  let certVikram = await prisma.certificate.findFirst({
    where: { eventId: event.id, recipientUserId: vikram.id, certificateType: "PARTICIPATION" },
  });
  if (!certVikram) {
    const certNum = `CERT-ROBO-PART-${Date.now().toString().slice(-4)}`;
    const token = crypto.randomBytes(24).toString("hex");
    const webUrl = process.env.WEB_URL || "http://localhost:3000";
    const qrUrl = `${webUrl}/verify/certificate/${token}`;

    const pdfBuffer = await PdfGeneratorService.generateCertificatePdf({
      recipientName: vikram.fullName,
      eventTitle: event.title,
      universityName: univ.name,
      certificateNumber: certNum,
      certificateType: "PARTICIPATION",
      issueDate: new Date(),
      template: {
        orientation: "LANDSCAPE",
        style: "CLASSIC",
        title: "Certificate of Participation",
        bodyTemplate: (templateClassic.layoutConfig as any)?.bodyTemplate || "Certificate of participation.",
        signatoryName: (templateClassic.layoutConfig as any)?.signatoryName || "Dean of Student Affairs",
        signatoryTitle: (templateClassic.layoutConfig as any)?.signatoryTitle || "IIT Bengaluru",
        accentColor: "#176B63",
        showQrCode: true,
        showIssueDate: true,
        showCertificateNumber: true,
      },
      qrVerificationUrl: qrUrl,
    });

    const fileStoragePath = path.join(uploadDir, `cert_${certNum}.pdf`);
    await fs.writeFile(fileStoragePath, pdfBuffer);

    const file = await prisma.file.create({
      data: {
        universityId: univ.id,
        uploadedByUserId: vikram.id,
        fileName: `${certNum}.pdf`,
        fileKey: `cert_${token}.pdf`,
        fileSizeBytes: BigInt(pdfBuffer.length),
        mimeType: "application/pdf",
        storageProvider: "LOCAL",
        storagePath: fileStoragePath,
        isPublic: true,
      },
    });

    certVikram = await prisma.certificate.create({
      data: {
        universityId: univ.id,
        eventId: event.id,
        certificateTemplateId: templateClassic.id,
        recipientUserId: vikram.id,
        recipientMembershipId: vikramMem.id,
        recipientName: vikram.fullName,
        certificateNumber: certNum,
        certificateType: "PARTICIPATION",
        status: "ISSUED",
        verificationToken: token,
        issueDate: new Date(),
        fileId: file.id,
        metadata: {},
      },
    });
    console.log("Issued Participation Certificate for Vikram:", certVikram.certificateNumber);
  }

  // 5. Seed Feedback Form
  let form = await prisma.feedbackForm.findFirst({
    where: { eventId: event.id },
    include: { questions: true },
  });

  if (!form) {
    form = await prisma.feedbackForm.create({
      data: {
        universityId: univ.id,
        eventId: event.id,
        title: "Championship Participant Feedback & Experience Survey",
        description: "Help the organizing committee evaluate event execution, workshop quality, and competition logistics.",
        isActive: true,
        isPublished: true,
        isAnonymous: false,
        allowMultiple: false,
        publishedAt: new Date(),
        questions: {
          create: [
            {
              sequenceOrder: 1,
              questionType: FeedbackQuestionType.RATING,
              questionText: "How would you rate the overall event organization and venue facilities?",
              isRequired: true,
            },
            {
              sequenceOrder: 2,
              questionType: FeedbackQuestionType.NPS,
              questionText: "How likely are you to recommend participating in next year's Championship to colleagues? (0-10)",
              isRequired: true,
            },
            {
              sequenceOrder: 3,
              questionType: FeedbackQuestionType.TEXT,
              questionText: "What was the highlight or most rewarding technical challenge of the competition?",
              isRequired: false,
            },
            {
              sequenceOrder: 4,
              questionType: FeedbackQuestionType.MULTIPLE_CHOICE,
              questionText: "Which aspect of event operations would you prioritize for enhancement?",
              isRequired: false,
              options: [
                { label: "Hardware & sensor lab access", value: "hardware" },
                { label: "Judging criteria transparency", value: "judging" },
                { label: "Catering & refreshments", value: "catering" },
                { label: "Networking sessions with sponsors", value: "networking" },
              ],
            },
          ],
        },
      },
      include: { questions: true },
    });
    console.log("Created Feedback Form:", form.id);
  }

  // 6. Seed Sample Responses if fewer than 3
  const existingResponses = await prisma.feedbackResponse.count({ where: { feedbackFormId: form.id } });
  if (existingResponses === 0) {
    const qRating = form.questions.find((q) => q.questionType === FeedbackQuestionType.RATING);
    const qNps = form.questions.find((q) => q.questionType === FeedbackQuestionType.NPS);
    const qText = form.questions.find((q) => q.questionType === FeedbackQuestionType.TEXT);
    const qMcq = form.questions.find((q) => q.questionType === FeedbackQuestionType.MULTIPLE_CHOICE);

    // Response 1: Rohan (Promoter, 5 star)
    await prisma.feedbackResponse.create({
      data: {
        feedbackFormId: form.id,
        userId: rohan.id,
        answers: {
          create: [
            ...(qRating ? [{ feedbackQuestionId: qRating.id, ratingValue: 5 }] : []),
            ...(qNps ? [{ feedbackQuestionId: qNps.id, ratingValue: 10 }] : []),
            ...(qText ? [{ feedbackQuestionId: qText.id, answerText: "The autonomous drone obstacle course was world-class!" }] : []),
            ...(qMcq ? [{ feedbackQuestionId: qMcq.id, selectedOptions: ["networking"] }] : []),
          ],
        },
      },
    });

    // Response 2: Vikram (Promoter, 5 star)
    await prisma.feedbackResponse.create({
      data: {
        feedbackFormId: form.id,
        userId: vikram.id,
        answers: {
          create: [
            ...(qRating ? [{ feedbackQuestionId: qRating.id, ratingValue: 5 }] : []),
            ...(qNps ? [{ feedbackQuestionId: qNps.id, ratingValue: 9 }] : []),
            ...(qText ? [{ feedbackQuestionId: qText.id, answerText: "Great jury feedback during final presentation round." }] : []),
            ...(qMcq ? [{ feedbackQuestionId: qMcq.id, selectedOptions: ["hardware"] }] : []),
          ],
        },
      },
    });

    // Response 3: Anonymous Attendee (Passive, 4 star)
    await prisma.feedbackResponse.create({
      data: {
        feedbackFormId: form.id,
        userId: null,
        answers: {
          create: [
            ...(qRating ? [{ feedbackQuestionId: qRating.id, ratingValue: 4 }] : []),
            ...(qNps ? [{ feedbackQuestionId: qNps.id, ratingValue: 8 }] : []),
            ...(qText ? [{ feedbackQuestionId: qText.id, answerText: "Very smooth registration and check-in experience." }] : []),
            ...(qMcq ? [{ feedbackQuestionId: qMcq.id, selectedOptions: ["judging"] }] : []),
          ],
        },
      },
    });

    // Response 4: Anonymous Attendee (Promoter, 5 star)
    await prisma.feedbackResponse.create({
      data: {
        feedbackFormId: form.id,
        userId: null,
        answers: {
          create: [
            ...(qRating ? [{ feedbackQuestionId: qRating.id, ratingValue: 5 }] : []),
            ...(qNps ? [{ feedbackQuestionId: qNps.id, ratingValue: 10 }] : []),
            ...(qText ? [{ feedbackQuestionId: qText.id, answerText: "Superb hackathon track organization." }] : []),
            ...(qMcq ? [{ feedbackQuestionId: qMcq.id, selectedOptions: ["networking"] }] : []),
          ],
        },
      },
    });

    console.log("Seeded 4 realistic feedback responses.");
  }

  console.log("Demo seed complete!");
}

main()
  .catch((e) => {
    console.error("Error seeding:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
