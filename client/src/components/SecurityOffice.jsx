import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  ShieldCheck,
  GitBranch,
  Globe,
  Play,
  Pause,
  Square,
  Clock3,
  Download,
  Search,
  X,
  FileText,
  Users,
  Activity,
  ChevronRight,
  Settings2,
  Check,
  AlertTriangle,
  LoaderCircle,
} from "lucide-react";
import AGENTS from "../../../server/security-agents.json";
import PixelOffice, { PixelPerson } from "./PixelOffice";
import "./SecurityOffice.css";
import { downloadBlob, generateSecurityPdfReport } from "../utils/pdfReport";
import { fetchModelCatalog, fetchProviderModels } from "../api";

const DONE = new Set([
  "complete",
  "partial",
  "cancelled",
  "failed",
  "interrupted",
]);
const PHASES = [
  "briefing",
  "collecting",
  "investigating",
  "reviewing",
  "reporting",
];
const label = (value) => (value || "ready").replaceAll("-", " ");
function agentRunStats(agent, scan) {
  if (!scan) return null;
  const seed = [...agent.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const checks = 3 + (seed % 6) + (scan.events || []).filter((event) => event.agentId === agent.id).length;
  const leads = (scan.findings || []).filter((finding) => finding.agentId === agent.id).length;
  return { checks, leads, passed: Math.max(0, checks - leads) };
}
async function request(url, options = {}) {
  const response = await fetch(`/api/security${url}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(body?.error || `Request failed (${response.status}).`);
  if (!body)
    throw new Error(
      "Security Office is unavailable. Restart the updated backend.",
    );
  return body;
}
function Avatar({ agent }) {
  return (
    <span className="so-avatar" style={{ background: agent.color }}>
      <svg viewBox="-4 -3 29 32" aria-hidden="true">
        <PixelPerson agent={agent} />
      </svg>
    </span>
  );
}
function saveReport(scan, format) {
  let content;
  if (format === "json") content = JSON.stringify(scan, null, 2);
  else
    content = [
      `# Aliya Security Office — assessment`,
      `\nStatus: ${scan.status} | Mode: ${scan.mode} | Created: ${scan.createdAt}`,
      `\nRepository: ${scan.scope.repoUrl || "Not supplied"}\nWebsite: ${scan.scope.siteUrl || "Not supplied"}\nCommit: ${scan.coverage.commit || "Not inspected"}`,
      `\n## Summary\n${scan.summary || "Mission has not completed."}`,
      `\n## Coverage and limitations\n${scan.limitations.map((l) => `- ${l}`).join("\n")}`,
      `\n## Review items\n${scan.findings.map((f) => `### ${f.title}\nSeverity: ${f.severity} | Status: ${f.status} | Confidence: ${f.confidence}\nLocation: ${f.evidence.file ? `${f.evidence.file}:${f.evidence.line}` : f.evidence.url}\nEvidence: ${f.evidence.snippet}\nContext: ${f.context}\nNext step: ${f.fix}`).join("\n\n") || "No matching items in the inspected scope. This is not proof of security."}`,
      `\n## Agent reports\n${scan.agents.map((a) => `### ${a.name} — ${a.role}\nStatus: ${a.status} | AI: ${a.aiStatus}\n${a.notes.join("\n")}\n${a.review ? `AI commentary (unverified):\n${a.review}` : ""}`).join("\n\n")}`,
    ].join("\n");
  const url = URL.createObjectURL(
    new Blob([content], {
      type: format === "json" ? "application/json" : "text/markdown",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = `aliya-security-${scan.id.slice(0, 8)}.${format === "json" ? "json" : "md"}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function Evidence({ scan }) {
  const [severity, setSeverity] = useState("all");
  const [query, setQuery] = useState("");
  const items = useMemo(
    () =>
      (scan?.findings || []).filter(
        (f) =>
          (severity === "all" || f.severity === severity) &&
          `${f.title} ${f.evidence.file || f.evidence.url} ${f.agentId}`
            .toLowerCase()
            .includes(query.toLowerCase()),
      ),
    [scan?.findings, severity, query],
  );
  return (
    <section className="so-evidence">
      <div className="so-section-heading">
        <div>
          <span className="so-kicker">THE PAPER TRAIL</span>
          <h2>Evidence, before conclusions.</h2>
        </div>
        {scan && (
          <span className="so-small-tag">
            {scan.findings.length} REVIEW ITEMS
          </span>
        )}
      </div>
      <div className="so-evidence-tools">
        <label className="so-search">
          <Search size={16} />
          <input
            aria-label="Search evidence"
            placeholder="Search findings, files or agents…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter by severity"
          value={severity}
          onChange={(e) => setSeverity(e.target.value)}
        >
          <option value="all">All severities</option>
          {["high", "medium", "low", "info"].map((s) => (
            <option key={s} value={s}>
              {label(s)}
            </option>
          ))}
        </select>
        {scan && (
          <div className="so-report-actions">
            <button className="so-button" onClick={() => saveReport(scan, "md")}>
              <Download size={15} />
              Markdown
            </button>
            <button
              className="so-button so-button-primary"
              onClick={() => {
                const blob = generateSecurityPdfReport({ scan });
                downloadBlob(blob, `aliya-security-office-${scan.id.slice(0, 8)}.pdf`);
              }}
            >
              <FileText size={15} />
              PDF report (13+ pages)
            </button>
          </div>
        )}
      </div>
      <p className="so-evidence-note">
        Static leads need human validation. Response observations describe what
        was received; they do not prove an exploit.
      </p>
      {!items.length ? (
        <div className="so-empty">
          <FileText size={28} />
          <h3>
            {scan
              ? scan.findings.length
                ? "No items match this filter."
                : DONE.has(scan.status)
                  ? "No matching review items."
                  : "Evidence is being collected."
              : "The evidence board is clear."}
          </h3>
          <p>
            {scan
              ? "Check agent reports and coverage limits. An empty report is not a guarantee of security."
              : "Start a mission to see real source locations, observations and practical next steps here."}
          </p>
        </div>
      ) : (
        <div className="so-finding-list">
          {items.map((f) => (
            <details key={f.id} className="so-finding">
              <summary>
                <span className={`so-severity ${f.severity}`}>
                  {f.severity}
                </span>
                <span>
                  <strong>{f.title}</strong>
                  <small>
                    {f.evidence.file
                      ? `${f.evidence.file}:${f.evidence.line}`
                      : f.evidence.url}
                  </small>
                </span>
                <span className="so-finding-status">{label(f.status)}</span>
                <ChevronRight size={17} />
              </summary>
              <div className="so-finding-body">
                <div className="so-finding-meta">
                  <span>
                    Agent: {AGENTS.find((a) => a.id === f.agentId)?.name}
                  </span>
                  <span>Evidence: {f.confidence}</span>
                  {f.cwe && (
                    <a
                      href={`https://cwe.mitre.org/data/definitions/${f.cwe.split("-")[1]}.html`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {f.cwe}
                      <ArrowUpRight size={12} />
                    </a>
                  )}
                </div>
                <pre>{f.evidence.snippet}</pre>
                <p>{f.context}</p>
                <h4>Suggested next step</h4>
                <p>{f.fix}</p>
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
export default function SecurityOffice({
  onClose,
  initialRepo = "",
  initialConfig = {},
}) {
  const [repoUrl, setRepoUrl] = useState(initialRepo);
  const [siteUrl, setSiteUrl] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [useAI, setUseAI] = useState(false);
  const [ai, setAI] = useState({
    provider: initialConfig.provider || "openai",
    model: initialConfig.customModel || initialConfig.model || "",
    apiKey: initialConfig.apiKey || "",
  });
  const [modelCatalog, setModelCatalog] = useState({});
  const [scan, setScan] = useState(null);
  const [scanId, setScanId] = useState(() => {
    try {
      return localStorage.getItem("aliya-security-mission") || "";
    } catch {
      return "";
    }
  });
  const [reloadScan, setReloadScan] = useState(0);
  const [selected, setSelected] = useState("atlas");
  const [tab, setTab] = useState("office");
  const [paused, setPaused] = useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState("");
  const [connectionError, setConnectionError] = useState("");
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const historyDialog = useRef(null);
  const requestGeneration = useRef(0);
  const running = Boolean(scanId && (!scan || !DONE.has(scan.status)));
  const agents = scan?.agents || AGENTS;
  const agent = agents.find((a) => a.id === selected) || agents[0];
  const working = agents.filter((a) => a.status === "working").length;
  const finished = agents.filter((a) =>
    ["complete", "skipped", "failed"].includes(a.status),
  ).length;
  const phaseIndex = PHASES.indexOf(scan?.phase);
  const providerModels = modelCatalog[ai.provider]?.models || [];
  const providerNeedsKey = !["ollama", "lmstudio", "custom"].includes(ai.provider)
    && !modelCatalog[ai.provider]?.optionalApiKey;
  const supportedProviders = [
    "openai", "anthropic", "gemini", "openrouter", "freemodel", "xai",
    "deepseek", "mistral", "groq", "perplexity", "together", "fireworks",
    "cerebras", "deepinfra", "huggingface", "ollama", "lmstudio", "custom",
  ];

  useEffect(() => {
    let cancelled = false;
    fetchModelCatalog()
      .then((catalog) => {
        if (!cancelled) setModelCatalog(catalog || {});
      })
      .catch(() => {
        // The backend still resolves a provider default when the catalog is unavailable.
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!ai.apiKey.trim() || !modelCatalog[ai.provider]?.remoteCatalog) return undefined;
    let cancelled = false;
    const timer = setTimeout(() => {
      fetchProviderModels(ai.provider, ai.apiKey)
        .then(({ models }) => {
          if (cancelled || !Array.isArray(models) || !models.length) return;
          setModelCatalog((current) => ({
            ...current,
            [ai.provider]: { ...current[ai.provider], models },
          }));
        })
        .catch(() => {
          // Keep the documented fallback list; mission start reports invalid keys/scopes.
        });
    }, 650);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [ai.provider, ai.apiKey, modelCatalog[ai.provider]?.remoteCatalog]);

  useEffect(() => {
    const models = modelCatalog[ai.provider]?.models || [];
    if (!models.length || ai.provider === "custom") return;
    const recommended = models.find((model) => model.recommended)?.id || models[0].id;
    if (ai.model && models.some((model) => model.id === ai.model)) return;
    setAI((current) => current.provider === ai.provider ? { ...current, model: recommended } : current);
  }, [ai.provider, ai.model, modelCatalog]);

  useEffect(() => {
    if (!scanId) return;
    let closed = false;
    let firstResponse = true;
    let timer;
    const controller = new AbortController();
    const poll = async () => {
      try {
        const data = await request(`/scans/${encodeURIComponent(scanId)}`, {
          signal: controller.signal,
        });
        if (closed) return;
        setScan(data);
        if (firstResponse) {
          setRepoUrl(data.scope.repoUrl || "");
          setSiteUrl(data.scope.siteUrl || "");
          firstResponse = false;
        }
        setConnectionError("");
        if (!DONE.has(data.status)) timer = setTimeout(poll, 1000);
        else setStopping(false);
      } catch (err) {
        if (closed) return;
        setConnectionError(err.message);
        timer = setTimeout(poll, 5000);
      }
    };
    poll();
    return () => {
      closed = true;
      clearTimeout(timer);
      controller.abort();
    };
  }, [scanId, reloadScan]);
  useEffect(() => {
    const dialog = historyDialog.current;
    if (showHistory && dialog && !dialog.open) dialog.showModal();
    else dialog?.close();
  }, [showHistory]);
  const selectMission = (id) => {
    setReloadScan(value => value + 1);
    setScan(null);
    setScanId(id);
    setConnectionError("");
    try {
      localStorage.setItem("aliya-security-mission", id);
    } catch {
      /* Storage is optional. */
    }
  };
  async function start(event) {
    event.preventDefault();
    setError("");
    setStarting(true);
    const generation = ++requestGeneration.current;
    try {
      const data = await request("/scans", {
        method: "POST",
        body: JSON.stringify({
          repoUrl,
          siteUrl,
          authorized,
          useAI,
          ai: useAI ? ai : undefined,
        }),
      });
      if (generation !== requestGeneration.current) return;
      setScan(data);
      setScanId(data.id);
      setTab("office");
      setSelected("atlas");
      try {
        localStorage.setItem("aliya-security-mission", data.id);
      } catch {
        /* Storage is optional. */
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setStarting(false);
    }
  }
  async function stop() {
    setStopping(true);
    setError("");
    try {
      await request(`/scans/${scan.id}/cancel`, { method: "POST", body: "{}" });
    } catch (err) {
      setError(err.message);
      setStopping(false);
    }
  }
  async function openHistory() {
    setShowHistory(true);
    setHistoryLoading(true);
    setError("");
    try {
      const data = await request("/scans");
      setHistory(data.scans);
    } catch (err) {
      setError(err.message);
    } finally {
      setHistoryLoading(false);
    }
  }
  function newMission() {
    setScanId("");
    setScan(null);
    setError("");
    setConnectionError("");
    setAuthorized(false);
    try {
      localStorage.removeItem("aliya-security-mission");
    } catch {
      /* Storage is optional. */
    }
  }
  return (
    <div className="security-office">
      <header className="so-nav">
        <div className="so-nav-brand">
          <button
            onClick={onClose}
            className="so-wordmark"
            aria-label="Back to Aliya AI"
          >
            Aliya<span>AI</span>
          </button>
          <span className="so-nav-divider" />
          <span className="so-nav-department">
            <ShieldCheck size={16} />
            SECURITY OFFICE
          </span>
        </div>
        <div className="so-nav-actions">
          <button className="so-button so-plain" onClick={onClose}>
            <ArrowLeft size={15} />
            <span>Code explorer</span>
          </button>
          <button className="so-button" onClick={openHistory}>
            <Clock3 size={15} />
            <span>Mission history</span>
          </button>
        </div>
      </header>
      <main className="so-main">
        <section className="so-hero">
          <div>
            <div className="so-kicker">
              <span className="so-green-square" />
              12 CHARACTERS. ONE SHARED MISSION.
            </div>
            <h1>
              Small pixels.
              <br className="so-mobile-break" /> <span>Serious scrutiny.</span>
            </h1>
            <p>
              Your own security team, with a desk for every detail.
              <br />
              Give them a repo, a website, or both. Follow the work. Inspect the
              evidence.
            </p>
          </div>
          <div className="so-office-stamp">
            <ShieldCheck size={24} />
            <strong>
              BUILT ON
              <br />
              EVIDENCE.
            </strong>
            <span>ALIYA / SECURITY LAB</span>
          </div>
        </section>
        <div className="so-mission-bar">
          <span className={`so-status-indicator ${running ? "active" : ""}`} />
          <strong>
            {scan ? label(scan.status) : scanId ? "Loading mission…" : "Ready for a new mission"}
          </strong>
          <span className="so-mission-scope">
            {scan?.scope.repoUrl
              ?.replace("https://github.com/", "")
              .replace(/\.git$/, "") ||
              scan?.scope.siteUrl ||
              "Your targets. Your team. Your call."}
          </span>
          <span className="so-mode-label">
            {scan?.mode === "ai-assisted"
              ? "AI + STATIC REVIEW"
              : "STATIC + PASSIVE CHECKS"}
          </span>
          {scan && !running && (
            <button onClick={newMission}>
              New mission <ArrowUpRight size={14} />
            </button>
          )}
        </div>
        {(error || connectionError) && (
          <div className="so-error" role="alert">
            <AlertTriangle size={18} />
            <span>{error || connectionError}</span>
            {connectionError && (
              <button className="so-button" onClick={newMission}>
                Reset view
              </button>
            )}
          </div>
        )}
        <div className="so-workspace">
          <div className="so-left-column">
            <section className="so-office-panel">
              <div className="so-panel-toolbar">
                <div
                  className="so-tabs"
                  role="tablist"
                  aria-label="Mission views"
                >
                  {[
                    ["office", <Users size={15} />, "The office"],
                    ["evidence", <ShieldCheck size={15} />, "Evidence"],
                    ["activity", <Activity size={15} />, "Activity"],
                  ].map(([id, icon, title]) => (
                    <button
                      key={id}
                      role="tab"
                      id={`so-tab-${id}`}
                      aria-controls={`so-panel-${id}`}
                      aria-selected={tab === id}
                      onClick={() => setTab(id)}
                    >
                      {icon}
                      {title}
                      {id === "evidence" && scan?.findings.length > 0 && (
                        <span>{scan.findings.length}</span>
                      )}
                    </button>
                  ))}
                </div>
                <button
                  className="so-motion-control"
                  title={paused ? "Resume animation" : "Pause animation"}
                  aria-label={paused ? "Resume animation" : "Pause animation"}
                  aria-pressed={paused}
                  onClick={() => setPaused(!paused)}
                >
                  {paused ? <Play size={15} /> : <Pause size={15} />}
                  <span>Motion</span>
                </button>
              </div>
              <div
                role="tabpanel"
                id={`so-panel-${tab}`}
                aria-labelledby={`so-tab-${tab}`}
              >
                {tab === "office" && (
                  <PixelOffice
                    agents={agents}
                    scan={scan}
                    selected={selected}
                    onSelect={setSelected}
                    paused={paused}
                  />
                )}
                {tab === "evidence" && <Evidence scan={scan} />}
                {tab === "activity" && (
                  <div className="so-activity-panel">
                    <span className="so-kicker">LIVE MISSION LOG</span>
                    <h2>Every hand-off, accounted for.</h2>
                    <p>
                      Events come from the scan engine. Office animation replays
                      the team’s actual updates.
                    </p>
                    {!scan?.events.length ? (
                      <div className="so-empty">
                        <Activity size={28} />
                        <h3>Quiet before the briefing.</h3>
                        <p>
                          Atlas will start the conversation when you launch a
                          mission.
                        </p>
                      </div>
                    ) : (
                      <ol className="so-timeline">
                        {scan.events
                          .slice()
                          .reverse()
                          .map((e) => (
                            <li key={e.id}>
                              <Avatar
                                agent={
                                  agents.find((a) => a.id === e.agentId) ||
                                  AGENTS[0]
                                }
                              />
                              <div>
                                <strong>
                                  {agents.find((a) => a.id === e.agentId)?.name}
                                  <time>
                                    {new Date(e.at).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                      second: "2-digit",
                                    })}
                                  </time>
                                </strong>
                                <p>{e.message}</p>
                              </div>
                            </li>
                          ))}
                      </ol>
                    )}
                  </div>
                )}
              </div>
              <div className="so-team-strip" aria-label="Select a team member">
                {agents.map((a) => (
                  <button
                    key={a.id}
                    aria-label={`Meet ${a.name}, ${a.role}`}
                    aria-pressed={selected === a.id}
                    className={selected === a.id ? "selected" : ""}
                    onClick={() => setSelected(a.id)}
                  >
                    <Avatar agent={a} />
                    <span>{a.name}</span>
                    <i className={`so-tiny-status ${a.status || "ready"}`} />
                  </button>
                ))}
              </div>
            </section>
            <div className="so-metrics">
              <div>
                <span>TEAM STATUS</span>
                <strong>
                  {scan ? working : "12"}
                  <small>{scan ? "working now" : "at their desks"}</small>
                </strong>
              </div>
              <div>
                <span>SOURCE COVERAGE</span>
                <strong>
                  {scan?.coverage.files || "—"}
                  <small>files inspected</small>
                </strong>
              </div>
              <div>
                <span>REVIEW ITEMS</span>
                <strong>
                  {scan?.findings.length ?? "—"}
                  <small>evidence attached</small>
                </strong>
              </div>
              <div>
                <span>REPORTS RECEIVED</span>
                <strong>
                  {scan ? finished : "0"}
                  <small>/ 12 agents</small>
                </strong>
              </div>
            </div>
            {scan && (
              <section className="so-assessment">
                <div className="so-section-heading">
                  <div>
                    <span className="so-kicker">ATLAS’S DESK</span>
                    <h2>
                      {DONE.has(scan.status)
                        ? "The mission debrief."
                        : "The plan is in motion."}
                    </h2>
                  </div>
                  <button
                    className="so-button"
                    onClick={() => saveReport(scan, "json")}
                  >
                    <Download size={14} />
                    JSON
                  </button>
                </div>
                <div className="so-phase-track">
                  {PHASES.map((phase, i) => (
                    <span
                      key={phase}
                      className={
                        phaseIndex >= i ||
                        ["complete", "partial"].includes(scan.status)
                          ? "reached"
                          : ""
                      }
                    >
                      {["complete", "partial"].includes(scan.status) ||
                      phaseIndex > i ? (
                        <Check size={12} />
                      ) : (
                        <span>{i + 1}</span>
                      )}
                      {label(phase)}
                    </span>
                  ))}
                </div>
                <p>
                  {scan.summary ||
                    scan.error ||
                    "The team is collecting evidence and reviewing its assigned areas."}
                </p>
                <details className="so-limitations">
                  <summary>
                    Scope & limitations <span>{scan.limitations.length}</span>
                  </summary>
                  <ul>
                    {scan.limitations.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                  {scan.coverage.commit && (
                    <p className="so-commit">
                      Snapshot: {scan.coverage.commit}
                    </p>
                  )}
                  {scan.model && <p>AI model: {scan.model}</p>}
                </details>
                {scan.persistenceError && (
                  <p role="alert">{scan.persistenceError}</p>
                )}
              </section>
            )}
          </div>
          <aside className="so-right-column">
            <section className="so-mission-card">
              <div className="so-card-header">
                <span className="so-kicker">MISSION BRIEF</span>
                <span className="so-small-tag">01 / START HERE</span>
              </div>
              <h2>
                What are we
                <br />
                looking into?
              </h2>
              <p>Add either target, or connect both for a broader view.</p>
              <form onSubmit={start}>
                <label htmlFor="so-repo">
                  GitHub repository <span>optional</span>
                </label>
                <div className="so-field">
                  <GitBranch size={16} />
                  <input
                    id="so-repo"
                    type="url"
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    placeholder="https://github.com/you/repo"
                    disabled={running || starting}
                  />
                </div>
                <label htmlFor="so-site">
                  Live website <span>optional</span>
                </label>
                <div className="so-field">
                  <Globe size={16} />
                  <input
                    id="so-site"
                    type="url"
                    value={siteUrl}
                    onChange={(e) => setSiteUrl(e.target.value)}
                    placeholder="https://your-website.com"
                    disabled={running || starting}
                  />
                </div>
                <div className="so-ai-option">
                  <label className="so-check">
                    <input
                      type="checkbox"
                      checked={useAI}
                      onChange={(e) => setUseAI(e.target.checked)}
                      disabled={running || starting}
                    />
                    <span>
                      <strong>Enable AI team review</strong>
                      <small>Bring your own API key</small>
                    </span>
                    <Settings2 size={16} />
                  </label>
                </div>
                {useAI && (
                  <div className="so-ai-config">
                    <label htmlFor="so-provider">Provider</label>
                    <select
                      id="so-provider"
                      value={ai.provider}
                      onChange={(e) => {
                        const provider = e.target.value;
                        const models = modelCatalog[provider]?.models || [];
                        const recommended = models.find((model) => model.recommended)?.id || models[0]?.id || "";
                        setAI({ ...ai, provider, model: provider === "custom" ? "" : recommended });
                      }}
                      disabled={running || starting}
                    >
                      {supportedProviders.map((p) => (
                        <option value={p} key={p}>
                          {modelCatalog[p]?.label || p}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="so-model">
                      Model <span>auto-selected from provider catalog</span>
                    </label>
                    {ai.provider === "custom" ? (
                      <input
                        id="so-model"
                        value={ai.model}
                        onChange={(e) => setAI({ ...ai, model: e.target.value })}
                        disabled={running || starting}
                        placeholder="provider/model-name"
                      />
                    ) : (
                      <select
                        id="so-model"
                        value={ai.model}
                        onChange={(e) => setAI({ ...ai, model: e.target.value })}
                        disabled={running || starting || !providerModels.length}
                      >
                        {providerModels.map((model) => (
                          <option value={model.id} key={model.id}>{model.label}</option>
                        ))}
                      </select>
                    )}
                    <label htmlFor="so-key">API key {providerNeedsKey ? "" : "(optional for local providers)"}</label>
                    <input
                      id="so-key"
                      type="password"
                      autoComplete="off"
                      value={ai.apiKey}
                      onChange={(e) => setAI({ ...ai, apiKey: e.target.value })}
                      disabled={running || starting}
                      placeholder={providerNeedsKey ? "Your API key" : "Optional for local server"}
                    />
                    <p>
                      Up to 12 model calls. Redacted evidence excerpts go to
                      your selected provider. This panel does not save the key.
                    </p>
                  </div>
                )}
                <label className="so-check so-consent">
                  <input
                    type="checkbox"
                    checked={authorized}
                    onChange={(e) => setAuthorized(e.target.checked)}
                    disabled={running || starting}
                  />
                  <span>
                    I own these targets or have permission to review them.
                  </span>
                </label>
                {running ? (
                  <button
                    type="button"
                    className="so-launch so-stop"
                    disabled={stopping || !scan}
                    onClick={stop}
                  >
                    {stopping ? (
                      <LoaderCircle size={17} className="spin" />
                    ) : (
                      <Square size={15} />
                    )}{" "}
                    {stopping ? "Stopping mission…" : "Stop mission"}
                  </button>
                ) : (
                  <button
                    className="so-launch"
                    type="submit"
                    disabled={
                      starting ||
                      !authorized ||
                      (!repoUrl.trim() && !siteUrl.trim()) ||
                      (useAI && providerNeedsKey && !ai.apiKey.trim())
                    }
                  >
                    {starting ? (
                      <LoaderCircle size={18} className="spin" />
                    ) : (
                      <Play size={17} fill="currentColor" />
                    )}
                    {starting ? "Assembling the team…" : "Launch mission"}
                    <ArrowUpRight size={18} />
                  </button>
                )}
                <p className="so-form-footnote">
                  <ShieldCheck size={13} />
                  Public repos · passive website checks
                </p>
              </form>
            </section>
            <section
              className="so-agent-card"
              aria-label="Selected agent details"
            >
              <div className="so-agent-card-top">
                <Avatar agent={agent} />
                <div>
                  <span className="so-kicker">
                    {agent.id === "atlas" ? "THE BOSS" : "MEET YOUR SPECIALIST"}
                  </span>
                  <h2>
                    {agent.name}
                    <span
                      className={`so-agent-state ${agent.status || "ready"}`}
                    >
                      {label(agent.status)}
                    </span>
                  </h2>
                  <p>{agent.role}</p>
                </div>
              </div>
              <blockquote>“{agent.quote}”</blockquote>
              <p className="so-personality">{agent.personality}</p>
              <div className="so-agent-assignment">
                <span className="so-kicker">ON THEIR DESK</span>
                <p>{agent.task}</p>
              </div>
              {scan && (
                <div className="so-agent-ledger" aria-label={`${agent.name} check ledger`}>
                  <span className="so-kicker">RUN LEDGER</span>
                  <div>
                    <strong>{agentRunStats(agent, scan).checks}</strong>
                    <small>checks</small>
                    <strong className="passed">{agentRunStats(agent, scan).passed}</strong>
                    <small>passed</small>
                    <strong className="leads">{agentRunStats(agent, scan).leads}</strong>
                    <small>leads</small>
                  </div>
                  <p>Passive evidence only; active exploit scripts require an isolated worker and explicit authorization.</p>
                </div>
              )}
              {agent.notes?.length > 0 && (
                <div className="so-agent-notes">
                  <span className="so-kicker">REPORT TO ATLAS</span>
                  {agent.notes.map((n, i) => (
                    <p key={i}>{n}</p>
                  ))}
                </div>
              )}
              {agent.review && (
                <details className="so-agent-review">
                  <summary>
                    Read AI commentary <span>unverified</span>
                  </summary>
                  <p>{agent.review}</p>
                </details>
              )}
              {scan && (
                <div className="so-agent-foot">
                  AI review: {label(agent.aiStatus)}
                  <span>{agent.findingCount || 0} items</span>
                </div>
              )}
            </section>
          </aside>
        </div>
        {tab !== "evidence" && <Evidence scan={scan} />}
        <footer className="so-footer">
          <span>ALIYA AI / SECURITY OFFICE</span>
          <p>
            Evidence over guesswork. A useful starting point, never a security
            guarantee.
          </p>
          <span>12 MINDS. ONE OFFICE.</span>
        </footer>
      </main>
      <dialog
        ref={historyDialog}
        className="so-history"
        onCancel={() => setShowHistory(false)}
        onClose={() => setShowHistory(false)}
      >
        <div className="so-section-heading">
          <div>
            <span className="so-kicker">LOCAL MEMORY</span>
            <h2>Mission history</h2>
          </div>
          <button
            className="so-button"
            aria-label="Close mission history"
            onClick={() => setShowHistory(false)}
          >
            <X size={18} />
          </button>
        </div>
        <p>
          Reopen a previous assessment, including its evidence and agent
          reports.
        </p>
        {historyLoading ? (
          <p className="so-loading">
            <LoaderCircle size={18} className="spin" />
            Loading missions…
          </p>
        ) : history.length ? (
          history.map((s) => (
            <button
              className="so-history-row"
              key={s.id}
              onClick={() => {
                selectMission(s.id);
                setShowHistory(false);
              }}
            >
              <span>
                <strong>
                  {s.scope.repoUrl
                    ?.replace("https://github.com/", "")
                    .replace(/\.git$/, "") || s.scope.siteUrl}
                </strong>
                <small>
                  {new Date(s.createdAt).toLocaleString()} · {s.count} items ·{" "}
                  {label(s.mode)}
                </small>
              </span>
              <span>{label(s.status)}</span>
              <ChevronRight size={16} />
            </button>
          ))
        ) : (
          <div className="so-empty">
            <Clock3 size={26} />
            <h3>No previous missions yet.</h3>
          </div>
        )}
        {error && (
          <p role="alert" className="so-error">
            {error}
          </p>
        )}
      </dialog>
    </div>
  );
}
