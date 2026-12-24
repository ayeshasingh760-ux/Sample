import Link from "next/link";

const metrics = [
  {
    name: "Profile views",
    current: 1284,
    previous: 1146,
    meaning: "Times people viewed this business profile.",
  },
  {
    name: "Calls clicked",
    current: 34,
    previous: 28,
    meaning: "Taps on the call button, not completed calls.",
  },
  {
    name: "Direction requests",
    current: 47,
    previous: 43,
    meaning: "Times people tapped to request directions.",
  },
  {
    name: "Website clicks",
    current: 21,
    previous: 16,
    meaning: "Times people tapped through to the website.",
  },
];

const weeklyViews = [
  { label: "Week 1", value: 265 },
  { label: "Week 2", value: 301 },
  { label: "Week 3", value: 332 },
  { label: "Week 4", value: 386 },
];

const sampleWork = [
  {
    title: "Added updated storefront photos",
    note: "Sample entry only. No work was completed for a real business.",
  },
  {
    title: "Updated business hours",
    note: "Sample entry only. No work was completed for a real business.",
  },
  {
    title: "Published a business update",
    note: "Sample entry only. No work was completed for a real business.",
  },
];

function getChange(current: number, previous: number) {
  if (previous === 0) return "New";

  const difference = current - previous;
  if (previous < 20) return `${difference > 0 ? "+" : ""}${difference}`;

  const percentage = Math.round((difference / previous) * 100);
  return `${percentage > 0 ? "+" : ""}${percentage}%`;
}

export default function PortalPreviewPage() {
  const profileViews = metrics[0];
  const viewsChange = getChange(profileViews.current, profileViews.previous);

  return (
    <main className="portal-shell">
      <header className="topbar">
        <Link className="brand-lockup" href="/portal/preview" aria-label="Mapzy preview home">
          <span className="brand-mark">m</span><span>mapzy</span>
        </Link>
        <Link className="button button-quiet" href="/login">Sign in</Link>
      </header>

      <section className="welcome-panel">
        <p className="eyebrow">DEMO DATA — FICTIONAL, NOT FROM GOOGLE</p>
        <h1>Your business, in clear view.</h1>
        <p className="muted">
          This sample shows how the client home could look. Every figure, business, and work entry
          below is fictional and is not connected to a real business or Google.
        </p>
      </section>

      <section className="section-block" aria-labelledby="sample-business-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">SAMPLE CLIENT</p>
            <h2 id="sample-business-heading">Cedar Street Bakery</h2>
          </div>
          <span className="sample-pill">Sample only</span>
        </div>
        <p className="muted">Google data: Not available yet</p>
      </section>

      <section className="section-block" aria-labelledby="metrics-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">ILLUSTRATIVE 28-DAY PERIOD</p>
            <h2 id="metrics-heading">Your growth</h2>
          </div>
          <span className="sample-pill">Simulated data</span>
        </div>
        <p className="demo-summary">
          In this fictional example, profile views are {viewsChange.replace("+", "up ")} compared
          with the previous demo period.
        </p>
        <div className="preview-metrics">
          {metrics.map((metric) => (
            <article className="preview-metric" key={metric.name}>
              <h3>{metric.name}</h3>
              <p className="preview-metric-value">{metric.current.toLocaleString("en-US")}</p>
              <p className="preview-metric-change">
                {getChange(metric.current, metric.previous)} vs previous 28 days
              </p>
              <p className="muted">{metric.meaning}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section-block" aria-labelledby="trend-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">SIMULATED DATA</p>
            <h2 id="trend-heading">Profile views by week</h2>
          </div>
        </div>
        <div
          className="demo-chart"
          role="img"
          aria-label="Fictional weekly profile views: 265, 301, 332, and 386"
        >
          {weeklyViews.map((week) => (
            <div className="demo-chart-column" key={week.label}>
              <span>{week.value}</span>
              <div className="demo-chart-track">
                <div
                  className="demo-chart-bar"
                  style={{ height: `${(week.value / 386) * 100}%` }}
                />
              </div>
              <span>{week.label}</span>
            </div>
          ))}
        </div>
        <p className="muted demo-chart-caption">
          Fictional weekly values for demonstration only; these are not Google results.
        </p>
      </section>

      <section className="section-block" aria-labelledby="work-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">WORK DONE</p>
            <h2 id="work-heading">Latest from our team</h2>
          </div>
        </div>
        <div className="business-list">
          {sampleWork.map((work) => (
            <article className="directory-row" key={work.title}>
              <div className="directory-title">
                <h3>{work.title}</h3>
                <span className="sample-pill">Sample work</span>
              </div>
              <p className="muted">{work.note}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="portal-footer">
        Demo figures and work entries are fictional and not sourced from Google. Mapzy is an
        independent service and is not affiliated with Google.
      </footer>
    </main>
  );
}
