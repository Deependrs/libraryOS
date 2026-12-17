import { NextRequest } from "next/server";
import { z } from "zod";
import ExcelJS from "exceljs";
import { and, eq, isNull, sql } from "drizzle-orm";
import { withTenant } from "@/db/client";
import { students, notificationPreferences } from "@/db/schema";
import { AppError, fail, ok } from "@/lib/api-response";
import { normalizePhoneE164 } from "@/lib/phone";
import { requireTenantContext } from "@/server/auth/session";
import { assertAndIncrementQuota } from "@/server/entitlements/engine";

const importRowSchema = z.object({
  fullName: z.string().min(2).max(120),
  mobile: z.string().min(10),
  email: z.string().email().optional().or(z.literal("")),
  joiningDate: z.string().optional(),
  notes: z.string().optional(),
  whatsappOptIn: z.boolean().optional(),
});

const importJsonSchema = z.object({
  branchId: z.string().uuid(),
  mode: z.enum(["preview", "commit"]),
  rows: z.array(importRowSchema).min(1).max(2000),
});

function parseCsvText(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = line.split(",").map((c) => c.trim());
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] ?? "";
    });
    return obj;
  });
}

async function parseMultipartUpload(req: NextRequest) {
  const form = await req.formData();
  const branchId = String(form.get("branchId") || "");
  const mode = String(form.get("mode") || "preview") as "preview" | "commit";
  const file = form.get("file");
  if (!file || !(file instanceof File)) {
    throw new AppError("VALIDATION_ERROR", "CSV or Excel file is required", 400);
  }
  if (file.size <= 0 || file.size > 5 * 1024 * 1024) {
    throw new AppError("VALIDATION_ERROR", "Import file must be between 1 byte and 5 MB", 400);
  }

  let rawObjects: Array<Record<string, string>> = [];
  const fileName = file.name.toLowerCase();
  if (fileName.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    const buf = Buffer.from(await file.arrayBuffer());
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) throw new AppError("VALIDATION_ERROR", "Workbook has no sheets", 400);
    const headers: string[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell, colNumber) => {
          headers[colNumber] = String(cell.value ?? "").trim().toLowerCase();
        });
      } else {
        const obj: Record<string, string> = {};
        row.eachCell((cell, colNumber) => {
          const key = headers[colNumber];
          if (key) obj[key] = String(cell.value ?? "").trim();
        });
        if (Object.keys(obj).length > 0) rawObjects.push(obj);
      }
    });
  } else {
    rawObjects = parseCsvText(await file.text());
  }

  const rows = rawObjects.map((r) => ({
    fullName: r.full_name || r.fullname || r.name || "",
    mobile: r.mobile || r.phone || r.mobile_number || "",
    email: r.email || "",
    joiningDate: r.joining_date || r.joiningdate || undefined,
    notes: r.notes || undefined,
    whatsappOptIn: ["true", "yes", "1"].includes((r.whatsapp_opt_in || "").toLowerCase()),
  }));

  return importJsonSchema.parse({ branchId, mode, rows });
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    const parsed = contentType.includes("multipart/form-data")
      ? await parseMultipartUpload(req)
      : importJsonSchema.parse(await req.json());

    const ctx = await requireTenantContext({
      permission: "students:import",
      branchId: parsed.branchId,
    });

    const result = await withTenant(ctx.organizationId, async (tx) => {
      const existingMobiles = new Set(
        (
          await tx
            .select({ mobileE164: students.mobileE164 })
            .from(students)
            .where(and(eq(students.organizationId, ctx.organizationId), isNull(students.deletedAt)))
        ).map((s) => s.mobileE164)
      );

      const seenInBatch = new Set<string>();
      const validRows: Array<{
        rowIndex: number;
        fullName: string;
        mobileE164: string;
        email: string | null;
        joiningDate: string;
        notes: string | null;
        whatsappOptIn: boolean;
      }> = [];
      const invalidRows: Array<{ rowIndex: number; fullName: string; mobile: string; reason: string }> = [];

      parsed.rows.forEach((row, idx) => {
        try {
          const mobileE164 = normalizePhoneE164(row.mobile);
          if (existingMobiles.has(mobileE164)) {
            invalidRows.push({
              rowIndex: idx + 1,
              fullName: row.fullName,
              mobile: row.mobile,
              reason: "Duplicate mobile already exists in library",
            });
            return;
          }
          if (seenInBatch.has(mobileE164)) {
            invalidRows.push({
              rowIndex: idx + 1,
              fullName: row.fullName,
              mobile: row.mobile,
              reason: "Duplicate mobile within import file",
            });
            return;
          }
          seenInBatch.add(mobileE164);
          validRows.push({
            rowIndex: idx + 1,
            fullName: row.fullName.trim(),
            mobileE164,
            email: row.email ? row.email.trim().toLowerCase() : null,
            joiningDate:
              row.joiningDate && /^\d{4}-\d{2}-\d{2}$/.test(row.joiningDate)
                ? row.joiningDate
                : new Date().toISOString().slice(0, 10),
            notes: row.notes?.trim() ?? null,
            whatsappOptIn: Boolean(row.whatsappOptIn),
          });
        } catch (err) {
          invalidRows.push({
            rowIndex: idx + 1,
            fullName: row.fullName,
            mobile: row.mobile,
            reason: err instanceof Error ? err.message : "Invalid row",
          });
        }
      });

      if (parsed.mode === "preview") {
        return {
          mode: "preview" as const,
          totalRows: parsed.rows.length,
          validCount: validRows.length,
          invalidCount: invalidRows.length,
          validPreview: validRows.slice(0, 50),
          errors: invalidRows,
        };
      }

      if (validRows.length === 0) {
        throw new AppError("VALIDATION_ERROR", "No valid non-duplicate rows to import", 422, {
          errors: invalidRows,
        });
      }

      await assertAndIncrementQuota(tx, ctx.organizationId, "active_students", validRows.length);

      const seqRows = await tx.execute<{ student_code_prefix: string; start_seq: number }>(
        sql`UPDATE organization_settings
            SET student_next_seq = student_next_seq + ${validRows.length}
            WHERE organization_id = ${ctx.organizationId}
            RETURNING student_code_prefix, (student_next_seq - ${validRows.length}) AS start_seq`
      );
      const prefix = seqRows[0]?.student_code_prefix || "STU";
      const startSeq = Number(seqRows[0]?.start_seq || 1);

      const insertedIds: string[] = [];
      for (let i = 0; i < validRows.length; i++) {
        const r = validRows[i];
        const studentCode = `${prefix}-${String(startSeq + i).padStart(5, "0")}`;
        const [ins] = await tx
          .insert(students)
          .values({
            organizationId: ctx.organizationId,
            branchId: parsed.branchId,
            studentCode,
            fullName: r.fullName,
            mobileE164: r.mobileE164,
            whatsappE164: r.mobileE164,
            email: r.email,
            joiningDate: r.joiningDate,
            notes: r.notes,
            status: "ACTIVE",
          })
          .returning({ id: students.id });

        insertedIds.push(ins.id);
        await tx.insert(notificationPreferences).values({
          organizationId: ctx.organizationId,
          studentId: ins.id,
          whatsappOptIn: r.whatsappOptIn,
          consentCapturedAt: r.whatsappOptIn ? new Date() : null,
          preferredLanguage: "en",
        });
      }

      return {
        mode: "commit" as const,
        importedCount: insertedIds.length,
        skippedCount: invalidRows.length,
        errors: invalidRows,
      };
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
