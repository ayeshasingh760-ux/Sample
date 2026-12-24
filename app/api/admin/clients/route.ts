import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireOperationsRole } from "@/lib/authz";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const clientInput = z.object({
  name: z.string().trim().min(1).max(160),
  locations: z.array(z.string().trim().min(1).max(160)).min(1).max(100),
});

export async function POST(request: NextRequest) {
  try {
    const { user } = await requireOperationsRole();
    const input = clientInput.safeParse(await request.json());
    if (!input.success) {
      return NextResponse.json({ error: "Enter a client name and at least one location." }, { status: 400 });
    }
    const admin = createSupabaseAdminClient();
    const { error: createError } = await admin.rpc("create_client_with_locations", {
      client_name: input.data.name,
      location_names: input.data.locations,
      acting_user_id: user.id,
    });
    if (createError) {
      console.error("Client and location creation failed", createError);
      return NextResponse.json({ error: "Client and locations could not be created." }, { status: 500 });
    }

    return NextResponse.json({ message: "Client and locations created." }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The request could not be completed.";
    const status = message === "Authentication required." ? 401 : message.includes("permission") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
