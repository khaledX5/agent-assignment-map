# Agent Assignment Map

Assigns field agents to locations by distance, and shows the result on a map.

**[Open the live demo](https://khaledx5.github.io/agent-assignment-map/)**

![Agents and their assigned locations on a map of Toronto](docs/screenshot.jpg)

## What it does

- Gives each location to the closest agent, up to a limit you set. When an agent is full, the location goes to the next closest one.
- Lets you change any assignment by hand. Manual choices stay when the rest is recalculated.
- Loads agents and locations from CSV files, and downloads the plan as CSV.
- Runs entirely in the browser. Uploaded files are never sent to a server.

The people in the sample data are made up.

## CSV format

Both files need `name`, `lat` and `lng` columns, in any order:

```csv
name,lat,lng
Maya R.,43.6590,-79.3720
```

Rows with a missing name or invalid coordinates are skipped, and the page lists them.

## Good to know

- Distances are straight-line, not driving distance.
- Shortest pairs are matched first. This is fast and easy to follow, but it does not always give the lowest total distance.
- Changes are not saved after a refresh. Download the CSV to keep a plan.

## Run it locally

Any static file server works:

```bash
npx serve .
```

Tests need Node 22 or newer and no packages:

```bash
npm test
```

Built with [Leaflet](https://leafletjs.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright) data.
