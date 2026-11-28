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

## Try it online

👉 **https://pathflow-seven.vercel.app** — no install needed. Step-by-step instructions are [below](#trying-out-the-hosted-app).

## Deploy on Vercel

The hosted app above runs on Vercel. To deploy your own copy:

1. Import this repository at https://vercel.com/new (framework preset **Other**; `vercel.json` already points the output at `public/`).
2. Under **Settings → Environment Variables** add `ORS_API_KEY` with your key (enable Production, and Preview if you use preview deployments).
3. Deploy. Changing an environment variable requires a redeploy to take effect.

Notes:

- The browser never sees the API key: the app calls its own `/api/optimize` function, which adds the key server-side.
- That endpoint is public on a public deployment, so anyone with the URL can spend your ORS quota. Use Vercel's **Deployment Protection** if the site should be private.
- Never commit a real key. `.env*` is git-ignored except `.env.example`.

### Trying out the hosted app

Open https://pathflow-seven.vercel.app in a desktop browser, then:

1. **Check the start.** The postcode box shows `LS9 0BT`. Press **Locate** (or click in the box and press **Enter**). The map centres on the neighbourhood and the pin marks the **station**, where every UGV starts and returns to reload.
2. **See the defects.** The paper's 9 defects load by default, drawn as orange dots. **Hover** over any dot to see its dimensions, area, volume, material needed and estimated repair time.
3. **Pick a fleet size.** Type a number in **Fleet size** (the free routing tier allows 1–3 UGVs).
4. **(Optional) change the model.** Press **Parameters** to edit payload, UGV speed and the repair-time coefficients.
5. **Press Plan routes.** The route plan table lists each UGV's trips (travel and repair time, material carried), and the routes appear on the map. Hover a defect again to see which UGV it was assigned to.
6. **Run the simulation.** Choose a speed in the dropdown next to the buttons (for example `15×`), then press **▶**. Toy-truck UGVs drive their planned trips while the dispatch board and chart show progress. Press **▶** again to pause and **↺** to reset.
7. **Try your own data.** Download one of the [sample datasets](#defect-csv-and-sample-datasets), press **Load CSV**, choose the file, then press **Plan routes** again. Press **ⓘ** next to **Load CSV** to see the required columns.

If planning fails, the red banner explains why (for example, more than 3 UGVs or more than 50 jobs on the free tier, or the daily request limit being used up).

## Run locally

Requires Node 18+.

```bash
cp .env.example .env.local      # then put your ORS key in .env.local (git-ignored)
npm run dev                     # → http://localhost:3000
```

Open it through that URL, **not** by double-clicking `index.html`: pages opened from disk can't reach `/api/optimize`, and OpenStreetMap's tile servers refuse requests that carry no Referer header (the map would stay grey).

Get a free key at https://openrouteservice.org/dev/#/signup. Optimisation requests go to `https://api.heigit.org/vroom/v0` (the old `api.openrouteservice.org` address was retired); set `ORS_UPSTREAM_URL` to point elsewhere, e.g. a self-hosted VROOM.

## ORS free-tier limits (at time of writing — see https://openrouteservice.org/restrictions/)

Per optimisation request: up to 3 vehicles and 50 jobs; also 40 requests/minute and 500 requests/day. The UI checks fleet size and job count before calling and explains any API error. Larger fleets need a paid plan or a self-hosted ORS/VROOM.

## Defect CSV and sample datasets

Header row required, one row per defect (also shown under the ⓘ button in the app):

```csv
id,defect_type,length_m,width_m,depth_m,lat,lng
0,pothole,1.0,0.5,0.2,53.78860943,-1.52026530
```

Dimensions in metres; `lat`/`lng` in WGS84 decimal degrees. All samples are around the `LS9 0BT` station.

| Dataset | Defects | What it is for | Download |
|---|---|---|---|
| [`paper_9_defects.csv`](dataset/paper_9_defects.csv) | 9 | The paper's dataset. It is already pre-loaded in the app. | [⬇ download](https://github.com/shripalmehta/PathFlow/raw/HEAD/dataset/paper_9_defects.csv) |
| [`small_5_defects.csv`](dataset/small_5_defects.csv) | 5 | A quick run, including one large defect (about 2,160 kg of material) that exceeds the default 1,000 kg payload, so it is split across trips. | [⬇ download](https://github.com/shripalmehta/PathFlow/raw/HEAD/dataset/small_5_defects.csv) |
| [`medium_12_defects.csv`](dataset/medium_12_defects.csv) | 12 | More defects of mixed sizes. Try different fleet sizes (1 to 3) and compare the makespan. | [⬇ download](https://github.com/shripalmehta/PathFlow/raw/HEAD/dataset/medium_12_defects.csv) |

Right-clicking a download link and choosing "Save link as…" also works.

## Current limitations / next steps

- Fleet is homogeneous; reload at the station is instantaneous; battery/fuel and weather are out of scope (as in the paper).
- Fault tolerance (re-assigning work when a UGV fails) and the Webots digital twin from the paper are not part of the web app yet.
- Basemap tiles come from OpenStreetMap's volunteer-run servers, which suit demos and low traffic; use a dedicated tile provider for heavy production use.

## License

MIT — see [LICENSE](LICENSE). Free to use, including for teaching and learning; please cite the paper above if you build on the method.
