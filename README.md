# Boulder noise complaints and rental housing

Live site: https://doc-david.github.io/boulder-noise/

An interactive dashboard of noise complaints at licensed rentals in Boulder, Colorado, from October 2025 to September 2026. Pick an area or a part of the school year, or drag across the weeks, and every chart updates together.

Made by David Doctor for INFO 4602, Information Visualization, at CU Boulder in fall 2026, as a redesign of a group project dashboard. Built with D3 v7, with code written with Claude.

## Data

- Noise complaints at rental properties: [City of Boulder Open Data](https://open-data.bouldercolorado.gov/datasets/2390246badd240fcba7c3ad51c3beeeb)
- Rental licenses: [City of Boulder Open Data](https://open-data.bouldercolorado.gov/datasets/92f70ea894ef47a582bb0d656aa4aa7d)
- Subcommunity boundaries: [City of Boulder Open Data](https://open-data.bouldercolorado.gov/datasets/4c229a05bd43497ea038b2d6e8685132)
- Class dates and breaks: [CU Boulder registrar](https://www.colorado.edu/registrar/node/8)

`data/site-data.json` and `data/parcels.json` are built by a separate pipeline from those files. Neither holds street addresses.

## Files

- `index.html`: the page
- `css/site.css`: the styles
- `js/app.js`: the charts, filters and screen-reader tables
- `data/site-data.json`: the data the page reads
- `data/parcels.json`: every licensed rental's parcel, loaded when "Show each property" is turned on
- `vendor/d3.v7.9.0.min.js`: D3, served from this repo

The page loads its data with `fetch`, so to run it locally, serve the folder (`python -m http.server 8000`) and open http://localhost:8000.
