import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireOperationsRole } from "@/lib/authz";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const invitationInput = z.object({
  email: z.string().trim().email().max(254).nullable().optional(),
  phone: z.string().trim().regex(/^\+[1-9]\d{7,14}$/).nullable().optional(),
  displayName: z.string().trim().max(100).optional().nullable(),
  role: z.enum(["client_owner", "client_staff", "operations_executive", "operations_manager", "admin"]),
  clientId: z.string().uuid().nullable().optional(),
  locationIds: z.array(z.string().uuid()).max(100).default([]).transform((ids) => [...new Set(ids)]),
}).refine((value) => Boolean(value.email) !== Boolean(value.phone), {
  message: "Provide exactly one email address or phone number.",
}).refine((value) => {
  const globalRole = value.role === "admin" || value.role === "operations_manager";
  return globalRole ? !value.clientId && value.locationIds.length === 0 : Boolean(value.clientId);
}, {
  message: "Client roles need one client; global operations roles must not have a client assignment.",
});

export async function POST(request: NextRequest) {
  try {
    const { user, roles } = await requireOperationsRole();
    const input = invitationInput.safeParse(await request.json());
    if (!input.success) {
      return NextResponse.json({ error: "Check the email, role, client and location selections." }, { status: 400 });
    }
    const { email, phone, displayName, role, clientId, locationIds } = input.data;
    const isGlobalRole = role === "admin" || role === "operations_manager";
    if (!isGlobalRole && !clientId) {
      return NextResponse.json({ error: "Choose a client for this role." }, { status: 400 });
    }
    if (isGlobalRole && !roles.includes("admin")) {
      return NextResponse.json({ error: "Only an admin can invite global operations roles." }, { status: 403 });
    }
    if (role === "client_staff" && locationIds.length === 0) {
      return NextResponse.json({ error: "Assign at least one location to client staff." }, { status: 400 });
    }
    const admin = createSupabaseAdminClient();
    if (clientId) {
      const { data: client, error: clientError } = await admin
        .from("clients").select("id").eq("id", clientId).maybeSingle();
      if (clientError || !client) {
        return NextResponse.json({ error: "The selected client is unavailable." }, { status: 404 });
      }
    }
    if (clientId && locationIds.length) {
      const { data: locations, error: locationsError } = await admin
        .from("locations").select("id").eq("client_id", clientId).in("id", locationIds);
      if (locationsError || locations?.length !== new Set(locationIds).size) {
        return NextResponse.json({ error: "Every selected location must belong to this client." }, { status: 400 });
      }
    }

    const normalizedEmail = email?.toLowerCase();
    if (!normalizedEmail && !phone) {
      return NextResponse.json({ error: "Provide an email address or phone number." }, { status: 400 });
    }
    let existingUserId: string | undefined;
    if (normalizedEmail) {
      const { data: existingUser, error: lookupError } = await admin
        .from("users").select("id").eq("email", normalizedEmail).maybeSingle();
      if (lookupError) {
        console.error("Invite account lookup failed", lookupError);
        return NextResponse.json({ error: "The invitation could not be prepared." }, { status: 500 });
      }
      existingUserId = existingUser?.id;
    } else if (phone) {
      const { data: existingUser, error: lookupError } = await admin
        .from("users").select("id").eq("phone", phone).maybeSingle();
      if (lookupError) {
        console.error("Invite account lookup failed", lookupError);
        return NextResponse.json({ error: "The invitation could not be prepared." }, { status: 500 });
      }
      existingUserId = existingUser?.id;
    }

    let userId = existingUserId;
    let createdByInvite = false;
    if (!userId) {
      if (normalizedEmail) {
        const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;
        if (!siteUrl) {
          return NextResponse.json({ error: "The portal callback URL is not configured." }, { status: 500 });
        }
        const { data, error: inviteError } = await admin.auth.admin.inviteUserByEmail(normalizedEmail, {
          redirectTo: new URL("/auth/confirm", siteUrl).toString(),
          data: displayName ? { full_name: displayName } : {},
        });
        if (inviteError || !data.user) {
          console.error("Email invitation failed", inviteError);
          return NextResponse.json({ error: "The email invitation could not be sent." }, { status: 502 });
        }
        userId = data.user.id;
      } else if (phone) {
        const { data, error: createError } = await admin.auth.admin.createUser({
          phone,
          phone_confirm: false,
          user_metadata: displayName ? { full_name: displayName } : {},
        });
        if (createError || !data.user) {
          console.error("Phone invite account creation failed", createError);
          return NextResponse.json({ error: "The phone invitation could not be prepared." }, { status: 502 });
        }
        userId = data.user.id;
        const { error: smsError } = await admin.auth.signInWithOtp({
          phone,
          options: { shouldCreateUser: false },
        });
        if (smsError) {
          const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
          console.error("Phone invite delivery failed", { smsError, cleanupError });
          return NextResponse.json({ error: "The SMS invitation could not be sent; the unassigned account was removed." }, { status: 502 });
        }
      }
      createdByInvite = true;
    }
    if (!userId) {
      return NextResponse.json({ error: "The invited account was not created." }, { status: 500 });
    }

    const assignment = isGlobalRole
      ? await admin.rpc("assign_global_membership", {
          target_user_id: userId,
          target_role: role,
          target_invited_by: user.id,
        })
      : await admin.rpc("assign_membership", {
          target_user_id: userId,
          target_client_id: clientId,
          target_role: role,
          target_invited_by: user.id,
          target_location_ids: role === "client_staff" ? locationIds : [],
        });
    const { data: membershipId, error: membershipError } = assignment;
    if (membershipError || !membershipId) {
      if (createdByInvite) {
        const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
        console.error("Membership creation failed after invitation", { membershipError, cleanupError });
      } else {
        console.error("Membership assignment failed", membershipError);
      }
      return NextResponse.json({ error: "Access could not be assigned; no invitation was completed." }, { status: 500 });
    }

    return NextResponse.json({
      message: createdByInvite
        ? phone
          ? "SMS code sent and client access assigned."
          : "Email invitation sent and client access assigned."
        : `Access assigned to the existing account. They can now sign in by ${phone ? "phone" : "email"}.`,
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The request could not be completed.";
    const status = message === "Authentication required." ? 401 : message.includes("permission") ? 403 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
