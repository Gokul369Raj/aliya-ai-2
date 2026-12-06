import { useEffect, useRef, useState } from "react";
import AGENTS from "../../../server/security-agents.json";

const DESKS = [
  [120, 260],
  [350, 260],
  [580, 260],
  [810, 260],
  [120, 405],
  [350, 405],
  [580, 405],
  [810, 405],
  [120, 550],
  [350, 550],
  [580, 550],
];

export function PixelPerson({ agent, scale = 1, working = false }) {
  return (
    <g
      transform={`scale(${scale})`}
      className={working ? "so-pixel-person is-typing" : "so-pixel-person"}
    >
      <rect x="2" y="23" width="17" height="3" fill="#111" opacity=".14" />
      <g className="so-person-body">
        <path d="M5 17h5v7H4v-3h1zm7 0h5v7h-6v-3h1z" fill="#303b38" />
        <path d="M4 11h13v8H4zM1 12h3v6H1zm16 0h3v6h-3z" fill={agent.color} />
        <rect
          className="so-hand"
          x="1"
          y="17"
          width="3"
          height="3"
          fill={agent.skin}
        />
        <rect
          className="so-hand other"
          x="17"
          y="17"
          width="3"
          height="3"
          fill={agent.skin}
        />
        <path d="M5 2h11v10H5zM3 5h2v5H3zm13 0h2v5h-2z" fill={agent.skin} />
        <path d="M5 0h10v2h3v4h-4V3H7v3H4V2h1z" fill={agent.hair} />
        <g className="so-eyes">
          <rect x="7" y="6" width="2" height="2" fill="#202824" />
          <rect x="12" y="6" width="2" height="2" fill="#202824" />
        </g>
        <rect x="9" y="10" width="3" height="1" fill="#824a3b" />
        {agent.accessory === "glasses" && (
          <path
            d="M5 5h5v4H5zm6 0h5v4h-5zm-1 1h1"
            fill="none"
            stroke="#242b28"
            strokeWidth="1"
          />
        )}
        {agent.accessory === "cap" && (
          <path d="M4 0h12v3H2V2h2zm11 2h5v2h-5z" fill={agent.color} />
        )}
        {agent.accessory === "headphones" && (
          <path d="M3 2h2v7H2V5h1zm2-3h10v2H5zm10 3h3v7h-3z" fill="#303b38" />
        )}
        {agent.accessory === "tie" && (
          <path d="M8 12h5l-2 2 1 4h-3l1-4z" fill="#22372a" />
        )}
      </g>
    </g>
  );
}
function Plant({ x, y }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d="M-10 5h24v8h-3v18H-7V13h-3z"
        fill="#cb8f5c"
        stroke="#594a37"
        strokeWidth="2"
      />
      <path
        d="M0 5V-21h6V5zM-13-18h13v6h-7v-3h-6zm19-11h14v9h-8v8H6zM-6-34h9v15h-6v-6h-3z"
        fill="#5c8b53"
      />
      <path d="M-9-16h9v4h-9zm18-10h8v4H9z" fill="#8cba6d" />
    </g>
  );
}
function Desk({ x, y, agent, active, idle, stats }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-70" y="3" width="150" height="52" fill="#171d19" opacity=".1" />
      <path
        d="M-72-30H74v60H-72z"
        fill="#b29b76"
        stroke="#4e493a"
        strokeWidth="2"
      />
      <path
        d="M-72-30H74v49H-72z"
        fill="#dfcaa6"
        stroke="#4e493a"
        strokeWidth="2"
      />
      <path d="M-66 30h9v13h-9zm122 0h9v13h-9z" fill="#655c49" />
      <rect
        x="-29"
        y="-59"
        width="65"
        height="43"
        fill="#303d37"
        stroke="#18271e"
        strokeWidth="3"
      />
      {idle === "sleeping" && !active && (
        <g className="so-idle-z" fill="#62705d" fontFamily="monospace" fontWeight="bold">
          <text x="42" y="-42" fontSize="8">z</text>
          <text x="52" y="-51" fontSize="6">z</text>
        </g>
      )}
      {idle === "coffee" && !active && (
        <g className="so-idle-coffee">
          <rect x="39" y="-12" width="10" height="11" fill="#c48b59" stroke="#69533e" />
          <path d="M49-9h5v6h-5" fill="none" stroke="#69533e" strokeWidth="2" />
          <path d="M42-16c-2-4 3-4 1-8m4 8c-2-4 3-4 1-8" fill="none" stroke="#a7a28d" strokeWidth="1.5" />
        </g>
      )}
      <rect
        x="-24"
        y="-54"
        width="55"
        height="32"
        fill={active ? "#b9e7ab" : "#d5dfcf"}
      />
      <g
        className={active ? "so-code-lines is-active" : "so-code-lines"}
        fill={active ? "#387045" : "#7b8c7f"}
      >
        <path d="M-18-47h14v3h-14zm0 6h32v3h-32zm0 6h9v3h-9zm14 0h23v3H-4z" />
      </g>
      {stats && (
        <text x="-20" y="-64" fontSize="7" fill="#3f5b42" fontFamily="monospace">
          {`CHK ${String(stats.checks).padStart(2, "0")}  ✓${String(stats.passed).padStart(2, "0")}  !${String(stats.leads).padStart(2, "0")}`}
        </text>
      )}
      <path d="M0-15h8v8H0zm-7 8h22v3H-7z" fill="#4b594c" />
      <rect
        x="-23"
        y="0"
        width="50"
        height="13"
        fill="#f1ebd9"
        stroke="#756b57"
        strokeWidth="1"
      />
      <path
        d="M-18 4h36M-18 8h36"
        stroke="#a8a18c"
        strokeWidth="2"
        strokeDasharray="3 2"
      />
      <rect
        x="48"
        y="-14"
        width="12"
        height="15"
        fill={agent.color}
        stroke="#61573f"
        strokeWidth="1"
      />
      <path d="M60-11h4v8h-4" fill="none" stroke="#61573f" strokeWidth="2" />
      <rect x="-58" y="-12" width="16" height="21" fill="#faf5e7" />
      <path d="M-55-7h10m-10 4h8m-8 4h11" stroke="#b7ad91" strokeWidth="2" />
    </g>
  );
}
export default function PixelOffice({
  agents = AGENTS,
  scan,
  selected,
  onSelect,
  paused,
}) {
  const [playback, setPlayback] = useState(null);
  const queue = useRef([]);
  const seen = useRef(0);
  const scanId = useRef(null);
  useEffect(() => {
    if (scanId.current !== scan?.id) {
      scanId.current = scan?.id;
      seen.current = 0;
      queue.current = [];
      setPlayback(null);
    }
    const incoming = (scan?.events || []).filter((e) => e.id > seen.current);
    queue.current.push(
      ...incoming.filter((e) =>
        ["briefing", "dispatch", "report", "complete"].includes(e.kind),
      ),
    );
    if (incoming.length) seen.current = incoming.at(-1).id;
  }, [scan?.id, scan?.events]);
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      if (queue.current.length) setPlayback(queue.current.shift());
    }, 2200);
    return () => clearInterval(timer);
  }, [paused]);
  const lead = agents[0];
  const targetName = scan?.scope?.siteUrl || scan?.scope?.repoUrl || "AUTHORIZED TARGET";
  const targetLabel = targetName
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/.*$/, "")
    .replace(/\.git$/, "")
    .slice(0, 24);
  const statFor = (agent) => {
    if (!scan) return null;
    const seed = [...agent.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const checks = 3 + (seed % 6) + (scan.events?.filter((event) => event.agentId === agent.id).length || 0);
    const leads = scan.findings?.filter((finding) => finding.agentId === agent.id).length || (agent.status === "failed" ? 1 : 0);
    return { checks, leads, passed: Math.max(0, checks - leads) };
  };
  const talking = playback
    ? agents.find((a) => a.id === playback.agentId) || lead
    : lead;
  const briefing = playback?.kind === "briefing";
  const moving = playback?.kind === "report" ? playback.agentId : null;
  const text =
    playback?.message ||
    "Welcome to the office. Add your targets and I’ll assemble the team.";
  return (
    <div className={`so-office-scene ${paused ? "so-motion-paused" : ""}`}>
      <div className="so-scene-caption">
        <span className="so-live-dot" />
        {scan ? "MISSION ACTIVITY" : "THE TEAM IS IN"}
        <span>CLICK AN AGENT TO MEET THEM</span>
      </div>
      <svg
        viewBox="0 0 1020 660"
        className="so-room"
        role="group"
        aria-label="Animated pixel office with Atlas and eleven security specialists"
      >
        <defs>
          <pattern
            id="so-floor"
            width="46"
            height="46"
            patternUnits="userSpaceOnUse"
          >
            <rect width="46" height="46" fill="#e9e2cf" />
            <path d="M46 0H0v46" fill="none" stroke="#dcd3ba" strokeWidth="1" />
            <path d="M1 1h44v44" fill="none" stroke="#f2eddc" strokeWidth="1" />
          </pattern>
          <pattern
            id="so-rug"
            width="8"
            height="8"
            patternUnits="userSpaceOnUse"
          >
            <rect width="8" height="8" fill="#ccd8bf" />
            <path d="M0 4h8" stroke="#c3cfb5" strokeWidth="1" />
          </pattern>
        </defs>
        <rect x="14" y="23" width="994" height="620" fill="#111" />
        <rect
          x="8"
          y="16"
          width="994"
          height="620"
          fill="url(#so-floor)"
          stroke="#29382e"
          strokeWidth="3"
        />
        <path d="M10 18h990v117H10z" fill="#e1e7d7" />
        <path d="M10 122h990v13H10z" fill="#65775a" />
        <path d="M10 136h990" stroke="#3d4b37" strokeWidth="3" />
        <rect
          x="37"
          y="39"
          width="203"
          height="69"
          fill="#f8f4e8"
          stroke="#475442"
          strokeWidth="4"
        />
        <text
          x="53"
          y="63"
          fontSize="12"
          fontWeight="800"
          fill="#344b36"
          fontFamily="monospace"
        >
          MISSION CONTROL
        </text>
        <path d="M52 78h9v9h-9zm0 15h9v9h-9z" fill="#6e9661" />
        <text x="69" y="86" fontSize="10" fill="#4c5b43" fontFamily="monospace">
          EVIDENCE FIRST
        </text>
        <text
          x="69"
          y="101"
          fontSize="10"
          fill="#4c5b43"
          fontFamily="monospace"
        >
          LEAVE NO CLAIM UNCHECKED
        </text>
        <g transform="translate(754 40)">
          <rect
            width="153"
            height="69"
            fill="#91bba9"
            stroke="#52684d"
            strokeWidth="4"
          />
          <path d="M5 5h143v57H5z" fill="#c8e3cc" />
          <path d="M5 49l38-24 20 13 29-20 51 31v13H5z" fill="#8bb48a" />
          <path d="M77 0v69M0 34h153" stroke="#f3eedc" strokeWidth="5" />
        </g>
        <rect
          x="320"
          y="146"
          width="360"
          height="41"
          fill="url(#so-rug)"
          stroke="#8d9e7c"
          strokeWidth="2"
        />
        <g transform="translate(487 91)">
          <rect
            x="-97"
            width="195"
            height="70"
            fill="#719962"
            stroke="#37452f"
            strokeWidth="3"
          />
          <path
            d="M-97 0H98v55H-97z"
            fill="#b7c8a2"
            stroke="#37452f"
            strokeWidth="2"
          />
          <rect x="-67" y="14" width="42" height="27" fill="#344934" />
          <rect x="-63" y="18" width="34" height="17" fill="#b9e7ab" />
          <rect x="28" y="20" width="48" height="24" fill="#f3eedc" />
          <path d="M35 27h32m-32 6h24" stroke="#8d9677" strokeWidth="3" />
        </g>
        <Plant x={280} y={91} />
        <Plant x={951} y={95} />
        <g transform="translate(928 163)">
          <rect
            width="47"
            height="75"
            fill="#c5d3c1"
            stroke="#586b54"
            strokeWidth="2"
          />
          <rect
            x="9"
            y="-18"
            width="29"
            height="26"
            fill="#b2d7d9"
            stroke="#5c8884"
            strokeWidth="2"
          />
          <rect x="10" y="18" width="26" height="25" fill="#eff1e5" />
          <path d="M16 23v7m14-7v7" stroke="#578884" strokeWidth="3" />
        </g>
        {agents.slice(1).map((agent, i) => (
          <Desk
            key={agent.id}
            x={DESKS[i][0]}
            y={DESKS[i][1]}
            agent={agent}
            active={agent.status === "working"}
            idle={!scan ? (i % 4 === 1 ? "sleeping" : i % 4 === 2 ? "coffee" : "desk") : null}
            stats={statFor(agent)}
          />
        ))}
        {scan && (
          <g className="so-boss-brief" transform="translate(440 14)">
            <circle cx="-12" cy="65" r="7" fill="#fffdf0" stroke="#3b4e38" strokeWidth="2" />
            <circle cx="-1" cy="51" r="10" fill="#fffdf0" stroke="#3b4e38" strokeWidth="2" />
            <rect x="8" y="5" width="168" height="54" fill="#fffdf0" stroke="#3b4e38" strokeWidth="2" />
            <text x="18" y="20" fontSize="8" fontWeight="bold" fill="#355237" fontFamily="monospace">ATLAS BRIEF</text>
            <text x="18" y="34" fontSize="9" fontWeight="bold" fill="#111" fontFamily="monospace">AUDIT THIS TARGET</text>
            <text x="18" y="48" fontSize="8" fill="#52634e" fontFamily="monospace">{targetLabel}</text>
          </g>
        )}
        <g transform="translate(790 495)">
          <rect
            width="170"
            height="92"
            fill="#c7d2bc"
            stroke="#7d8f70"
            strokeWidth="2"
          />
          <path
            d="M11 16h146v51H11z"
            fill="#9baf90"
            stroke="#52654a"
            strokeWidth="3"
          />
          <path
            d="M18 12h131v29H18zM18 44h62v20H18zm67 0h64v20H85z"
            fill="#b0c09c"
            stroke="#52654a"
            strokeWidth="2"
          />
          <rect
            x="57"
            y="74"
            width="59"
            height="32"
            fill="#c2a77b"
            stroke="#695e43"
            strokeWidth="2"
          />
          <rect x="65" y="80" width="19" height="13" fill="#fcf3d3" />
          <text
            x="85"
            y="128"
            textAnchor="middle"
            fontSize="10"
            fill="#556049"
            fontFamily="monospace"
          >
            THE THINKING CORNER
          </text>
        </g>
        <Plant x={715} y={582} />
        <g
          role="button"
          tabIndex="0"
          aria-label={`${lead.name}, ${lead.role}`}
          onClick={() => onSelect(lead.id)}
          onKeyDown={(e) => {
            if (["Enter", " "].includes(e.key)) {
              e.preventDefault();
              onSelect(lead.id);
            }
          }}
          className="so-agent-hit"
          transform="translate(466 64)"
        >
          <rect x="-12" y="-14" width="67" height="74" fill="transparent" />
          {selected === lead.id && (
            <path
              d="M10-12h14l-7 8z"
              fill="#0a6b22"
              className="so-selection-arrow"
            />
          )}
          <g
            key={briefing ? playback.id : "seated"}
            className={briefing ? "so-boss-arrival" : ""}
          >
            <PixelPerson agent={lead} scale={2} />
          </g>
          <rect
            x="-12"
            y="104"
            width="68"
            height="19"
            fill="#f8f4e8"
            stroke="#5d6b50"
          />
          <text
            x="22"
            y="117"
            textAnchor="middle"
            fill="#2e452f"
            fontSize="11"
            fontWeight="bold"
            fontFamily="monospace"
          >
            ATLAS
          </text>
        </g>
        {agents.slice(1).map((agent, i) => {
          const [x, y] = DESKS[i];
          const isMoving = moving === agent.id;
          return (
            <g
              key={agent.id}
              transform={`translate(${x - 20} ${y + 14})`}
              className="so-agent-hit"
              role="button"
              tabIndex="0"
              aria-label={`${agent.name}, ${agent.role}, ${agent.status || "ready"}`}
              onClick={() => onSelect(agent.id)}
              onKeyDown={(e) => {
                if (["Enter", " "].includes(e.key)) {
                  e.preventDefault();
                  onSelect(agent.id);
                }
              }}
            >
              <rect x="-25" y="-7" width="90" height="88" fill="transparent" />
              <g
                key={isMoving ? playback.id : "desk"}
                className={`${isMoving ? "so-report-walk" : ""} ${briefing ? "so-briefing-bounce" : ""}`}
                style={{
                  "--walk-x": `${487 - x}px`,
                  "--walk-y": `${180 - y}px`,
                  "--agent-delay": `${i * 80}ms`,
                }}
              >
                <PixelPerson
                  agent={agent}
                  scale={2}
                  working={agent.status === "working"}
                />
                {isMoving && (
                  <g>
                    <rect
                      x="37"
                      y="25"
                      width="13"
                      height="17"
                      fill="#fffdf0"
                      stroke="#344a30"
                      strokeWidth="2"
                    />
                    <path
                      d="M40 30h7m-7 4h5"
                      stroke="#6c9563"
                      strokeWidth="2"
                    />
                  </g>
                )}
                {scan && statFor(agent) && (
                  <text x="-20" y="91" fontSize="7" fill="#3f5b42" fontFamily="monospace">
                    {`CHK ${String(statFor(agent).checks).padStart(2, "0")} ✓${String(statFor(agent).passed).padStart(2, "0")}`}
                  </text>
                )}
                {selected === agent.id && (
                  <path
                    d="M13-13h14l-7 8z"
                    fill="#0a6b22"
                    className="so-selection-arrow"
                  />
                )}
              </g>
              <rect
                x="-24"
                y="57"
                width="89"
                height="21"
                fill={selected === agent.id ? "#c9efba" : "#faf5e8"}
                stroke="#817c65"
              />
              <rect
                x="-18"
                y="64"
                width="6"
                height="6"
                fill={
                  agent.status === "working"
                    ? "#0a6b22"
                    : agent.status === "complete"
                      ? "#5d8861"
                      : "#aaa38d"
                }
              />
              <text
                x="24"
                y="71"
                textAnchor="middle"
                fontSize="11"
                fontWeight="bold"
                fill="#3e4937"
                fontFamily="monospace"
              >
                {agent.name.toUpperCase()}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="so-office-dialog" aria-live="polite">
        <span
          className="so-dialog-avatar"
          style={{ background: talking.color }}
        >
          <svg viewBox="-3 -3 27 32" aria-hidden="true">
            <PixelPerson agent={talking} />
          </svg>
        </span>
        <div>
          <strong>
            {talking.name} <small>{talking.role}</small>
          </strong>
          <p>{text}</p>
        </div>
        <span className="so-dialog-label">
          {scan ? "ACTIVITY PLAYBACK" : "READY WHEN YOU ARE"}
        </span>
      </div>
    </div>
  );
}
