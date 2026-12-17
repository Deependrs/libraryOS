import PDFDocument from "pdfkit";
import fs from "node:fs";
import path from "node:path";
import { formatINR, formatISTDate } from "@/lib/phone";

export interface ReceiptSnapshot {
  receiptNumber: string;
  issuedAt: string;
  organizationName: string;
  organizationGstin?: string | null;
  branchName: string;
  branchAddress: string;
  studentName: string;
  studentCode: string;
  studentMobile: string;
  amountPaise: number;
  paymentMethod: string;
  verificationSource: string;
  externalReference?: string | null;
  allocations: Array<{
    planName: string;
    allocatedPaise: number;
    period: string;
  }>;
}

const LABELS = {
  en: {
    title: "FEE PAYMENT RECEIPT",
    receiptNo: "Receipt No",
    date: "Date (IST)",
    student: "Student",
    studentId: "Student ID",
    mobile: "Mobile",
    branch: "Branch",
    method: "Payment Mode",
    verification: "Verification",
    reference: "Reference / UTR",
    description: "Membership / Description",
    period: "Period",
    amount: "Amount",
    totalPaid: "Total Paid",
    manualNote: "Manually recorded by library staff",
    gatewayNote: "Verified via payment gateway",
    footer: "Computer-generated receipt by ChapterAtoZ Libraries (ChapterAtoZ)",
  },
  hi: {
    title: "शुल्क भुगतान रसीद",
    receiptNo: "रसीद संख्या",
    date: "दिनांक (IST)",
    student: "छात्र का नाम",
    studentId: "छात्र आईडी",
    mobile: "मोबाइल",
    branch: "शाखा",
    method: "भुगतान का माध्यम",
    verification: "सत्यापन",
    reference: "संदर्भ / UTR",
    description: "सदस्यता विवरण",
    period: "अवधि",
    amount: "राशि",
    totalPaid: "कुल भुगतान",
    manualNote: "लाइब्रेरी स्टाफ द्वारा दर्ज",
    gatewayNote: "पेमेंट गेटवे द्वारा सत्यापित",
    footer: "ChapterAtoZ Libraries द्वारा जनित रसीद",
  },
};

export async function generateReceiptPdfBuffer(
  snapshot: ReceiptSnapshot,
  language: "en" | "hi"
): Promise<Buffer> {
  const labels = LABELS[language];
  const devanagariFontPath = path.resolve(
    process.cwd(),
    "assets/fonts/NotoSansDevanagari-Regular.ttf"
  );
  const latinFontPath = path.resolve(process.cwd(), "assets/fonts/NotoSans-Regular.ttf");

  const doc = new PDFDocument({ size: "A4", margin: 48 });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });

  if (language === "hi" && fs.existsSync(devanagariFontPath)) {
    doc.registerFont("BodyFont", devanagariFontPath);
    doc.font("BodyFont");
  } else if (fs.existsSync(latinFontPath)) {
    doc.registerFont("BodyFont", latinFontPath);
    doc.font("BodyFont");
  } else {
    doc.font("Helvetica");
  }

  doc.fontSize(18).text(snapshot.organizationName, { align: "left" });
  doc.fontSize(10).fillColor("#475569").text(`${snapshot.branchName} — ${snapshot.branchAddress}`);
  if (snapshot.organizationGstin) {
    doc.text(`GSTIN: ${snapshot.organizationGstin}`);
  }

  doc.moveDown(1);
  doc.fontSize(14).fillColor("#0f172a").text(labels.title, { underline: true });
  doc.moveDown(0.6);

  doc.fontSize(10);
  doc.text(`${labels.receiptNo}: ${snapshot.receiptNumber}`);
  doc.text(`${labels.date}: ${formatISTDate(snapshot.issuedAt, language)}`);
  doc.text(`${labels.student}: ${snapshot.studentName} (${labels.studentId}: ${snapshot.studentCode})`);
  doc.text(`${labels.mobile}: ${snapshot.studentMobile}`);
  doc.text(`${labels.method}: ${snapshot.paymentMethod}`);
  doc.text(
    `${labels.verification}: ${
      snapshot.verificationSource === "GATEWAY_VERIFIED" ? labels.gatewayNote : labels.manualNote
    }`
  );
  if (snapshot.externalReference) {
    doc.text(`${labels.reference}: ${snapshot.externalReference}`);
  }

  doc.moveDown(1);
  doc.fontSize(11).text(`${labels.description} | ${labels.period} | ${labels.amount}`);
  doc.moveTo(48, doc.y + 4).lineTo(547, doc.y + 4).stroke("#cbd5e1");
  doc.moveDown(0.5);

  doc.fontSize(10);
  if (snapshot.allocations.length === 0) {
    doc.text(`Library Fee Payment — ${formatINR(snapshot.amountPaise, language)}`);
  } else {
    for (const item of snapshot.allocations) {
      doc.text(`${item.planName} | ${item.period} | ${formatINR(item.allocatedPaise, language)}`);
    }
  }

  doc.moveDown(1);
  doc.fontSize(13).text(`${labels.totalPaid}: ${formatINR(snapshot.amountPaise, language)}`, {
    align: "right",
  });

  doc.moveDown(2);
  doc.fontSize(9).fillColor("#64748b").text(labels.footer, { align: "center" });

  doc.end();
  return done;
}
