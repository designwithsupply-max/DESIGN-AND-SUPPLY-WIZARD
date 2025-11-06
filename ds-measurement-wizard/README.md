# Design & Supply — 3 steps Measurement Wizard

## Quick start
```bash
npm i
npm run dev
```
Open http://localhost:5173

## Deploy (Vercel — shareable link)
1. Push this folder to a new GitHub repo.
2. Go to https://vercel.com/new → Import the repo → Framework: Vite.
3. Set Environment Variables (optional):
   - `VITE_WEBHOOK_URL` — your Make/Zapier/Airtable webhook
   - `VITE_CAL_URL` — your scheduling page (e.g., https://cal.com/your-handle)
4. Deploy → you’ll get a public link.

**No-rebuild override:** you can also set `window.DS_WIZARD_WEBHOOK` and `window.DS_WIZARD_CAL_URL` in `index.html` for quick changes without redeploy.

## Deploy (Netlify — no Git)
1. `npm run build`
2. Drag the `dist` folder to https://app.netlify.com/drop to get a public link.

## Shopify embed
Upload the built JS file under **Content → Files**, create a page, and add this Custom Liquid block:
```liquid
<div id="root"></div>
<script src="{{ 'your-built-file.js' | file_url }}" type="module"></script>
```

## Tracking leads
Set a webhook (Make/Zapier/Airtable) in `.env` or `index.html` to receive the submission payload.
