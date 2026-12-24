import Link from "next/link";

export default function SetupPage() {
  return (
    <main className="login-shell">
      <section className="login-card">
        <Link className="brand-lockup" href="/">
          <span className="brand-mark">m</span><span>mapzy</span>
        </Link>
        <p className="eyebrow">PROJECT SETUP</p>
        <h1>Connect your database.</h1>
        <p className="muted">Add the Supabase project URL and public anon key to your local environment to continue.</p>
        <pre className="setup-code">cp .env.example .env.local{"\n"}# Add your Supabase project values{"\n"}npx supabase start{"\n"}npx supabase db reset{"\n"}npm run dev</pre>
        <p className="fine-print">
          Keep the service role key server-only. Configure Supabase Auth email and SMS delivery before inviting real users.
        </p>
        <Link className="button button-quiet" href="/login">Return to sign in</Link>
      </section>
    </main>
  );
}
