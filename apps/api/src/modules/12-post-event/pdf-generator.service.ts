import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import QRCode from "qrcode";
import type { CertificateLayoutConfig } from "@eventflow/shared";

export interface GenerateCertificatePdfParams {
  recipientName: string;
  universityName: string;
  eventTitle: string;
  eventDate: string;
  certificateNumber: string;
  issueDate: string;
  certificateType: string;
  awardTitle?: string | null;
  qrVerificationUrl: string;
  layoutConfig?: Partial<CertificateLayoutConfig>;
}

export class PdfGeneratorService {
  /**
   * Generates a genuine standard printable PDF document for an issued certificate.
   * Embeds vector borders, university identity, recipient typography, and a scannable QR verification code.
   */
  static async generateCertificatePdf(
    params: GenerateCertificatePdfParams
  ): Promise<Buffer> {
    const {
      recipientName,
      universityName,
      eventTitle,
      eventDate,
      certificateNumber,
      issueDate,
      certificateType,
      awardTitle,
      qrVerificationUrl,
      layoutConfig,
    } = params;

    const pdfDoc = await PDFDocument.create();

    const isLandscape = layoutConfig?.orientation !== "PORTRAIT";
    const width = isLandscape ? 842 : 595;
    const height = isLandscape ? 595 : 842;

    const page = pdfDoc.addPage([width, height]);

    // Embed standard core fonts (requires no external font binaries)
    const fontHelvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontHelveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontTimes = await pdfDoc.embedFont(StandardFonts.TimesRoman);
    const fontTimesBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

    // Accent Colors
    const isGold = layoutConfig?.style === "GOLD" || certificateType === "ACHIEVEMENT";
    const primaryColor = isGold
      ? rgb(0.6, 0.41, 0.05) // Rich Gold #9A680C
      : rgb(0.09, 0.42, 0.39); // Deep Teal #176B63
    const charcoal = rgb(0.12, 0.16, 0.21); // #202A35
    const mutedGrey = rgb(0.38, 0.44, 0.5); // #627080
    const lightBorder = isGold ? rgb(0.88, 0.82, 0.6) : rgb(0.86, 0.93, 0.9);

    // 1. Double Border Frame
    page.drawRectangle({
      x: 20,
      y: 20,
      width: width - 40,
      height: height - 40,
      borderColor: primaryColor,
      borderWidth: 3,
    });

    page.drawRectangle({
      x: 26,
      y: 26,
      width: width - 52,
      height: height - 52,
      borderColor: lightBorder,
      borderWidth: 1,
    });

    // 2. University Heading
    const univText = universityName.toUpperCase();
    const univWidth = fontHelveticaBold.widthOfTextAtSize(univText, 14);
    page.drawText(univText, {
      x: (width - univWidth) / 2,
      y: height - 65,
      size: 14,
      font: fontHelveticaBold,
      color: primaryColor,
    });

    const subHeader = "OFFICIAL ACADEMIC CREDENTIAL OF RECOGNITION";
    const subHeaderWidth = fontHelvetica.widthOfTextAtSize(subHeader, 8);
    page.drawText(subHeader, {
      x: (width - subHeaderWidth) / 2,
      y: height - 80,
      size: 8,
      font: fontHelvetica,
      color: mutedGrey,
    });

    // 3. Certificate Title
    const titleText =
      layoutConfig?.title ||
      (certificateType === "ACHIEVEMENT"
        ? "CERTIFICATE OF EXCELLENCE"
        : certificateType === "ATTENDANCE"
        ? "CERTIFICATE OF ATTENDANCE"
        : "CERTIFICATE OF PARTICIPATION");

    const titleWidth = fontTimesBold.widthOfTextAtSize(titleText, 26);
    page.drawText(titleText, {
      x: (width - titleWidth) / 2,
      y: height - 125,
      size: 26,
      font: fontTimesBold,
      color: primaryColor,
    });

    // Divider Line
    page.drawLine({
      start: { x: width / 2 - 120, y: height - 138 },
      end: { x: width / 2 + 120, y: height - 138 },
      thickness: 1.5,
      color: primaryColor,
    });

    // 4. "This is proudly presented to"
    const presentText = "This is proudly presented to";
    const presentWidth = fontTimes.widthOfTextAtSize(presentText, 13);
    page.drawText(presentText, {
      x: (width - presentWidth) / 2,
      y: height - 170,
      size: 13,
      font: fontTimes,
      color: mutedGrey,
    });

    // 5. Recipient Name
    const nameWidth = fontTimesBold.widthOfTextAtSize(recipientName, 28);
    page.drawText(recipientName, {
      x: (width - nameWidth) / 2,
      y: height - 215,
      size: 28,
      font: fontTimesBold,
      color: charcoal,
    });

    // Underline beneath name
    page.drawLine({
      start: { x: (width - Math.max(nameWidth, 200)) / 2 - 10, y: height - 222 },
      end: { x: (width + Math.max(nameWidth, 200)) / 2 + 10, y: height - 222 },
      thickness: 0.75,
      color: lightBorder,
    });

    // 6. Body Paragraph
    const bodyText1 = `in recognition of active involvement and commendable contribution to`;
    const body1Width = fontHelvetica.widthOfTextAtSize(bodyText1, 11);
    page.drawText(bodyText1, {
      x: (width - body1Width) / 2,
      y: height - 250,
      size: 11,
      font: fontHelvetica,
      color: charcoal,
    });

    const eventTitleFormatted = `"${eventTitle}"`;
    const eventWidth = fontHelveticaBold.widthOfTextAtSize(eventTitleFormatted, 13);
    page.drawText(eventTitleFormatted, {
      x: (width - eventWidth) / 2,
      y: height - 275,
      size: 13,
      font: fontHelveticaBold,
      color: primaryColor,
    });

    const dateAndUniv = `Conducted on ${eventDate} at ${universityName}.`;
    const dateUnivWidth = fontHelvetica.widthOfTextAtSize(dateAndUniv, 10);
    page.drawText(dateAndUniv, {
      x: (width - dateUnivWidth) / 2,
      y: height - 298,
      size: 10,
      font: fontHelvetica,
      color: mutedGrey,
    });

    // 7. Award Badge if applicable
    if (awardTitle) {
      const awardBadge = `* AWARD: ${awardTitle.toUpperCase()} *`;
      const awardWidth = fontHelveticaBold.widthOfTextAtSize(awardBadge, 11);
      page.drawRectangle({
        x: (width - awardWidth) / 2 - 15,
        y: height - 340,
        width: awardWidth + 30,
        height: 24,
        color: isGold ? rgb(0.98, 0.95, 0.85) : rgb(0.9, 0.96, 0.95),
        borderColor: primaryColor,
        borderWidth: 1,
      });
      page.drawText(awardBadge, {
        x: (width - awardWidth) / 2,
        y: height - 333,
        size: 11,
        font: fontHelveticaBold,
        color: primaryColor,
      });
    }

    // 8. Signatories & Sign-off
    const signatoryName = layoutConfig?.signatoryName || "Dean of Student Affairs";
    const signatoryTitle = layoutConfig?.signatoryTitle || "Authorized Signatory";

    // Signatory 1 (Left)
    page.drawLine({
      start: { x: 70, y: 110 },
      end: { x: 250, y: 110 },
      thickness: 1,
      color: charcoal,
    });
    page.drawText(signatoryName, {
      x: 70,
      y: 95,
      size: 11,
      font: fontHelveticaBold,
      color: charcoal,
    });
    page.drawText(signatoryTitle, {
      x: 70,
      y: 82,
      size: 9,
      font: fontHelvetica,
      color: mutedGrey,
    });

    // Signatory 2 / Authority (Right-center)
    const secName = layoutConfig?.secondarySignatoryName || "Vice Chancellor / Convener";
    const secTitle = layoutConfig?.secondarySignatoryTitle || "Academic Advisory Board";
    page.drawLine({
      start: { x: 310, y: 110 },
      end: { x: 490, y: 110 },
      thickness: 1,
      color: charcoal,
    });
    page.drawText(secName, {
      x: 310,
      y: 95,
      size: 11,
      font: fontHelveticaBold,
      color: charcoal,
    });
    page.drawText(secTitle, {
      x: 310,
      y: 82,
      size: 9,
      font: fontHelvetica,
      color: mutedGrey,
    });

    // 9. QR Code (Bottom Right)
    try {
      const qrBuffer = await QRCode.toBuffer(qrVerificationUrl, {
        type: "png",
        width: 140,
        margin: 1,
        color: {
          dark: isGold ? "#9A680C" : "#176B63",
          light: "#FFFFFF",
        },
      });
      const qrImage = await pdfDoc.embedPng(qrBuffer);

      page.drawImage(qrImage, {
        x: width - 170,
        y: 65,
        width: 75,
        height: 75,
      });

      page.drawText("SCAN TO VERIFY", {
        x: width - 165,
        y: 52,
        size: 7,
        font: fontHelveticaBold,
        color: primaryColor,
      });
    } catch {
      // Fallback if QR rendering fails
    }

    // 10. Metadata Footer Bar
    page.drawText(`Certificate ID: ${certificateNumber}`, {
      x: 70,
      y: 45,
      size: 8,
      font: fontHelvetica,
      color: mutedGrey,
    });

    page.drawText(`Issued on: ${issueDate}`, {
      x: 270,
      y: 45,
      size: 8,
      font: fontHelvetica,
      color: mutedGrey,
    });

    page.drawText(`Tamper-evident digital verification provided by EventFlow SaaS`, {
      x: 70,
      y: 32,
      size: 7,
      font: fontHelvetica,
      color: mutedGrey,
    });

    const pdfBytes = await pdfDoc.save();
    return Buffer.from(pdfBytes);
  }
}
