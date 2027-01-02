export const TopicFinder = () => {
  const [query, setQuery] = useState("");
  const topics = [
    ["/guides/first-report", "Create your first report", "setup owner account sample pentest"],
    ["/guides/findings", "Write and reuse findings", "templates CVSS library retest severity"],
    ["/guides/evidence", "Redact and annotate evidence", "studio blur pixelate crop mask screenshots images"],
    ["/guides/export", "Review and deliver a report", "PDF DOCX Markdown ZIP export final bug bounty"],
    ["/operations/install", "Install on a private host", "local Node.js pnpm configuration troubleshooting"],
    ["/operations/compose", "Deploy with Docker Compose", "volume upgrade rollback"],
    ["/operations/architecture", "Architecture and trust boundaries", "diagram autosave API data flow"],
    ["/operations/security", "Protect the workspace", "security password reset sessions TLS incident"],
    ["/operations/database", "SQLite schema and retention", "database cleanup ERD migration"],
    ["/operations/recovery", "Back up and restore", "backup recovery verify age GPG encryption"],
    ["/operations/vercel", "Deploy on Vercel with Supabase", "cloud signup activation storage domain DNS"],
    ["/operations/cloud", "Run on a private VM", "cloud deployment HTTPS VPN Caddy firewall proxy"],
    ["/operations/kubernetes", "Evaluate on Kubernetes", "k8s PVC pod manifest deployment secret"],
    ["/operations/monitoring", "Monitor without collecting client data", "monitoring health alerts dashboard disk latency"],
    ["/operations/grafana", "Connect Grafana", "Prometheus metrics token dashboard scrape alerts"],
    ["/operations/validation", "Tested environments and limits", "versions support verification"],
  ];
  const words = query.trim().toLowerCase().split(/\s+/);
  const matches = topics.filter((topic) =>
    words.every((word) => topic.join(" ").toLowerCase().includes(word)),
  );
  return (
    <div className="mb-6">
      <label className="block text-sm font-semibold">
        Find a topic
        <input
          className="mt-2 block w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 font-normal dark:border-gray-600"
          type="search"
          autoComplete="off"
          placeholder="Try backup, CVSS or Kubernetes"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <div aria-live="polite">
        {query.trim() && (matches.length ? (
          <ul>
            {matches.map(([path, title]) => (
              <li key={path}><a href={path}>{title}</a></li>
            ))}
          </ul>
        ) : <p>No matching topic. Try a shorter term.</p>)}
      </div>
    </div>
  );
};
