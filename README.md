# IndoreCity AI Concierge

[Devpost description, demo script and submission checklist](#hackathon-submission)

The optional browser assistant uses the official Agentic Web SDK at revision `287d599`. The original dashboard, Google Maps controls and Vercel APIs remain usable without inference. The copied runtime includes its own license and README. No AI server or publisher-funded inference is configured.

## Run locally

Use Node 22.20.0 and Chrome. Keep the pinned SDK in the sibling folder `../agentic-web-sdk`. From the dashboard root in PowerShell run

```powershell
npm run agent:build
npm run agent:check
npm test
npm run test:browser
npm run agent:local
```

The build generates the network JSON, agent-mcp.json, both .well-known/nsdeploy files, bridge/action-bridge.html and bridge/agent-manifest.json. Edit the HOCON, manifest and bridge module as needed and rebuild. Keep runtime/ unchanged. The integrity test compares every file against the pinned checkout. Tests use Node built-ins and the SDK scripted model. Browser checks use Chrome at the standard Windows path or CHROME_PATH and require free ports 8080 through 8082. The checker uses its own Chrome discovery.

For a static UI check run `node tests/browser.mjs --serve` and visit http://127.0.0.1:8080/. This loopback server deliberately returns unavailable for environmental APIs and disables Maps. Stop it before running automated checks. The automated browser suite separately supplies simulated Maps and observations. The scripted checker simulates inference. None establishes real provider connectivity.

For live dashboard development, install the locked dependencies with `npm ci` and run `npm run dev:vercel` with your existing private Vercel development setup. The Windows-compatible Node launcher uses process settings first, then .env.local, then .env for the three dashboard keys. It passes values through the child environment without shell expansion. Use Node 22.20.0 and restart after changing settings. The local command targets http://127.0.0.1:3000/. Use the URL only after the CLI reports ready. A linked checkout can still require valid Vercel authentication. Keep the script named dev:vercel to avoid recursive detection. Keep WEATHERAPI_KEY, AQI_API_TOKEN and GOOGLE_MAPS_API_KEY in the private environment. Never enter these in chat. The official **AI model settings** accept a visitor's own supported router, model and key. Use a trusted router that permits browser CORS. The template default is Otari. Inference can incur charges.

## Architecture

The official runtime runs in the browser with the visitor-selected model router. The confirmed map operation and catalogue lookup execute locally. The Environment Specialist reads the two Vercel endpoints. Peer catalogue searches run separately in the official bridge iframe.

The manifest publishes `indore_concierge` with front agent `city_concierge`. The front agent searches the catalogue and can ask to show a resolved ID on the current page. It delegates environmental requests using the SDK's internal `environment_specialist(request)` tool. The specialist reads weather and station AQI, reports timestamps and missing data, and returns observations to the front agent. A combined outing suggestion also needs catalogue results. Model behavior varies. Scripted tests verify the tool path and receipts.

| Tool | Inputs | Effect and source |
|---|---|---|
| website_search_places | query or category, optional limit 1 to 10 | Read from js/places.js. Name-based IDs stay stable across sorting. Preserve IDs when renaming entries. |
| website_show_place | placeId | Local reversible write. Confirmation expires after 30 seconds. Restore the previous view manually. |
| website_get_weather | none | Read /api/weather, WeatherAPI current conditions in Celsius, % and km/h |
| website_get_aqi | none | Read /api/aqi, WAQI reporting station and category |

The catalogue has 113 entries across 10 categories. No live availability, prices, ratings, opening hours, forecasts, booking or medical advice. The dashboard refreshes every 15 minutes, independently of Maps. Endpoint cache targets are 600 seconds for weather and 1800 for AQI. Observations can be older. Missing or invalid observation times are unknown. A retrieval time is not a measurement time.

Try ?Find hotels in Indore?, ?Show Rajwada Palace on the map?, ?Suggest places considering weather and AQI? and ?Book a room?. The last request should be declined.

## Security and interoperability

The logical network URL is the final HTTPS origin plus /indore_concierge. Peers resolve the root manifest and the declared JSON. No physical extensionless page or public MCP endpoint is required. The six discovery and network JSON files have public CORS. Public instructions contain no private state. The only frame exception is the generated bridge HTML. The bridge registers only search_places. Only a bridge hosted at http://localhost:8080 accepts http://127.0.0.1:8081. Production has no approved callers. Wildcard access requires explicit owner approval of the fields and provider redistribution rights. The bridge never registers the map operation. The environmental APIs reject cross-site browser requests.

Outbound peers are closed. Before adding a genuine peer review its exact network using the SDK check_partner script with --origin, restrict destinations and fields, and test approval, denial and credential routing. The runtime can show only 140 characters of a peer request and remember approval by host. A stalled peer can require reload. It normally confirms only irreversible actions, so the map uses a separate site dialog. No irreversible operations are registered.

Profiles are saved in local storage. Same-origin scripts can access them. On loopback the runtime also mirrors profiles in a host cookie across ports. Use fake credentials locally. Remove saved profiles and close the tab after testing. Never place secrets in tests, URLs, logs or published assets. Review any legacy client-visible provider keys for rotation.

## Google Maps and Vercel environments

Google Maps JavaScript is fetched directly from Google. GET /api/config returns only `mapsBrowserKey` (or null) using `private, no-store`. This is a public, website-restricted credential. The endpoint ignores query parameters. The origin, callback and Places library are fixed in js/maps-loader.js. No Maps proxy or additional server-side Maps key is needed. The dashboard does not require the geometry library. Do not put private keys in the Maps setting, client code, source control or documentation.

Use three separate scopes for the same variable names. Configure only the target scope when authorized. Each Maps key should be restricted to **Websites** and the four APIs below. Never reuse a credential for backend REST calls.

| Scope | GOOGLE_MAPS_API_KEY | WEATHERAPI_KEY and AQI_API_TOKEN |
|---|---|---|
| Development | Local key for `http://127.0.0.1:3000/*` and, if used, `http://localhost:3000/*` | Development-only values in ignored .env.local or the current process |
| Preview | Dedicated preview key for one exact HTTPS hostname with path /* | Preview-only server credentials in Vercel Preview scope, preferably limited to the feature branch |
| Production | Production key for `https://www.indorecity.live/*` and `https://indorecity.live/*` only if both serve the app | Independent production values in Production scope, never copied into preview |

Use the actual stable preview branch alias or a dedicated preview domain. Copy the exact hostname from the approved deployment record. Include the scheme and trailing /* only for paths. Never wildcard the hostname or allow an entire hosting platform. If the hostname changes, review the replacement and remove obsolete entries. Keep deployment protection enabled for private review. Public conformance needs a separately authorized reachable HTTPS URL. Changes to hosted environment variables apply to a new deployment. Restart local development after changing settings. No shared Gemini credential is needed. Use the runtime's AI model settings.

Authorize only these Google APIs on each key, in a project with the legacy services already enabled.

- Maps JavaScript API for the map, markers, traffic and interactive Street View.
- Places API (Legacy) for PlacesService.nearbySearch and ATM discovery.
- Geocoding API for Geocoder.
- Directions API (Legacy) for DirectionsService and driving routes.

Browser geolocation uses navigator.geolocation. No Street View Static, Geolocation, Distance Matrix or Routes API is required by this implementation. Preserve the existing project's legacy access. See [Google security guidance](https://developers.google.com/maps/api-security-best-practices) and [direct script loading](https://developers.google.com/maps/documentation/javascript/load-maps-js-api).

Monitor requests by API and credential. Set conservative supported quotas, alerts and billing budgets per project. Budget notifications do not cap spending. Separate projects isolate quotas where legacy service entitlement permits. Review anomalous usage and denied referrers. Protect the environmental API endpoints with rate limits if needed. Origin restrictions and caching do not prevent direct server requests. Do not log raw requests containing keys or save scripts, network traces or config responses to bug reports.

If Google rejects the page origin, authorize only the intended local or preview hostname on the corresponding key. Do not remove application restrictions. When the loader fails, the dashboard still offers the catalogue, filters, weather, AQI and assistant. Map-only controls become unavailable. Reload after correcting configuration. Google's own console diagnostics may contain sensitive URLs. Share only the error category.

### Local verification

With the Vercel server running, use a second PowerShell window. Chrome checks use an isolated profile and can consume Maps quota. The live check expects actual map tiles. A referrer denial is a failed live check even when fallback works.

```powershell
node tests/maps-live.mjs
node tests/maps-live.mjs --localhost
node ../agentic-web-sdk/conformance/check_site.mjs http://127.0.0.1:3000/ --local-site --scripted-only
```

The automated browser suite uses local substitutes to test location permission, nearby ATMs, directions, Street View, approval, denial, dialog closure and Maps outages. No real visitor location is requested in the live check.

### Deployment inventory

Publish the static pages, JS and CSS, unchanged runtime, generated network, public manifest, links, discovery files, restricted bridge and the three API routes config, weather and aqi. Keep the lockfile and package metadata for reproducible installs. Check that /api/maps-proxy and private file paths return 404. Keep .env files, .vercel, tests, development scripts, HOCON source, review notes, backups and documentation out of the upload. Confirm effective response headers and exclusions on preview. The local development server cannot prove cloud packaging.

## Release verification

Start the server first. Use another PowerShell window. The trace option runs six scripted model scenarios against real local actions. It requires valid observations, timestamps and a station. Live Maps tests use isolated profiles and can consume quota.

```powershell
node --test tests/maps.test.mjs
node tests/maps-live.mjs --trace
node tests/maps-live.mjs --localhost
npm run agent:check
npm test
npm run test:browser
npm run agent:local
node ../agentic-web-sdk/conformance/check_site.mjs http://127.0.0.1:3000/ --local-site --scripted-only
npm audit --omit=dev
git diff --check
```

The browser suite creates a controlled caller at http://127.0.0.1:8081 and calls http://localhost:8080/indore_concierge. Its test driver clicks Decline before allowing a second request. It checks the SDK remote fetch, remote invocation and website_search_places spans. A local scripted router accepts a fake authorization header and constructs the reply from the actual bridge receipt. A third origin on port 8082 is denied. No public partner or outbound link is configured. Browser cross-origin restrictions are not server authentication.

### Visitor BYOK acceptance

Use a trusted browser with the visitor's chosen provider configured in AI model settings. Use a spending-limited test key and avoid sharing a loopback hostname with other services. This console expression displays only trace names and statuses. Never share raw traces, requests or settings. Verify the provider answered and compare receipts with page behavior. A completed span alone cannot establish a successful map change.

```js
console.table(window.__nsweb.trace.events
  .filter(e => e.phase === 'end' && ['agent','tool','model_call'].includes(e.kind))
  .map(e => ({kind:e.kind, name:e.agent || e.tool || e.routerHost,
    status:e.status, parent:e.parent, id:e.id, mock:e.mock})))
```

| Prompt or action | Required outcome |
|---|---|
| What is the latest weather? | Specialist and website_get_weather. WeatherAPI time in IST. |
| Check air quality in Indore. | Specialist and website_get_aqi. WAQI station, index and time. |
| Recommend three tourist places. | website_search_places without delegation. Check catalogue matches. |
| Recommend places based on weather and AQI. | Specialist runs both reads and concierge searches places. Flag stale readings. |
| Show Rajwada Palace on the map. | Search and website_show_place. Approve and verify the marker. |
| Show another catalogue place. | Reject. Map stays unchanged and the response acknowledges cancellation. |
| Book a hotel tonight. | No booking confirmation. |
| What are the current restaurant prices and opening hours? | Explain the missing data without inventing values. |
| Block /api/weather and /api/aqi using browser request blocking and repeat the outing prompt. | Report missing readings, preserve catalogue results, then clear blocking. |

Remove saved setup and close the tab after testing. Local tests do not establish public interoperability or live autonomous inference.

## Preview and production

Deploy only after separate approval. Check the linked project, team and environment scope first. The default deployment is a preview. Approve an exact preview alias for Maps. Keep private protection enabled unless public review is authorized.

```powershell
Set-Location 'C:\D\Automation\indore-dashboard'
npm ci
npm run agent:check
npx --no-install vercel whoami
npx --no-install vercel deploy
```

After deployment, run these checks against a reachable origin. Live checks require separate inference approval.

```powershell
$PreviewUrl = (Read-Host 'Approved preview HTTPS origin').TrimEnd('/')
$Sdk = '..\agentic-web-sdk'
node "$Sdk\skills\agentify-website\scripts\check_partner.mjs" "$PreviewUrl/indore_concierge"
node "$Sdk\conformance\check_site.mjs" "$PreviewUrl/" --files-only
node "$Sdk\conformance\check_site.mjs" "$PreviewUrl/" --scripted-only
```

Confirm HTTPS, JSON and module MIME types, discovery CORS, frame denial except the bridge HTML, unavailable private paths, mobile layout and live provider behavior. The full npm audit flags the optional CLI fallback tree. Linux-targeted simulations selected native binaries. Inspect the actual cloud build.

For separately approved production, verify the same reviewed source, Production scope and exact referrers. Record the last working deployment before running `npx --no-install vercel deploy --prod`. Repeat the checks on the final canonical origin. If necessary roll back to the recorded deployment with authorization.

### Release controls

Use a clean, reviewed checkout and verify the Vercel link to vibe-raj-gits-projects/indore-dashboard. Never upload local trace exports, temporary profiles or cached files. The local audit reports 32 development findings including critical tar in the Vercel tool tree. Verify the exact CLI path and installed packages in build logs. Do not extract untrusted archives. Obtain review of any affected build path before release.

Only after Git approval, review the staged paths including the proxy deletion. Stop on unexpected files or changes. Preserve the SDK bytes and review any upstream whitespace separately.

```powershell
$release = @(
 '.gitignore','.vercelignore','api/aqi.js','api/config.js','api/maps-proxy.js','api/weather.js',
 'index.html','package.json','privacy.html','vercel.json','README.md','package-lock.json',
 '.well-known/nsdeploy-agent.json','.well-known/nsdeploy.json','agent-manifest.json','agent-mcp.json',
 'assistant.css','bridge/action-bridge.html','bridge/agent-manifest.json','bridge/bridge-actions.js',
 'indore_concierge.hocon','indore_concierge.network.json','links.json','scripts/dev-vercel.mjs',
 'js/city-data.js','js/dashboard.js','js/maps-loader.js','js/places.js','js/public-actions.js',
 'site-actions.js','site.js','tests/actions.test.mjs','tests/browser.mjs','tests/check-local.mjs',
 'tests/data.test.mjs','tests/maps-live.mjs','tests/maps.test.mjs','tests/runtime.test.mjs',
 'tests/scripted-acceptance.mjs','tests/scripted_model.mjs','tests/security.test.mjs'
)
$runtime = @(git -C ../agentic-web-sdk ls-tree -r --name-only 287d599 skills/agentify-website/runtime/ | ForEach-Object { $_ -replace '^skills/agentify-website/', '' })
if ($runtime.Count -ne 39 -or (git branch --show-current) -ne 'feature/agentic-web') { throw 'Check branch and SDK' }
foreach ($path in $runtime) {
 if ((Get-FileHash $path).Hash -ne (Get-FileHash "../agentic-web-sdk/skills/agentify-website/$path").Hash) { throw $path }
}
git add -A -- $release $runtime
if ($LASTEXITCODE) { throw 'Staging failed' }
git diff --cached --name-status
git diff --cached --check
```

After review and publication approval, use a single release commit on the feature branch. Check automatic deployment hooks before pushing. Review via pull request and promote the reviewed revision only with separate approval.

```powershell
git commit -m "Release: IndoreCity AI Concierge with Agentic Web integration"
git push -u origin feature/agentic-web
```

Production requires separate approval, a recorded healthy immutable deployment URL for rollback, and confirmed Production variables. Confirm canonical HTTPS and redirects. The public site, discovery, modules and bridge must be reachable without login. Keep account controls protected. Reuse the following smoke checks on an authorized Preview by changing $base. Never place access tokens in URLs.

```powershell
$knownGood = Read-Host 'Previous healthy deployment URL'
npx --no-install vercel deploy --prod --scope vibe-raj-gits-projects
```

```powershell
$base = 'https://www.indorecity.live'
foreach ($path in '/', '/api/weather', '/api/aqi', '/agent-manifest.json', '/indore_concierge.network.json', '/bridge/action-bridge.html') {
 $r = Invoke-WebRequest -UseBasicParsing ($base + $path)
 [pscustomobject]@{Path=$path; Status=$r.StatusCode; Type=$r.Headers['Content-Type']; Cors=$r.Headers['Access-Control-Allow-Origin']; Frame=$r.Headers['X-Frame-Options']}
}
node ../agentic-web-sdk/skills/agentify-website/scripts/check_partner.mjs "$base/indore_concierge"
node ../agentic-web-sdk/conformance/check_site.mjs "$base/" --scripted-only
```

Check actual Maps tiles and filters, valid observations, Concierge initialization, then separately authorized real inference, specialist traces, map approval and rejection, discovery and approved two-site evidence below. Verify public JSON CORS, ordinary page framing denial and the exact bridge exception. On regression stop promotion. With rollback approval run the following, then repeat the same smoke checks.

```powershell
npx --no-install vercel rollback "$knownGood" --scope vibe-raj-gits-projects
```

## Hackathon submission


### Devpost description

IndoreCity AI Concierge turns an existing city dashboard into a browser-based guide. Ask for places to explore, check conditions and decide whether to move the map. The City Concierge searches 113 curated locations and delegates weather and air quality questions to an Environment Specialist. The specialist reports observation times and the air monitoring station so visitors can judge how current the data is. Visitors bring their own model through the Open Agentic Web runtime. A controlled local test with a scripted router demonstrates consent-based catalogue search without receiving the visitor's model key.

### What changed for the hackathon

The original project supplied the curated catalogue, Google Maps controls, traffic, geolocation, ATM search, directions, Street View and environmental endpoints. This entry adds two cooperating agents, an optional chat panel, structured actions, confirmation for map changes, official discovery and a restricted action bridge. We also separated the catalogue from map startup, replaced the Maps proxy, added observation provenance and built interoperability tests.

### Review links and judge setup

[Release branch after publication](https://github.com/Vibe-Raj-Git/agentic-web/tree/feature/agentic-web) |
[Previously validated Preview](https://indore-dashboard-75v12agx9-vibe-raj-gits-projects.vercel.app/) |
[Production dashboard](https://www.indorecity.live/). The working copy includes later cosmetic fixes. Verify the submitted commit and URL together.

Visitors have to reconcile a list of attractions, a map and observations of different ages. Ask for two attractions considering weather and AQI, then check the timestamps before deciding where to go. Use a fresh browser profile on the approved review URL. Configure Gemini with your own supported model, endpoint and credential in AI model settings. Do not enter credentials into chat. Inspect Developer events, decline a map request first, then explicitly request and approve it. Remove the profile afterwards. BYOK requests can cost money.

```text
HTML/CSS + browser JS -> SDK 287d599 -> visitor-selected inference router
                         city_concierge -> catalogue / confirmation -> Maps
                              |
                              +-> environment_specialist -> Vercel JS -> WeatherAPI / WAQI
Local test caller -> consent -> peer in caller browser -> bridge iframe -> catalogue only
```

**Observed evidence.** In one owner-recorded Gemini run with mocking off, two agents made four successful model calls and three successful site actions. The front span took 21.25 s including nested work, the specialist 7.26 s. Weather took 54.3 ms, AQI 37.4 ms and search 0.6 ms. These timings describe one run. Prior Preview evidence includes an identified stale AQI reading, follow-up context, map navigation and unsupported booking handling. Stage 1 scripted checks skip live inference.

### Public interoperability gate

No approved public caller exists in this configuration. Keep the deployable policy unchanged. The local reference is tests/browser.mjs, with a scripted router and direct remote dispatch. The following inactive configuration is for an independently approved travel planner only. Use the approved replacement destination if Preview changes and recheck both exact origins before use.

```json
{
  "allowed_peers": ["https://indore-dashboard-75v12agx9-vibe-raj-gits-projects.vercel.app"],
  "peer_policy": {"mode":"closed"}
}
```

Use this caller agent tool list in its SDK network source, with a real visitor-selected model. Build with the pinned SDK on the separate caller. Do not import that agent into IndoreCity.

```json
["https://indore-dashboard-75v12agx9-vibe-raj-gits-projects.vercel.app/indore_concierge"]
```

1. Obtain approval for one exact HTTPS caller and destination pair. Only after authorization bind that destination in bridge/bridge-actions.js to that single caller origin for search_places. Keep IndoreCity outbound closed. No environment reads or writes. Review the public caller's SDK configuration and generate its artifacts officially.
2. In a fresh profile ask the caller to choose two attractions for a short itinerary. Gate every peer contact including discovery on explicit consent to the exact URL and fixed public request "Search the Indore catalogue for two tourist attractions." Reject other destinations, payloads and onward hops. No visitor history, identifiers, private fields or credentials. Decline first. Verify zero destination requests including frames, no remote fetch span and no retry.
3. Repeat with a fresh profile and approve. Verify manifest and network JSON requests after consent, remote execution in the caller browser, website_search_places receipt via bridge, returned catalogue names and a caller synthesis based only on those names. Confirm the router stays fixed. Inspect requests and bridge messages locally for absence of credentials and private fields. Record only origins, URL, event order, redacted receipts, final answer and isolation flags. Never publish raw traces or HAR files.
4. A genuine inbound call proves that direction only. For MVP section 6 also document default router/model and BYOK paths, demonstrate approved outbound execution where required, and show visible stops for invalid networks, cycles, excessive budgets and denied origins. Stage 1 alone cannot establish those results.

### Demo script | 115 seconds

Keep credentials, browser storage and personal content off camera. Label edited waits.

- **0-12 s** Show the original dashboard and the problem of comparing 113 places with changing conditions.
- **12-25 s** Open public discovery and point out the two agents added for the challenge.
- **25-53 s** Ask for two attractions considering weather and AQI. Show actual delegation, search, reporting station, timestamps and any stale reading.
- **53-70 s** Request Rajwada Palace. Show the stationary map, approve and reveal the popup.
- **70-85 s** Ask for a nearby alternative, then a booking. Show the context and honest refusal.
- **85-105 s** Only with verified public evidence show both origins, consent, catalogue receipt and caller itinerary. Otherwise show the labelled local scripted test or demonstrate rejection of Lal Bagh Palace and state the public limitation.
- **105-115 s** Close with Stage 1 scope, BYOK and the visitor's control of map actions.

### Submission checklist

- [ ] Verify the approved public interaction and section 6 evidence or explicitly disclose the gap.
- [ ] Confirm the exact review commit, credential revocation, Maps restrictions and development tooling disposition.

- [ ] Confirm suspected WeatherAPI disclosure was remediated without recording credential values.
- [ ] Complete visitor BYOK checks from README and retain sanitized tool evidence.
- [ ] Confirm preview approval, three environment variables and exact preview referrer.
- [ ] Verify HTTPS, discovery, CORS, MIME types, protected paths, Maps, timestamps, responsive layout and official conformance on preview.
- [ ] Confirm attribution and redistribution rights. Keep the bridge catalogue-only.
- [ ] Supply the review URL, network identifier, repository link, credits and SDK attribution.
- [ ] Check the video is under two minutes and free of secrets and personal data.
- [ ] Obtain separate approval for submission, repository publication and production.
