"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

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

export default function AdminConsole({
  clients,
  globalMemberships,
  isAdmin,
}: {
  clients: ClientRow[];
  globalMemberships: GlobalMembership[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [inviteMethod, setInviteMethod] = useState<"email" | "phone">("email");
  const [selectedClientId, setSelectedClientId] = useState("");
  const [inviteRole, setInviteRole] = useState("client_owner");

  async function submit(
    event: FormEvent<HTMLFormElement>,
    endpoint: string,
    payload: (form: FormData) => Record<string, unknown>,
  ) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload(new FormData(form))),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "The request could not be completed.");
      setNotice(result.message ?? "Saved.");
      form.reset();
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "The request could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  async function revokeMembership(membershipId: string) {
    if (!window.confirm("Revoke this person's access now? Their next data request will be denied.")) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch("/api/admin/memberships/revoke", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ membershipId }),
      });
      const result = await response.json() as { error?: string; message?: string };
      if (!response.ok) throw new Error(result.error ?? "Access could not be revoked.");
      setNotice(result.message ?? "Access revoked.");
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Access could not be revoked.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="portal-shell">
      <header className="topbar">
        <Link className="brand-lockup" href="/portal">
          <span className="brand-mark">m</span><span>mapzy</span>
        </Link>
        <Link className="button button-quiet" href="/portal">Back to portal</Link>
      </header>
      <section className="welcome-panel">
        <p className="eyebrow">OPERATIONS · PHASE 1</p>
        <h1>Client administration</h1>
        <p className="muted">Create clients and locations, then send role-based, invite-only access.</p>
      </section>

      {notice && <p aria-live="polite" className="form-message admin-notice">{notice}</p>}

      <section className="admin-grid section-block">
        <article className="admin-card">
          <p className="eyebrow">CLIENT SETUP</p>
          <h2>Add a client</h2>
          <p className="muted">Add one or more locations. Enter each location name on its own line.</p>
          <form
            className="stack-form"
            onSubmit={(event) => submit(event, "/api/admin/clients", (form) => ({
              name: form.get("name"),
              locations: String(form.get("locations") ?? "").split("\n").map((name) => name.trim()).filter(Boolean),
            }))}
          >
            <label htmlFor="client-name">Business or client name</label>
            <input id="client-name" maxLength={160} name="name" required />
            <label htmlFor="location-names">Locations</label>
            <textarea id="location-names" name="locations" placeholder={"Downtown\nWestside"} required rows={4} />
            <button className="button button-primary" disabled={busy} type="submit">Create client</button>
          </form>
        </article>

        <article className="admin-card">
          <p className="eyebrow">INVITE & ASSIGN</p>
          <h2>Invite a teammate</h2>
          <p className="muted">Executives are assigned to the selected client. Staff are limited to selected locations.</p>
          <form
            className="stack-form"
            onSubmit={(event) => submit(event, "/api/admin/invitations", (form) => ({
              email: inviteMethod === "email" ? form.get("email") : null,
              phone: inviteMethod === "phone" ? form.get("phone") : null,
              role: inviteRole,
              clientId: inviteRole === "admin" || inviteRole === "operations_manager" ? null : form.get("clientId"),
              locationIds: inviteRole === "client_staff" ? form.getAll("locationIds") : [],
              displayName: form.get("displayName"),
            }))}
          >
            <label htmlFor="invite-name">Name (optional)</label>
            <input id="invite-name" maxLength={100} name="displayName" />
            <label htmlFor="invite-method">Invitation method</label>
            <select
              id="invite-method"
              onChange={(event) => setInviteMethod(event.target.value as "email" | "phone")}
              value={inviteMethod}
            >
              <option value="email">Email</option>
              <option value="phone">Phone (SMS)</option>
            </select>
            {inviteMethod === "email" ? (
              <>
                <label htmlFor="invite-email">Email address</label>
                <input autoComplete="email" id="invite-email" name="email" required type="email" />
              </>
            ) : (
              <>
                <label htmlFor="invite-phone">Phone number (include country code)</label>
                <input autoComplete="tel" id="invite-phone" name="phone" placeholder="+15550101234" required type="tel" />
              </>
            )}
            <label htmlFor="invite-role">Role</label>
            <select
              id="invite-role"
              name="role"
              onChange={(event) => setInviteRole(event.target.value)}
              required
              value={inviteRole}
            >
              <option value="client_owner">Client owner</option>
              <option value="client_staff">Client staff (view-only)</option>
              <option value="operations_executive">Operations executive</option>
              {isAdmin && <option value="operations_manager">Operations manager</option>}
              {isAdmin && <option value="admin">Admin</option>}
            </select>
            {inviteRole === "admin" || inviteRole === "operations_manager" ? (
              <p className="fine-print form-help">This is a global operations role. Its access is not limited to one client.</p>
            ) : (
              <>
                <label htmlFor="invite-client">Client assignment</label>
                <select
                  id="invite-client"
                  name="clientId"
                  onChange={(event) => setSelectedClientId(event.target.value)}
                  required
                  value={selectedClientId}
                >
                  <option disabled value="">Choose a client</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>{client.name}{client.is_sample ? " (sample)" : ""}</option>
                  ))}
                </select>
                {inviteRole === "client_staff" && (
                  <>
                    <label htmlFor="invite-locations">Staff location access (select one or more)</label>
                    <select id="invite-locations" multiple name="locationIds" required size={Math.min(5, Math.max(2, clients.reduce((sum, item) => sum + item.locations.length, 0)))}>
                      {clients.filter((client) => client.id === selectedClientId).flatMap((client) =>
                        client.locations.map((location) => (
                          <option key={location.id} value={location.id}>{client.name} — {location.name}</option>
                        )),
                      )}
                    </select>
                    <p className="fine-print form-help">Staff without an explicit location assignment cannot view locations.</p>
                  </>
                )}
              </>
            )}
            <button className="button button-primary" disabled={busy || (inviteRole !== "admin" && inviteRole !== "operations_manager" && clients.length === 0)} type="submit">Send invitation / assign access</button>
          </form>
        </article>
      </section>
      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">GLOBAL ACCESS</p><h2>Operations team</h2></div>
        </div>
        {globalMemberships.length ? (
          <div className="business-list member-list">
            {globalMemberships.map((membership) => (
              <div className="member-row global-member-row" key={membership.id}>
                <span>
                  {membership.users?.display_name || membership.users?.email || "Invited user"}
                  <small>{membership.role.replaceAll("_", " ")} · {membership.status}</small>
                </span>
                {membership.status === "active" && (isAdmin || membership.role !== "admin" && membership.role !== "operations_manager") && (
                  <button
                    className="button button-quiet revoke-button"
                    disabled={busy}
                    onClick={() => revokeMembership(membership.id)}
                    type="button"
                  >
                    Revoke access
                  </button>
                )}
              </div>
            ))}
          </div>
        ) : (
          <div className="empty-panel"><p className="muted">No global operations memberships are set up.</p></div>
        )}
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div><p className="eyebrow">TENANT DIRECTORY</p><h2>Clients and locations</h2></div>
          <span className="status-pill status-neutral">{clients.length} clients</span>
        </div>
        {clients.length ? (
          <div className="business-list">
            {clients.map((client) => (
              <article className="directory-row" key={client.id}>
                <div className="directory-title">
                  <strong>{client.name}</strong>
                  {client.is_sample && <span className="sample-pill">Sample data</span>}
                </div>
                <ul>
                  {client.locations.map((location) => (
                    <li key={location.id}>{location.name}{location.is_sample && <span className="sample-pill">Sample</span>}</li>
                  ))}
                </ul>
                {client.memberships.length > 0 && (
                  <div className="member-list">
                    <strong>Access</strong>
                    {client.memberships.map((membership) => (
                      <div className="member-row" key={membership.id}>
                        <span>
                          {membership.users?.display_name || membership.users?.email || "Invited user"}
                          <small>{membership.role.replaceAll("_", " ")} · {membership.status}</small>
                        </span>
                        {membership.status === "active" && (
                          <button
                            className="button button-quiet revoke-button"
                            disabled={busy}
                            onClick={() => revokeMembership(membership.id)}
                            type="button"
                          >
                            Revoke access
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-panel"><h3>No clients added yet</h3><p className="muted">Use the form above to add your first client.</p></div>
        )}
      </section>
      <footer className="portal-footer">Client data and memberships are isolated on the server by database policies.</footer>
    </main>
  );
}
