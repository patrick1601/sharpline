import { useState, useEffect, useCallback, useRef } from "react";

const SPORTS = [
  { key: "americanfootball_nfl", label: "NFL" },
  { key: "icehockey_nhl", label: "NHL" },
  { key: "basketball_nba", label: "NBA" },
  { key: "baseball_mlb", label: "MLB" },
  { key: "soccer_epl", label: "EPL" },
  { key: "soccer_uefa_champs_league", label: "Champions League" },
  { key: "soccer_usa_mls", label: "MLS" },
  { key: "americanfootball_ncaaf", label: "NCAAF" },
];

const MARKETS = [
  { key: "h2h", label: "Moneyline" },
  { key: "spreads", label: "Spreads" },
  { key: "totals", label: "Totals" },
];

// ─── MATH ─────────────────────────────────────────────────────────────────────
function americanToDecimal(american) {
  if (american > 0) return american / 100 + 1;
  return 100 / Math.abs(american) + 1;
}

function decimalToImpliedProb(decimal) {
  return 1 / decimal;
}

function noVigProb(oddsA, oddsB) {
  const probA = decimalToImpliedProb(americanToDecimal(oddsA));
  const probB = decimalToImpliedProb(americanToDecimal(oddsB));
  const total = probA + probB;
  return { a: probA / total, b: probB / total };
}

function calcEV(betOddsAmerican, trueProb) {
  const decimal = americanToDecimal(betOddsAmerican);
  return (trueProb * (decimal - 1) - (1 - trueProb)) * 100;
}

// ─── PROCESS ODDS ─────────────────────────────────────────────────────────────
function findValueBets(events, minEV) {
  const bets = [];
  for (const event of events) {
    const pinnacle = event.bookmakers?.find((b) => b.key === "pinnacle");
    const bet365 = event.bookmakers?.find((b) =>
      ["bet365", "betfair_ex_uk"].includes(b.key)
    );
    if (!pinnacle || !bet365) continue;

    for (const pinnMarket of pinnacle.markets) {
      const bet365Market = bet365.markets.find((m) => m.key === pinnMarket.key);
      if (!bet365Market) continue;
      const outcomes = pinnMarket.outcomes;
      if (outcomes.length < 2) continue;

      for (let i = 0; i < outcomes.length; i++) {
        const pinnOut = outcomes[i];
        const pinnOpponent = outcomes[i === 0 ? 1 : 0];
        const bet365Out = bet365Market.outcomes.find((o) => o.name === pinnOut.name);
        if (!bet365Out) continue;

        const { a: trueProb } = noVigProb(pinnOut.price, pinnOpponent.price);
        const ev = calcEV(bet365Out.price, trueProb);

        if (ev >= minEV) {
          bets.push({
            id: `${event.id}-${pinnMarket.key}-${pinnOut.name}`,
            sport: event.sport_title,
            homeTeam: event.home_team,
            awayTeam: event.away_team,
            commenceTime: event.commence_time,
            market: pinnMarket.key,
            outcome: pinnOut.name,
            pinnacleOdds: pinnOut.price,
            bet365Odds: bet365Out.price,
            trueProb: trueProb * 100,
            ev,
            pointsLine: pinnOut.point,
          });
        }
      }
    }
  }
  return bets.sort((a, b) => b.ev - a.ev);
}

// ─── FORMATTERS ───────────────────────────────────────────────────────────────
function fmtAmerican(n) {
  if (n === undefined || n === null) return "—";
  return n > 0 ? `+${n}` : `${n}`;
}

function fmtTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleDateString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function marketLabel(key) {
  return MARKETS.find((m) => m.key === key)?.label ?? key;
}

function evColor(ev) {
  if (ev >= 5) return "#00ff88";
  if (ev >= 3) return "#7dff6b";
  if (ev >= 1) return "#c8ff00";
  return "#ffd600";
}

// ─── MOCK DATA ────────────────────────────────────────────────────────────────
const MOCK_BETS = [
  { id: "mock-1", sport: "NHL", homeTeam: "Edmonton Oilers", awayTeam: "Calgary Flames", commenceTime: new Date(Date.now() + 3600000 * 3).toISOString(), market: "h2h", outcome: "Edmonton Oilers", pinnacleOdds: -145, bet365Odds: -130, trueProb: 59.2, ev: 4.8, pointsLine: null },
  { id: "mock-2", sport: "EPL", homeTeam: "Arsenal", awayTeam: "Chelsea", commenceTime: new Date(Date.now() + 3600000 * 18).toISOString(), market: "totals", outcome: "Over", pinnacleOdds: -108, bet365Odds: 100, trueProb: 51.9, ev: 3.6, pointsLine: 2.5 },
  { id: "mock-3", sport: "NBA", homeTeam: "Golden State Warriors", awayTeam: "Los Angeles Lakers", commenceTime: new Date(Date.now() + 3600000 * 6).toISOString(), market: "spreads", outcome: "Los Angeles Lakers", pinnacleOdds: 112, bet365Odds: 120, trueProb: 46.3, ev: 2.1, pointsLine: 4.5 },
  { id: "mock-4", sport: "MLB", homeTeam: "Toronto Blue Jays", awayTeam: "New York Yankees", commenceTime: new Date(Date.now() + 3600000 * 24).toISOString(), market: "h2h", outcome: "Toronto Blue Jays", pinnacleOdds: 135, bet365Odds: 150, trueProb: 42.6, ev: 1.3, pointsLine: null },
];

// ─── APP ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [selectedSports, setSelectedSports] = useState(["icehockey_nhl", "soccer_epl"]);
  const [selectedMarkets, setSelectedMarkets] = useState(["h2h", "totals"]);
  const [minEV, setMinEV] = useState(2);
  const [bets, setBets] = useState(MOCK_BETS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState(300);
  const [countdown, setCountdown] = useState(0);
  const [requestsLeft, setRequestsLeft] = useState(null);
  const [isMock, setIsMock] = useState(true);
  const [alertedBets, setAlertedBets] = useState(new Set());
  const [newAlerts, setNewAlerts] = useState([]);
  const [isConfigured, setIsConfigured] = useState(false);
  const intervalRef = useRef(null);
  const countdownRef = useRef(null);

  // Check if server is configured (API key set as env var on Vercel)
  useEffect(() => {
    fetch("/api/odds?sport=icehockey_nhl&markets=h2h")
      .then((r) => {
        if (r.status !== 500) setIsConfigured(true);
      })
      .catch(() => {});
  }, []);

  const fetchOdds = useCallback(async () => {
    setLoading(true);
    setError(null);
    const allBets = [];
    let remaining = null;

    for (const sport of selectedSports) {
      const marketsParam = selectedMarkets.join(",");
      // Calls our own serverless function — API key never exposed to browser
      const url = `/api/odds?sport=${sport}&markets=${marketsParam}`;

      try {
        const res = await fetch(url);
        remaining = res.headers.get("x-requests-remaining");
        if (!res.ok) {
          const body = await res.json();
          throw new Error(body.error || `HTTP ${res.status}`);
        }
        const data = await res.json();
        allBets.push(...findValueBets(data, minEV));
      } catch (e) {
        setError(e.message);
        setLoading(false);
        return;
      }
    }

    if (remaining) setRequestsLeft(remaining);

    const newBetIds = allBets.filter((b) => !alertedBets.has(b.id)).map((b) => b.id);
    if (newBetIds.length > 0 && alertedBets.size > 0) {
      const freshBets = allBets.filter((b) => newBetIds.includes(b.id));
      setNewAlerts(freshBets);
      if (Notification.permission === "granted") {
        freshBets.forEach((b) => {
          new Notification("🎯 Value Bet Alert", {
            body: `${b.outcome} | ${b.sport} | EV: +${b.ev.toFixed(1)}% | bet365: ${fmtAmerican(b.bet365Odds)}`,
          });
        });
      }
    }

    setAlertedBets(new Set(allBets.map((b) => b.id)));
    setBets(allBets.sort((a, b) => b.ev - a.ev));
    setIsMock(false);
    setLastUpdated(new Date());
    setLoading(false);
    setCountdown(refreshInterval);
  }, [selectedSports, selectedMarkets, minEV, alertedBets, refreshInterval]);

  useEffect(() => {
    if (!autoRefresh) return;
    intervalRef.current = setInterval(fetchOdds, refreshInterval * 1000);
    setCountdown(refreshInterval);
    return () => clearInterval(intervalRef.current);
  }, [autoRefresh, refreshInterval, fetchOdds]);

  useEffect(() => {
    if (!autoRefresh) return;
    countdownRef.current = setInterval(() => setCountdown((c) => (c > 0 ? c - 1 : refreshInterval)), 1000);
    return () => clearInterval(countdownRef.current);
  }, [autoRefresh, refreshInterval]);

  const requestNotifications = async () => {
    if (Notification.permission !== "granted") await Notification.requestPermission();
  };

  const toggleSport = (key) =>
    setSelectedSports((p) => p.includes(key) ? p.filter((s) => s !== key) : [...p, key]);

  const toggleMarket = (key) =>
    setSelectedMarkets((p) => p.includes(key) ? p.filter((m) => m !== key) : [...p, key]);

  return (
    <div style={S.root}>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } } * { box-sizing: border-box; }`}</style>

      {/* Header */}
      <div style={S.header}>
        <div>
          <div style={S.logo}><span style={S.logoIcon}>◈</span><span style={S.logoText}>SHARPLINE</span></div>
          <p style={S.tagline}>Pinnacle vs bet365 · Value Bet Scanner</p>
        </div>
        <div style={S.headerRight}>
          {requestsLeft && (
            <div style={S.pill}>
              <span style={{ color: "#888", fontSize: 11 }}>API calls left</span>
              <span style={{ color: "#fff", fontWeight: 700 }}>{requestsLeft}</span>
            </div>
          )}
          {lastUpdated && (
            <div style={S.pill}>
              <span style={{ color: "#888", fontSize: 11 }}>Updated</span>
              <span style={{ color: "#aaa", fontSize: 11 }}>{lastUpdated.toLocaleTimeString()}</span>
            </div>
          )}
        </div>
      </div>

      {/* Not configured banner */}
      {!isConfigured && (
        <div style={{ ...S.alertBanner, background: "#1a1000", borderColor: "#ffd60040", color: "#ffd600" }}>
          <span style={{ ...S.alertDot, background: "#ffd600", boxShadow: "0 0 8px #ffd600" }} />
          <span>API key not set — see README to add your Odds API key to Vercel environment variables</span>
        </div>
      )}

      {/* New alerts banner */}
      {newAlerts.length > 0 && (
        <div style={S.alertBanner}>
          <span style={S.alertDot} />
          <span>{newAlerts.length} new value bet{newAlerts.length > 1 ? "s" : ""} detected</span>
          <button style={S.alertDismiss} onClick={() => setNewAlerts([])}>✕</button>
        </div>
      )}

      <div style={S.layout}>
        {/* Sidebar */}
        <div style={S.sidebar}>

          {/* Scan button */}
          <div style={S.card}>
            <h3 style={S.cardTitle}>Scanner</h3>
            <button
              style={{ ...S.btn, opacity: isConfigured ? 1 : 0.4 }}
              onClick={fetchOdds}
              disabled={loading || !isConfigured}
            >
              {loading ? "Scanning..." : "▶ Scan Now"}
            </button>
            {!isConfigured && (
              <p style={{ ...S.hint, marginTop: 8, color: "#ffd60099" }}>
                Add ODDS_API_KEY to Vercel env vars first
              </p>
            )}
          </div>

          {/* Min EV */}
          <div style={S.card}>
            <h3 style={S.cardTitle}>Min EV Threshold</h3>
            <div style={S.evRow}>
              <span style={{ ...S.evValue, color: evColor(minEV) }}>+{minEV.toFixed(1)}%</span>
              <input type="range" min="0.5" max="10" step="0.5" value={minEV}
                onChange={(e) => setMinEV(parseFloat(e.target.value))} style={S.slider} />
            </div>
            <p style={S.hint}>
              {minEV < 2 ? "Low threshold — more bets, more noise" : minEV < 5 ? "Balanced — good signal quality" : "High threshold — only strong edges"}
            </p>
          </div>

          {/* Sports */}
          <div style={S.card}>
            <h3 style={S.cardTitle}>Sports</h3>
            <div style={S.tagGrid}>
              {SPORTS.map((s) => (
                <button key={s.key}
                  style={{ ...S.tag, ...(selectedSports.includes(s.key) ? S.tagActive : {}) }}
                  onClick={() => toggleSport(s.key)}>{s.label}</button>
              ))}
            </div>
          </div>

          {/* Markets */}
          <div style={S.card}>
            <h3 style={S.cardTitle}>Markets</h3>
            <div style={S.tagGrid}>
              {MARKETS.map((m) => (
                <button key={m.key}
                  style={{ ...S.tag, ...(selectedMarkets.includes(m.key) ? S.tagActive : {}) }}
                  onClick={() => toggleMarket(m.key)}>{m.label}</button>
              ))}
            </div>
          </div>

          {/* Auto Refresh */}
          <div style={S.card}>
            <h3 style={S.cardTitle}>Auto Refresh</h3>
            <div style={S.toggleRow}>
              <span style={{ color: "#aaa", fontSize: 13 }}>
                {autoRefresh ? `Every ${refreshInterval}s` : "Manual only"}
              </span>
              <button
                style={{ ...S.toggle, background: autoRefresh ? "#00ff88" : "#333" }}
                onClick={() => { if (!isConfigured) return; setAutoRefresh((v) => !v); requestNotifications(); }}
              >
                <div style={{ ...S.toggleDot, transform: autoRefresh ? "translateX(18px)" : "translateX(2px)" }} />
              </button>
            </div>
            {autoRefresh && (
              <div style={S.countdown}>
                Next scan in <span style={{ color: "#00ff88", fontWeight: 700 }}>{countdown}s</span>
              </div>
            )}
            <select style={S.select} value={refreshInterval} onChange={(e) => setRefreshInterval(Number(e.target.value))}>
              <option value={60}>Every 1 min</option>
              <option value={180}>Every 3 min</option>
              <option value={300}>Every 5 min</option>
              <option value={600}>Every 10 min</option>
            </select>
          </div>

        </div>

        {/* Main */}
        <div style={S.main}>
          <div style={S.statsBar}>
            <div style={S.stat}>
              <span style={S.statNum}>{bets.length}</span>
              <span style={S.statLabel}>Value Bets</span>
            </div>
            <div style={S.stat}>
              <span style={{ ...S.statNum, color: "#00ff88" }}>
                {bets.length > 0 ? `+${Math.max(...bets.map((b) => b.ev)).toFixed(1)}%` : "—"}
              </span>
              <span style={S.statLabel}>Best EV</span>
            </div>
            <div style={S.stat}>
              <span style={S.statNum}>
                {bets.length > 0 ? `+${(bets.reduce((s, b) => s + b.ev, 0) / bets.length).toFixed(1)}%` : "—"}
              </span>
              <span style={S.statLabel}>Avg EV</span>
            </div>
            {isMock && <div style={S.mockBadge}>DEMO DATA</div>}
          </div>

          {error && <div style={S.errorBox}><strong>Error:</strong> {error}</div>}

          {loading && (
            <div style={S.empty}>
              <div style={S.spinner} />
              <p style={{ color: "#555", marginTop: 16 }}>Scanning markets...</p>
            </div>
          )}

          {!loading && bets.length === 0 && (
            <div style={S.empty}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🔍</div>
              <p>No value bets found above +{minEV}% EV</p>
              <p style={{ color: "#555", fontSize: 13 }}>Try lowering the threshold or adding more sports</p>
            </div>
          )}

          {!loading && bets.map((bet) => <BetCard key={bet.id} bet={bet} />)}
        </div>
      </div>
    </div>
  );
}

function BetCard({ bet }) {
  const color = evColor(bet.ev);
  const oddsImprovement = bet.bet365Odds - bet.pinnacleOdds;
  return (
    <div style={S.betCard}>
      <div style={{ ...S.evBar, background: color }} />
      <div style={S.betBody}>
        <div style={S.betTop}>
          <div>
            <div style={S.matchup}>{bet.awayTeam} @ {bet.homeTeam}</div>
            <div style={S.meta}>
              <span style={S.sportChip}>{bet.sport}</span>
              <span style={S.marketChip}>{marketLabel(bet.market)}</span>
              {bet.pointsLine !== null && bet.pointsLine !== undefined && (
                <span style={S.lineChip}>{bet.pointsLine > 0 ? "+" : ""}{bet.pointsLine}</span>
              )}
              <span style={S.timeChip}>🕐 {fmtTime(bet.commenceTime)}</span>
            </div>
          </div>
          <div style={{ ...S.evBadge, borderColor: color, color }}>+{bet.ev.toFixed(1)}% EV</div>
        </div>
        <div style={S.outcomeRow}>
          <div style={S.outcomeName}>{bet.outcome}</div>
          <div style={S.oddsGrid}>
            <div style={S.oddsCol}>
              <span style={S.oddsLabel}>PINNACLE (NO-VIG)</span>
              <span style={S.oddsNum}>{fmtAmerican(bet.pinnacleOdds)}</span>
              <span style={{ fontSize: 11, color: "#666" }}>{bet.trueProb.toFixed(1)}% true prob</span>
            </div>
            <div style={S.arrow}>→</div>
            <div style={{ ...S.oddsCol, alignItems: "flex-end" }}>
              <span style={S.oddsLabel}>BET365</span>
              <span style={{ ...S.oddsNum, color }}>{fmtAmerican(bet.bet365Odds)}</span>
              <span style={{ fontSize: 11, color }}>{oddsImprovement > 0 ? "+" : ""}{oddsImprovement} pts better</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const S = {
  root: { fontFamily: "'IBM Plex Mono', 'Courier New', monospace", background: "#0a0a0a", minHeight: "100vh", color: "#e0e0e0" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "20px 28px", borderBottom: "1px solid #1e1e1e", background: "#0d0d0d" },
  headerRight: { display: "flex", gap: 12, alignItems: "center" },
  logo: { display: "flex", alignItems: "center", gap: 10 },
  logoIcon: { fontSize: 22, color: "#00ff88" },
  logoText: { fontSize: 20, fontWeight: 700, letterSpacing: "0.15em", color: "#fff" },
  tagline: { margin: "4px 0 0", color: "#555", fontSize: 12, letterSpacing: "0.08em" },
  pill: { display: "flex", flexDirection: "column", alignItems: "flex-end", background: "#151515", border: "1px solid #222", borderRadius: 6, padding: "4px 10px" },
  alertBanner: { display: "flex", alignItems: "center", gap: 10, background: "#0d2e1a", border: "1px solid #00ff8840", padding: "10px 28px", color: "#00ff88", fontSize: 13, fontWeight: 600 },
  alertDot: { width: 8, height: 8, borderRadius: "50%", background: "#00ff88", boxShadow: "0 0 8px #00ff88", flexShrink: 0 },
  alertDismiss: { marginLeft: "auto", background: "none", border: "none", color: "#00ff8888", cursor: "pointer", fontSize: 14 },
  layout: { display: "flex", minHeight: "calc(100vh - 80px)" },
  sidebar: { width: 260, flexShrink: 0, borderRight: "1px solid #1a1a1a", padding: "20px 16px", display: "flex", flexDirection: "column", gap: 14, overflowY: "auto", background: "#0c0c0c" },
  card: { background: "#111", border: "1px solid #1e1e1e", borderRadius: 8, padding: "14px" },
  cardTitle: { margin: "0 0 10px", fontSize: 11, letterSpacing: "0.12em", color: "#555", textTransform: "uppercase", fontWeight: 600 },
  btn: { width: "100%", background: "#00ff88", color: "#000", border: "none", borderRadius: 6, padding: "9px", fontFamily: "inherit", fontSize: 12, fontWeight: 700, letterSpacing: "0.05em", cursor: "pointer" },
  hint: { margin: "0 0 8px", color: "#555", fontSize: 11, lineHeight: 1.5 },
  link: { color: "#00ff8899" },
  evRow: { display: "flex", flexDirection: "column", gap: 8 },
  evValue: { fontSize: 28, fontWeight: 700, letterSpacing: "-0.02em" },
  slider: { width: "100%", accentColor: "#00ff88" },
  tagGrid: { display: "flex", flexWrap: "wrap", gap: 6 },
  tag: { background: "#0a0a0a", border: "1px solid #2a2a2a", color: "#666", borderRadius: 4, padding: "4px 8px", fontSize: 11, cursor: "pointer", fontFamily: "inherit" },
  tagActive: { background: "#001a0d", border: "1px solid #00ff8860", color: "#00ff88" },
  toggleRow: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 },
  toggle: { width: 40, height: 22, borderRadius: 11, border: "none", cursor: "pointer", position: "relative", transition: "background 0.2s", flexShrink: 0 },
  toggleDot: { position: "absolute", top: 3, width: 16, height: 16, borderRadius: "50%", background: "#000", transition: "transform 0.2s" },
  countdown: { fontSize: 12, color: "#555", marginBottom: 8 },
  select: { width: "100%", background: "#0a0a0a", border: "1px solid #2a2a2a", borderRadius: 6, padding: "7px 8px", color: "#aaa", fontSize: 12, fontFamily: "inherit" },
  main: { flex: 1, padding: "20px 24px", overflowY: "auto" },
  statsBar: { display: "flex", gap: 24, alignItems: "center", marginBottom: 20, paddingBottom: 16, borderBottom: "1px solid #1a1a1a", flexWrap: "wrap" },
  stat: { display: "flex", flexDirection: "column", gap: 2 },
  statNum: { fontSize: 24, fontWeight: 700, lineHeight: 1 },
  statLabel: { fontSize: 11, color: "#555", letterSpacing: "0.08em" },
  mockBadge: { marginLeft: "auto", background: "#1a1400", border: "1px solid #ffd60030", color: "#ffd600", fontSize: 11, padding: "4px 10px", borderRadius: 4, letterSpacing: "0.06em" },
  errorBox: { background: "#1a0a0a", border: "1px solid #ff4a4a40", color: "#ff8080", padding: "12px 16px", borderRadius: 8, fontSize: 13, marginBottom: 16 },
  empty: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "80px 0", color: "#333" },
  spinner: { width: 32, height: 32, border: "2px solid #222", borderTop: "2px solid #00ff88", borderRadius: "50%", animation: "spin 0.8s linear infinite" },
  betCard: { display: "flex", background: "#0f0f0f", border: "1px solid #1e1e1e", borderRadius: 10, marginBottom: 12, overflow: "hidden" },
  evBar: { width: 4, flexShrink: 0 },
  betBody: { flex: 1, padding: "14px 16px" },
  betTop: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 12, gap: 12 },
  matchup: { fontSize: 15, fontWeight: 600, color: "#ddd", marginBottom: 6 },
  meta: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" },
  sportChip: { background: "#1a1a1a", border: "1px solid #2a2a2a", color: "#888", fontSize: 10, padding: "2px 6px", borderRadius: 3, letterSpacing: "0.08em" },
  marketChip: { background: "#0a1a12", border: "1px solid #00ff8825", color: "#00ff8899", fontSize: 10, padding: "2px 6px", borderRadius: 3 },
  lineChip: { background: "#1a1200", border: "1px solid #ffd60025", color: "#ffd60099", fontSize: 10, padding: "2px 6px", borderRadius: 3 },
  timeChip: { color: "#444", fontSize: 11 },
  evBadge: { border: "1px solid", borderRadius: 6, padding: "5px 10px", fontSize: 13, fontWeight: 700, letterSpacing: "0.04em", whiteSpace: "nowrap", flexShrink: 0 },
  outcomeRow: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16 },
  outcomeName: { fontSize: 13, color: "#bbb", fontWeight: 600, flex: 1 },
  oddsGrid: { display: "flex", alignItems: "center", gap: 14 },
  oddsCol: { display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2 },
  oddsLabel: { fontSize: 10, color: "#444", letterSpacing: "0.06em" },
  oddsNum: { fontSize: 20, fontWeight: 700, color: "#bbb" },
  arrow: { color: "#333", fontSize: 18 },
};
