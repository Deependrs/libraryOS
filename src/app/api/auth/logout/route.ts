import { ok, fail } from "@/lib/api-response";
import { revokeCurrentSession } from "@/server/auth/session";

export async function POST() {
  try {
    await revokeCurrentSession();
    return ok({ loggedOut: true });
  } catch (error) {
    return fail(error);
  }
}
