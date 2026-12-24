import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import AdminConsole from "./admin-console";

export const dynamic = "force-dynamic";

type ClientRow = {
  id: string;
  name: string;
  is_sample: boolean;
  locations: { id: string; name: string; is_sample: boolean }[];
  memberships: {
    id: string;
    user_id: string;
    role: string;
    status: string;
    users: { email: string | null; display_name: string | null } | null;
  }[];
};

type GlobalMembership = {
  id: string;
  user_id: string;
  role: string;
  status: string;
  users: { email: string | null; display_name: string | null } | null;
};

function normalizeProfile(
  profile: { email: string | null; display_name: string | null } |
    { email: string | null; display_name: string | null }[] |
    null,
) {
  return Array.isArray(profile) ? profile[0] ?? null : profile;
}

export default async function AdminPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const { data: memberships, error: roleError } = await supabase
    .from("memberships")
    .select("role")
    .eq("user_id", user.id)
    .eq("status", "active")
    .is("client_id", null);
  if (roleError) throw new Error("Unable to verify your operations permissions.");
  if (!memberships?.some(({ role }) => role === "admin" || role === "operations_manager")) {
    redirect("/portal");
  }

  const { data: clients, error: clientsError } = await supabase
    .from("clients")
    .select("id, name, is_sample, locations(id, name, is_sample), memberships(id, user_id, role, status, users(email, display_name))")
    .order("created_at", { ascending: false });
  if (clientsError) throw new Error("Unable to load the client list.");

  const { data: globalMemberships, error: globalMembershipsError } = await supabase
    .from("memberships")
    .select("id, user_id, role, status, users(email, display_name)")
    .is("client_id", null);
  if (globalMembershipsError) throw new Error("Unable to load operations access.");

  const clientRows: ClientRow[] = (clients ?? []).map((client) => ({
    id: client.id,
    name: client.name,
    is_sample: client.is_sample,
    locations: client.locations,
    memberships: client.memberships.map((membership) => ({
      ...membership,
      users: normalizeProfile(membership.users),
    })),
  }));
  const globalMembershipRows: GlobalMembership[] = (globalMemberships ?? []).map((membership) => ({
    ...membership,
    users: normalizeProfile(membership.users),
  }));

  return (
    <AdminConsole
      clients={clientRows}
      isAdmin={memberships.some(({ role }) => role === "admin")}
      globalMemberships={globalMembershipRows}
    />
  );
}
