import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function PortalPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) redirect("/login");

  const [
    { data: memberships, error: membershipError },
    { data: profile, error: profileError },
  ] = await Promise.all([
    supabase
      .from("memberships")
      .select("id, role, client_id, clients(id, name, is_sample)")
      .eq("user_id", user.id)
      .eq("status", "active"),
    supabase.from("users").select("display_name").eq("id", user.id).maybeSingle(),
  ]);
  if (membershipError) throw new Error("Could not load your account access.");
  if (profileError) throw new Error("Could not load your account profile.");
  const activeMemberships = memberships ?? [];
  const canAdminister = activeMemberships.some((item) =>
    ["admin", "operations_manager"].includes(item.role),
  );
  const names = new Set<string>();
  const clientNames = activeMemberships.flatMap((membership) => {
    const client = membership.clients as unknown as { name?: string; is_sample?: boolean } | null;
    if (!client?.name || names.has(client.name)) return [];
    names.add(client.name);
    return [{ name: client.name, sample: Boolean(client.is_sample) }];
  });

  return (
    <main className="portal-shell">
      <header className="topbar">
        <Link className="brand-lockup" href="/portal">
          <span className="brand-mark">m</span><span>mapzy</span>
        </Link>
        <form action="/auth/signout" method="post">
          <button className="button button-quiet" type="submit">Sign out</button>
        </form>
      </header>
      <section className="welcome-panel">
        <p className="eyebrow">MAPZY CLIENT PORTAL</p>
        <h1>Your work, clearly tracked.</h1>
        <p className="muted">
          {profile?.display_name ? `Welcome, ${profile.display_name}. ` : ""}
          Your Google Business Profile data will appear here after a connection is set up.
        </p>
      </section>
      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">YOUR ACCESS</p><h2>Businesses</h2></div>
          <span className="status-pill status-neutral">Phase 1 setup</span>
        </div>
        {clientNames.length ? (
          <div className="business-list">
            {clientNames.map((client) => (
              <article className="business-row" key={client.name}>
                <span className="business-icon" aria-hidden="true">↗</span>
                <div><strong>{client.name}</strong><p className="muted">Google data: Not available yet</p></div>
                {client.sample && <span className="sample-pill">Sample</span>}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-panel">
            <h3>No client access assigned yet</h3>
            <p className="muted">Ask your Mapzy administrator to invite you to a business.</p>
          </div>
        )}
      </section>
      {canAdminister && (
        <section className="section-block">
          <div className="section-heading">
            <div><p className="eyebrow">OPERATIONS</p><h2>Manage access</h2></div>
          </div>
          <Link className="button button-primary" href="/portal/admin">Open administration</Link>
        </section>
      )}
      <footer className="portal-footer">Mapzy is an independent service and is not affiliated with Google.</footer>
    </main>
  );
}
