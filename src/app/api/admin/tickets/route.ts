import { NextRequest } from "next/server";
import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getAdminDb, withTenant } from "@/db/client";
import { supportTickets, announcements } from "@/db/schema";
import { fail, ok } from "@/lib/api-response";
import { requirePlatformAdminContext, requireTenantContext } from "@/server/auth/session";

export async function GET(req: NextRequest) {
  try {
    const scope = req.nextUrl.searchParams.get("scope");
    if (scope === "admin") {
      await requirePlatformAdminContext(false);
      const tickets = await getAdminDb()
        .select()
        .from(supportTickets)
        .orderBy(desc(supportTickets.createdAt))
        .limit(100);
      return ok({ tickets });
    }

    const ctx = await requireTenantContext({ allowSuspended: true });
    const tickets = await withTenant(ctx.organizationId, (tx) =>
      tx
        .select()
        .from(supportTickets)
        .where(eq(supportTickets.organizationId, ctx.organizationId))
        .orderBy(desc(supportTickets.createdAt))
    );
    const activeAnnouncements = await getAdminDb()
      .select()
      .from(announcements)
      .where(eq(announcements.isActive, true));

    return ok({ tickets, announcements: activeAnnouncements });
  } catch (error) {
    return fail(error);
  }
}

const createTicketSchema = z.object({
  subject: z.string().min(4).max(150),
  category: z.enum(["BILLING", "TECHNICAL", "WHATSAPP", "DATA_PRIVACY", "OTHER"]),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "URGENT"]).default("MEDIUM"),
  description: z.string().min(10).max(3000),
});

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireTenantContext({ allowSuspended: true });
    const body = createTicketSchema.parse(await req.json());

    const ticket = await withTenant(ctx.organizationId, async (tx) => {
      const [row] = await tx
        .insert(supportTickets)
        .values({
          organizationId: ctx.organizationId,
          createdByUserId: ctx.userId,
          subject: body.subject.trim(),
          category: body.category,
          priority: body.priority,
          description: body.description.trim(),
        })
        .returning();
      return row;
    });

    return ok({ ticket }, undefined, 201);
  } catch (error) {
    return fail(error);
  }
}
