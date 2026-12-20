# OrderBlock Live on Vercel

Files:
- index.html: the website (board, charts, X-Ray, journal, alerts)
- api/candles.js: serverless function that fetches live 5-minute NSE candles
- api/screener.js, api/dcf.js, api/desk.js: AI desk tools (screener, DCF, risk, earnings, portfolio builder, technicals, dividends, sector, patterns)
- api/_prompts.js, api/_claude.js, api/_stats.js, api/_desk-tools.json: shared code (files starting with _ are not separate endpoints)
- api/research.js: AI company research with Claude API + web search (Company research tab)
- api/deals.js: NSE bulk/block deals and delivery % (Money flow tab)
- api/flows.js: FII/DII cash flows and F&O participant open interest from NSE (FII/DII terminal tab)
- vercel.json: gives the function up to 30 seconds

## Deploy with GitHub (works from a browser)
1. Create a new repository on github.com, e.g. orderblock-live.
2. Upload these files, keeping the api folder ("Add file" > "Upload files", drag the whole unzipped folder).
3. Go to vercel.com > Add New > Project > import that repository.
4. Framework preset: Other. Leave build and output settings empty. Click Deploy.
5. You get a link like https://orderblock-live.vercel.app. Anyone can open it, no login.

## Deploy with the Vercel CLI
    npm i -g vercel
    cd orderblock-live
    vercel --prod

## Check it
Open https://YOUR-SITE.vercel.app/api/candles. You should see JSON with stock symbols.
The badge on the site should say "Live · Yahoo Finance NSE". If it says "Simulated feed",
Yahoo refused the request; wait a minute and reload.

Also open https://YOUR-SITE.vercel.app/api/flows. If `errors` mentions HTTP 401/403, NSE blocked Vercel's server; the terminal then shows sample data. Running server.py from India on your own PC usually works.

## Turn on Company research and the AI desk
In Vercel: Project > Settings > Environment Variables, add ANTHROPIC_API_KEY with your key from console.anthropic.com, then redeploy. Visitors never see the key and never log in.
Each company is researched at most once per 10 minutes (Vercel caches it). Cost is Claude API tokens plus $10 per 1,000 web searches.
Research can take 1-3 minutes; vercel.json allows the function up to 300 seconds. If your plan allows less, lower MAX_SEARCHES (env var, default 10).

Every change you push to GitHub redeploys automatically.
