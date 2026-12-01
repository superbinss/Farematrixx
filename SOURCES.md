# FareMatrix sources, provenance, licensing

### Administrative geography

- [Philippine Statistics Authority — Province of Batangas, PSGC](https://psa.gov.ph/classification/psgc/citimuni/0401000000) — 29 municipalities, five cities (34 LGUs) and 1,077 barangays according to PSA pages available in 2026. This prototype only includes the **34 town-center coordinates**, not all 1,077 barangay point coordinates.
- [PSA CALABARZON classification](https://psa.gov.ph/classification/psgc/provinces/0400000000)
- [Batangas administrative divisions: town-center coordinate table](https://en.wikipedia.org/wiki/Batangas#Administrative_divisions) — representative points, not official GPS terminal locations.
- [GSHHG geographic database](https://www.soest.hawaii.edu/pwessel/gshhg/) — source of previous project's province-area coastline illustration via Basemap. Geographic land and water shapes are generalized.

### Road networks

- [Geofabrik OSM Philippines Extracts](https://download.geofabrik.de/asia/philippines.html) — download actual OSM ways and nodes, licensed under [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Credit `© OpenStreetMap contributors`.
- [OSM export](https://www.openstreetmap.org/export) — can export smaller bbox extracts.
- [OSM Overpass query guide](https://wiki.openstreetmap.org/wiki/Overpass_API/Language_Guide) — alternative, requires online use and may be unsuitable for very large areas.
- [OSM Foundation tile use policy](https://operations.osmfoundation.org/policies/tiles/) — **do not** bulk download standard OSM tiles for offline use. This prototype uses **OSM raw road data**, not the restricted public raster tiles.

### Satellite imagery

- [EOX Sentinel-2 Cloudless](https://cloudless.eox.at/) — optional true-color raster. Not bundled.
- [EOX noncommercial imagery license](https://cloudless.eox.at/license-non-commercial) — 2024 is CC BY-NC-SA 4.0. Display "EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2024)" near map when displayed.
- [EOX service examples / URL schema](https://cloudless.eox.at/documentation/examples) — WMTS uses `GoogleMapsCompatible` tile matrix set; direct tile URL is `https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/GoogleMapsCompatible/{z}/{y}/{x}.jpg`.
- [EOX licensing and caching FAQs](https://cloudless.eox.at/documentation/faq) — review before distributing offline satellite packs.

### Transport fare regulation and local issues

- [Philippine Information Agency, September 28, 2026: LTFRB updated fare matrices](https://pia.gov.ph/news/ltfrb-reminds-puv-operators-drivers-to-display-updated-fare-matrix/)
- [Philippine LTFRB main site](https://www.ltfrb.gov.ph/)
- [Batangas City April 2024 article about tricycle matrices](https://www.batangascity.gov.ph/web/current-news/6358-fare-matrix-sa-mga-traysikel-ipatutupad-sa-batangas-city)

None of the rate numbers included in the app is an official rate or route-specific fare. The history seed values are intentionally fictional.

### Web location and offline

- [MDN Geolocation API](https://developer.mozilla.org/en-US/docs/Web/API/Geolocation_API)
- [MDN secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts)
- [MDN localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

## v3 fare and public-transport sources (checked 2026-11-27)
The previous demonstration rates are superseded by the v3 published general-rate snapshot. Actual local route prices still require verification.
- Philippine Information Agency, September 28, 2026: https://pia.gov.ph/news/ltfrb-reminds-puv-operators-drivers-to-display-updated-fare-matrix/ — confirms effective date and agency guidance.
- Philstar, September 27, 2026: https://www.philstar.com/headlines/2026/09/27/2559277/jeepney-fares-p14-starting-sept-28-buses-taxis-tnvs-also-hike-rates — details traditional and modern jeepney rates and ordinary provincial bus rates.
- Top Gear Philippines, September 28, 2026: https://www.topgear.com.ph/news/industry-news/dotr-fare-hike-september-28-2026-a6941-20260928 — corroborates the rates and previous minimum fares.
- LTFRB: https://ltfrb.gov.ph/ — check official fare matrices and Region IV-A guidance.
- Municipality of Talisay town profile: https://sites.google.com/talisaybatangas.gov.ph/talisaybatangas/about-us/town-profile — identifies Talisay–Tanauan jeepney route and terminals; not a current timetable.
- SM Lipa terminal directory (third party): https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ — lists Tanauan as a jeepney destination; verify at the terminal.
- Batangas City Government, April 17, 2024: https://www.batangascity.gov.ph/web/current-news/6358-fare-matrix-sa-mga-traysikel-ipatutupad-sa-batangas-city — local fare matrix initiative; not a provincewide tricycle tariff.


## V5 transit database (checked November 27, 2026)

- Talisay–Tanauan jeepney: https://sites.google.com/talisaybatangas.gov.ph/talisaybatangas/about-us/town-profile (Municipal profile)
- Tanauan–Lipa jeepney: https://calabarzon.dole.gov.ph/default.php?resource=993959ddf8308b5a7b13f5d2b52f3755&retsamlakygee=2039 (DOLE 2026 route report)
- Lipa–Lemery jeepney: https://calabarzon.dole.gov.ph/default.php?resource=993959ddf8308b5a7b13f5d2b52f3755&retsamlakygee=2039 (DOLE 2026 route report)
- Batangas–Bauan jeepney: https://calabarzon.dole.gov.ph/default.php?resource=993959ddf8308b5a7b13f5d2b52f3755&retsamlakygee=2039 (DOLE 2026 route report)
- Lipa–Batangas jeepney: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- Lipa–Batangas bus: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- BSC Batangas–Nasugbu bus: https://ph.commutetour.com/ph/terminal/tuy/ (Terminal directory)
- BSC Lemery–Lian bus: https://ph.commutetour.com/ph/terminal/lemery-batangas/ (Listed route)
- Lipa–Mataas na Kahoy jeepney: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- Lipa–Rosario jeepney: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- Lipa–San Jose jeepney: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- Lipa–San Juan jeepney: https://ph.commutetour.com/ph/terminal/sm-lipa-grand-terminal/ (Listed route)
- Lipa–Malvar jeepney: https://ph.commutetour.com/ph/terminal/lemery-batangas/ (Listed route)
- Batangas–Mabini jeepney: https://ph.commutetour.com/ph/terminal/batangas-city-grand-terminal/ (Listed route)
- Batangas–Bauan modern jeepney: https://www.batangascity.gov.ph/web/current-news/8497-sangguniang-panlungsod-inaprubahan-sa-ikalawang-pagbasa-ang-panukalang-ruta-ng-modernized-jeepneys-sa-poblacion (LGU route report)

BSC route corroboration: https://batangascity.gov.ph/web/images/SEPPP/SEPPP2023.pdf and https://cualbondi.com/ph/r/w10512322/bsc-batangas-city-nasugbu/ . Boarding points and schedules require operator confirmation.


## V7.1 additions
See BUG_REPORT.md and transit.js for the source links and caveats.

## V7 revision
Satellite and GPS features removed. Historical source notes above relate to the inherited route data. Discount references: https://lawphil.net/statutes/repacts/ra2019/ra_11314_2019.html ; https://lawphil.net/statutes/repacts/ra2010/ra_9994_2010.html ; https://lawphil.net/statutes/repacts/ra2016/ra_10754_2016.html .
