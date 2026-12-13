import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ok, fail } from "@/lib/api-response";

const localeSchema = z.object({
  locale: z.enum(["en", "hi"]),
});

export async function POST(req: NextRequest) {
  try {
    const body = localeSchema.parse(await req.json());
    const cookieStore = await cookies();
    cookieStore.set("libraryos_locale", body.locale, {
      path: "/",
      maxAge: 365 * 24 * 60 * 60,
      sameSite: "lax",
    });
    return ok({ locale: body.locale });
  } catch (error) {
    return fail(error);
  }
}
