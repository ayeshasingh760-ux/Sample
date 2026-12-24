import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireOperationsRole } from "@/lib/authz";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const revokeInput = z.object({ membershipId: z.string().uuid() });

export async function POST(request: NextRequest) {
  try {
    const { user, roles } = await requireOperationsRole();
    const input = revokeInput.safeParse(await request.json());
    if (!input.success) {
      return NextResponse.json({ error: "Select a valid user assignment." }, { status: 400 });
    }

    const admin = createSupabaseAdminClient();
    const { data: membership, error: lookupError } = await admin
      .from("memberships")
      .select("id, user_id, client_id, status, role")
      .eq("id", input.data.membershipId)
      .maybeSingle();
    if (lookupError || !membership) {
      return NextResponse.json({ error: "The access assignment was not found." }, { status: 404 });
    }
    if (membership.user_id === user.id) {
      return NextResponse.json({ error: "Ask another administrator to revoke your own access." }, { status: 400 });
    }
    if (membership.client_id === null && !roles.includes("admin")) {
      return NextResponse.json({ error: "Only an admin can revoke global operations access." }, { status: 403 });
    }
    if (membership.status === "revoked") {
      return NextResponse.json({ message: "This access was already revoked." });
    }

    const { data: revoked, error: revokeError } = await admin.rpc("revoke_membership", {
      target_membership_id: membership.id,
      acting_user_id: user.id,
    });
    if (revokeError) {
      if (revokeError.message.includes("last active admin")) {
        return NextResponse.json({ error: "The last active admin cannot be removed." }, { status: 409 });
      }
      console.error("Membership revocation failed", revokeError);
      return NextResponse.json({ error: "Access could not be revoked." }, { status: 500 });
    }
    if (!revoked) return NextResponse.json({ message: "This access was already revoked." });

    return NextResponse.json({ message: "Access revoked. Database access checks take effect immediately." });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The request could not be completed.";
    const status = message === "Authentication required." ? 401 : message.includes("permission") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
