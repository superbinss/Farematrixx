# FareMatrix V7
CC100 educational prototype based on V7.1. The original route data is preserved. GPS and satellite imagery have been removed. No account or server database is needed.

## Deploy to GitHub Pages
1. Extract the ZIP. Upload **all files and folders at its root**, not the ZIP itself, into your repository's root (keep `assets/` intact).
2. GitHub repository → Settings → Pages → Deploy from a branch → `main` / `(root)` → Save.
3. Open the published HTTPS link while connected. In Settings, check the offline cache status. Reload once, then disconnect Wi-Fi and reopen the URL to test.
4. For later releases, edit `defaultRates` in `app.js` (and related source/seed history information as appropriate), commit the files, and **change the CACHE string in `sw.js` every release**. The installed service worker checks for updates online; reload after the update. User-edited rates remain local; use Restore published snapshot to adopt new defaults. `fare-rates.json` is an optional import example, not the live source.

## Offline standalone
The separate HTML contains the CSS, JS, route and map data. Download it and open in Chrome or Edge. No network is needed. External source links need internet. Browser storage for local files varies by browser and file path; use the same browser/path or export records. Hosted and local copies have independent data.

## Features and limits
- Default black theme, persistent light toggle, responsive interface.
- Manual fare is actual payable amount (no automatic second discount). No source/date field for personal quotes; source/date are retained for edited regulated rates. Fare totals are independent of distance availability; missing fare shows subtotal only. Tingloy (ferry) is outside land scope.
- Eligible regulated formula estimates apply 20% for student, senior and PWD; local quotes are entered at the payable amount. Check IDs, local rules and official rounding. No eligibility verification.
- Fewest rides and lowest estimated fare comparison uses only saved eligible route listings and formula rates, not live schedules.
- Personal trip log, combined expenses, optional per-vehicle breakdowns and CSV; saved estimates are not automatically actual payments.
- Fare history trends compare dated minimum amounts of the same mode; the separate record-entry form has been removed. All user records stay in browser storage.
- Bundled roads are illustrative corridors, not surveyed road distances; developer-only conversion can generate a road graph before deployment; the commuter-facing import is removed. Generated OSM data is optional and not included. Rates and route listings are inherited, not newly independently verified. Verify before traveling.
- Browser online indicator reports network state, not guaranteed Internet reachability. Offline web access requires initial successful caching and retained browser data. Local file needs no cache.
