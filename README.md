# ◈ Sharpline — Value Bet Scanner (Vercel Edition)

Compares Pinnacle (sharp book) odds vs bet365 to surface positive EV bets.
Your Odds API key lives securely on the server — never exposed to the browser.

---

## Deploy to Vercel (Step-by-Step)

### Step 1 — Create a GitHub account (if you don't have one)
Go to https://github.com and sign up. It's free.

### Step 2 — Upload this project to GitHub
1. Go to https://github.com/new
2. Name it `sharpline`, keep it Private, click **Create repository**
3. On the next page, click **uploading an existing file**
4. Drag the entire contents of this folder into the upload area
   (make sure to include the `api/` folder, `src/` folder, and all config files)
5. Click **Commit changes**

### Step 3 — Create a Vercel account
Go to https://vercel.com and sign up using your GitHub account.

### Step 4 — Import your project
1. On your Vercel dashboard, click **Add New → Project**
2. Find and select your `sharpline` GitHub repo
3. Vercel will auto-detect it as a Vite project
4. Click **Deploy** — it will build and give you a live URL

### Step 5 — Add your API key (critical!)
1. Go to your project on Vercel dashboard
2. Click **Settings → Environment Variables**
3. Add a new variable:
   - **Name:** `ODDS_API_KEY`
   - **Value:** your key from https://the-odds-api.com
   - **Environment:** Production, Preview, Development (check all three)
4. Click **Save**
5. Go to **Deployments** and click **Redeploy** on the latest deployment

### Step 6 — Open on iPhone
1. Visit your Vercel URL (looks like `sharpline-xxx.vercel.app`) in Safari on iPhone
2. Tap the **Share** button (box with arrow)
3. Tap **Add to Home Screen**
4. Name it "Sharpline" and tap **Add**

It now lives on your home screen like a native app. ✓

---

## How It Works

Your API key is stored as a Vercel environment variable (server-side only).
When you hit "Scan", the app calls `/api/odds` — a serverless function on Vercel
that fetches from the-odds-api.com using your key, then returns the data.
The key never touches your browser.

The EV calculation:
1. Strip Pinnacle's vig → get true probability of each outcome
2. Apply true prob to bet365's offered odds
3. EV% = (true_prob × decimal_odds) − 1
4. Flag anything above your threshold

## EV Guide
- **+1–2%** — Marginal edge
- **+3–4%** — Solid value, good bet
- **+5%+**  — Strong edge, prioritize these

## API Key Tips
- Free tier: 500 requests/month
- Each scan uses 1 request per sport selected
- Set auto-refresh conservatively (5–10 min) to preserve quota
- Paid plan ($10/mo) gives 10,000 requests — worth it if you use this daily
