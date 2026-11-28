# PathFlow

Pothole repair automation framework using fleets of unmanned ground vehicles (UGVs): load a neighbourhood's road-surface defects, plan material-aware trips for a fleet, and watch the plan play out in a live simulation.

It implements the planning workflow from:

> S. Mehta, A. B. Yusuf, S. Ghafari, *Data-driven framework for pothole repair automation using unmanned ground vehicle fleets*, Automation in Construction 174 (2025) 106176. https://doi.org/10.1016/j.autcon.2025.106176

## What it does

- Enter a UK postcode → the neighbourhood is shown on an OpenStreetMap map, with the postcode pin as the **station** (where UGVs start, return to reload asphalt mix, and dock).
- Loads road-surface defects (default: the paper's 9-defect dataset for LS9 0BT, or upload a CSV) and shows them on the map with hover tooltips (dimensions, area, volume, material, estimated repair time, assigned UGV).
- Choose the fleet size (homogeneous fleet — all UGVs equally capable) and plan trips with [OpenRouteService](https://openrouteservice.org) job optimisation (VROOM). Jobs larger than the payload are split; extra trips are planned until every job is assigned. A UGV continues from defect to defect while it still carries material.
- Run a simulation: toy-truck UGVs drive their planned trips on the map, with a dispatch board (status, jobs done, payload) and a distance–time chart.

Model (editable under **Parameters**): material = density × volume (Eq. 1, 2400 kg/m³); repair time T = a·v + b·s + c (Eq. 2, with v = defect volume and s = defect surface area); defects are treated as cuboids. Defaults: payload 1000 kg, UGV speed 2 m/s, a = 600 s/m³, b = 50 s/m², c = 20 s.

## Architecture

```
public/index.html   static single-page app (Leaflet + OSM tiles, postcodes.io, PapaParse from cdnjs)
api/optimize.js     Vercel Function: server-side proxy to ORS /optimization — holds the API key
dev-server.js       zero-dependency local server that mirrors the Vercel layout
vercel.json         output directory + headers
```

The browser never sees the ORS key: it calls same-origin `POST /api/optimize`, and the function adds the key from the `ORS_API_KEY` environment variable. The proxy forwards only `jobs`, `vehicles` and `options`, caps request size (200 jobs / 20 vehicles), times out after 25 s, and relays ORS's status and error body unchanged so the UI can show the real reason.

## Run locally

Requires Node 18+.

```bash
cp .env.example .env.local      # then put your ORS key in .env.local (git-ignored)
npm run dev                     # → http://localhost:3000
```

Open it through that URL, **not** by double-clicking `index.html`: pages opened from disk can't reach `/api/optimize`, and OpenStreetMap's tile servers refuse requests that carry no Referer header (the map would stay grey).

Get a free key at https://openrouteservice.org/dev/#/signup. Optimisation requests go to `https://api.heigit.org/vroom/v0` (the old `api.openrouteservice.org` address was retired); set `ORS_UPSTREAM_URL` to point elsewhere, e.g. a self-hosted VROOM.

## Deploy on Vercel

1. Import this repository at https://vercel.com/new (framework preset **Other**; `vercel.json` already points the output at `public/`).
2. Under **Settings → Environment Variables** add `ORS_API_KEY` with your key (enable Production, and Preview if you use preview deployments).
3. Deploy. Changing an environment variable requires a redeploy to take effect.

Notes:

- The `/api/optimize` endpoint is public on a public deployment, so anyone with the URL can spend your ORS quota. Use Vercel's **Deployment Protection** if the site should be private.
- Never commit a real key. `.env*` is git-ignored except `.env.example`.

## ORS free-tier limits (at time of writing — see https://openrouteservice.org/restrictions/)

Per optimisation request: up to 3 vehicles and 50 jobs; also 40 requests/minute and 500 requests/day. The UI checks fleet size and job count before calling and explains any API error. Larger fleets need a paid plan or a self-hosted ORS/VROOM.

## Defect CSV

Header row required, one row per defect (also shown under the ⓘ button in the app):

```csv
id,defect_type,length_m,width_m,depth_m,lat,lng
0,pothole,1.0,0.5,0.2,53.78860943,-1.52026530
```

Dimensions in metres; `lat`/`lng` in WGS84 decimal degrees.

## Current limitations / next steps

- Fleet is homogeneous; reload at the station is instantaneous; battery/fuel and weather are out of scope (as in the paper).
- Fault tolerance (re-assigning work when a UGV fails) and the Webots digital twin from the paper are not part of the web app yet.
- Basemap tiles come from OpenStreetMap's volunteer-run servers, which suit demos and low traffic; use a dedicated tile provider for heavy production use.

## License

MIT — see [LICENSE](LICENSE). Free to use, including for teaching and learning; please cite the paper above if you build on the method.
