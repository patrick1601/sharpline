export default async function handler(req, res) {
  // Allow CORS from same origin
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  if (req.method === "OPTIONS") return res.status(200).end();

  const { sport, markets, regions = "uk" } = req.query;

  if (!sport) {
    return res.status(400).json({ error: "Missing sport parameter" });
  }

  const apiKey = process.env.ODDS_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "API key not configured on server" });
  }

  const marketsParam = markets || "h2h";
  const url = `https://api.the-odds-api.com/v4/sports/${sport}/odds/?apiKey=${apiKey}&regions=${regions}&markets=${marketsParam}&bookmakers=pinnacle,bet365&oddsFormat=american`;

  try {
    const upstream = await fetch(url);
    const data = await upstream.json();

    // Forward the remaining requests header
    const remaining = upstream.headers.get("x-requests-remaining");
    if (remaining) res.setHeader("x-requests-remaining", remaining);

    return res.status(upstream.status).json(data);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
