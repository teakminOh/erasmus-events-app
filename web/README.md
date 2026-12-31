# Student website

Run the Core API on port 8080. From this directory run `npm ci` and `npm run dev`. Open http://localhost:5173. The API uses the local Vite origin by default. Sign in with a seed account from the walking-skeleton runbook. Tokens are held for the current browser tab. Build with `npm run build`.

For a free Vercel test project, import this repository, select the **Vite** preset and set the root directory to `web`. Set the public build variable `VITE_API_URL=https://core-api-test-refs.onrender.com`. Use a stable deployment domain. Add that exact HTTPS origin to `CORS_ALLOWED_ORIGINS` on the Render test API and redeploy it. Keep existing required origins in its comma-separated list. The build adds a Content Security Policy that only allows that API and Supabase Storage ([vite.config.js](vite.config.js)); Vercel adds the other security headers ([vercel.json](vercel.json)).

The browser tests run against an isolated Core API with seed fixtures. Start that API, run `npm run build`, `npx playwright install chromium`, then `npm run test:e2e`. CI performs the same journey. Run the hosted restart check with the separate acceptance student after enabling the database profile.
