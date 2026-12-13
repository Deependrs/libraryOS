import { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api-response";
import { requireTenantContext } from "@/server/auth/session";
import { queueAndSendWhatsappMessage } from "@/server/whatsapp/service";

const sendSchema = z.object({
  branchId: z.string().uuid(),
  studentId: z.string().uuid(),
  templateKey: z.string().min(2).max(60),
  language: z.enum(["en", "hi"]).optional(),
  variables: z.array(z.string()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const body = sendSchema.parse(await req.json());
    const ctx = await requireTenantContext({ permission: "whatsapp:send", branchId: body.branchId });
    const idempotencyKey =
      req.headers.get("idempotency-key") ||
      `manual:${ctx.organizationId}:${body.studentId}:${body.templateKey}:${Date.now()}`;

    const result = await queueAndSendWhatsappMessage({
      organizationId: ctx.organizationId,
      branchId: body.branchId,
      studentId: body.studentId,
      templateKey: body.templateKey,
      language: body.language,
      idempotencyKey,
      variables: body.variables,
    });

    return ok(result);
  } catch (error) {
    return fail(error);
  }
}
