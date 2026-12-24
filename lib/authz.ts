import "server-only";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export type PortalRole =
  | "client_owner"
  | "client_staff"
  | "operations_executive"
  | "operations_manager"
  | "admin";

export async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Authentication required.");
  return { supabase, user };
}

export async function requireOperationsRole(
  allowed: Extract<PortalRole, "operations_manager" | "admin">[] = ["operations_manager", "admin"],
) {
  const { supabase, user } = await requireUser();
  const { data: memberships, error } = await supabase
    .from("memberships")
    .select("role")
    .eq("user_id", user.id)
    .eq("status", "active")
    .is("client_id", null);

  if (error) throw new Error("Unable to verify your operations access.");
  const roles = (memberships ?? []).map((membership) => membership.role as PortalRole);
  if (!roles.some((role) => allowed.includes(role as "operations_manager" | "admin"))) {
    throw new Error("You do not have permission to perform this action.");
  }
  return { supabase, user, roles };
}
