function normalizeWhatsappPhone(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.startsWith("0") && digits.length === 11) return `91${digits.slice(1)}`;
  return digits;
}

/**
 * Builds a pre-filled WhatsApp click-to-chat URL (`https://wa.me/...`) containing
 * a ready-to-send fee reminder message and a direct student payment/renewal link.
 */
export function buildDueWhatsappLink(params: {
  studentName: string;
  studentMobile: string;
  libraryName?: string;
  branchName?: string;
  planName: string;
  endDate: string;
  duePaise: number;
  origin?: string;
}): string {
  const digits = params.studentMobile.replace(/\D/g, "");
  const waPhone = normalizeWhatsappPhone(params.studentMobile);

  const last10 = digits.slice(-10);
  const baseUrl =
    params.origin ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const payLink = baseUrl
    ? `${baseUrl}/student/login${last10 ? `?mobile=${encodeURIComponent(last10)}` : ""}`
    : `/student/login${last10 ? `?mobile=${encodeURIComponent(last10)}` : ""}`;

  const amountRupees = Math.round(Number(params.duePaise || 0) / 100);
  const libLabel = [params.libraryName, params.branchName].filter(Boolean).join(" - ") || "Library";

  const message = [
    `Namaste ${params.studentName},`,
    `Your library fee of ₹${amountRupees.toLocaleString("en-IN")} for ${params.planName} (${libLabel}) is due (Last Date: ${params.endDate}).`,
    `Please pay using the link below or at the library desk to keep your seat active:`,
    payLink,
  ].join("\n\n");

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}

/**
 * Builds a pre-filled WhatsApp click-to-chat URL (`https://wa.me/...`) sending
 * the public Student Registration page URL directly to the enquiring student's WhatsApp.
 */
export function buildStudentRegisterWhatsappLink(params: {
  studentName: string;
  studentMobile: string;
  libraryName?: string;
  branchName?: string;
  joinPath: string;
  origin?: string;
}): string {
  const waPhone = normalizeWhatsappPhone(params.studentMobile);
  const baseUrl =
    params.origin ||
    (typeof window !== "undefined" ? window.location.origin : "");
  const registerUrl =
    params.joinPath.startsWith("http") || !baseUrl
      ? params.joinPath
      : `${baseUrl}${params.joinPath.startsWith("/") ? "" : "/"}${params.joinPath}`;

  const libLabel = [params.libraryName, params.branchName].filter(Boolean).join(" - ") || "our library";

  const message = [
    `Namaste ${params.studentName},`,
    `Welcome to ${libLabel}! Please complete your student registration form using the link below:`,
    registerUrl,
  ].join("\n\n");

  return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
}
