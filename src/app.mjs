import { assignByProximity, distanceKm } from './assign.mjs';
import { parsePoints, toAssignmentCsv } from './csv.mjs';

const COLORS = ['#1d5fd1', '#c2334d', '#23803f', '#b45f06', '#7343bd', '#0b7a8a', '#8a5a2b', '#a12b86', '#4d5b1e', '#3f4b59'];
const UNASSIGNED_COLOR = '#6b7680';
const MAX_ERRORS_SHOWN = 4;
const $ = (id) => document.getElementById(id);

let state = { agents: [], locations: [], manual: {}, maxPerAgent: 5, focusedAgent: null };

const map = L.map('map', { zoomControl: false, zoomSnap: 0.5 });
L.control.zoom({ position: 'topright' }).addTo(map);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
}).addTo(map);
const layer = L.layerGroup().addTo(map);

function element(tag, props = {}, children = []) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function dot(color) {
  const node = element('span', { className: 'dot' });
  node.style.setProperty('--color', color);
  return node;
}

const initials = (name) => name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2).toUpperCase();

function buildPlan({ agents, locations, manual, maxPerAgent }) {
  const assignment = assignByProximity(agents, locations, { maxPerAgent, manual });
  const agentsById = new Map(agents.map((agent, i) => [agent.id, { ...agent, color: COLORS[i % COLORS.length] }]));
  const rows = locations.map((location) => {
    const agent = agentsById.get(assignment[location.id]) ?? null;
    return { location, agent, km: agent && distanceKm(agent, location), manual: Object.hasOwn(manual, location.id) };
  });
  return { agents: [...agentsById.values()], rows };
}

function renderSummary({ agents, rows }) {
  const assigned = rows.filter((row) => row.agent);
  const average = assigned.reduce((sum, row) => sum + row.km, 0) / (assigned.length || 1);
  const missing = rows.length - assigned.length;
  $('summary').textContent =
    `${assigned.length} of ${rows.length} locations assigned to ${agents.length} agents, ${average.toFixed(1)} km away on average.` +
    (missing ? ` ${missing} unassigned: raise the limit or choose an agent by hand.` : '');
}

function renderAgents({ agents, rows }) {
  $('agents').replaceChildren(
    ...agents.map((agent) => {
      const count = rows.filter((row) => row.agent?.id === agent.id).length;
      const over = count > state.maxPerAgent;
      const button = element('button', { type: 'button', title: 'Show only this agent' }, [
        dot(agent.color),
        element('span', { textContent: agent.name }),
        element('span', { className: over ? 'count over' : 'count', textContent: `${count}/${state.maxPerAgent}` }),
      ]);
      button.setAttribute('aria-pressed', String(state.focusedAgent === agent.id));
      button.dataset.agent = agent.id;
      return element('li', {}, [button]);
    }),
  );
}

function renderLocations({ agents, rows }) {
  $('locations').replaceChildren(
    ...rows.filter(isVisible).map(({ location, agent, km, manual }) => {
      const select = element('select', {}, [
        new Option('Unassigned', ''),
        ...agents.map((option) => new Option(option.name, option.id)),
      ]);
      select.value = agent?.id ?? '';
      select.dataset.location = location.id;
      select.setAttribute('aria-label', `Agent for ${location.name}`);
      return element('li', { className: manual ? 'manual' : '' }, [
        dot(agent?.color ?? UNASSIGNED_COLOR),
        element('span', { className: 'name', textContent: location.name }),
        element('span', { className: 'km', textContent: agent ? `${km.toFixed(1)} km` : '' }),
        select,
      ]);
    }),
  );
  $('reset').hidden = Object.keys(state.manual).length === 0;
}

const isVisible = (row) => !state.focusedAgent || row.agent?.id === state.focusedAgent;
const label = (text) => element('span', { textContent: text });

function renderMap({ agents, rows }) {
  layer.clearLayers();
  rows.filter(isVisible).forEach(({ location, agent, km }) => {
    const color = agent?.color ?? UNASSIGNED_COLOR;
    if (agent) L.polyline([agent, location], { color, weight: 2.5, opacity: 0.75 }).addTo(layer);
    L.circleMarker(location, { radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1 })
      .bindTooltip(label(agent ? `${location.name}: ${agent.name}, ${km.toFixed(1)} km` : `${location.name}: unassigned`))
      .addTo(layer);
  });
  agents.forEach((agent) => {
    const pin = element('div', { className: 'agent-pin', textContent: initials(agent.name) });
    pin.style.cssText = 'width:30px;height:30px';
    pin.style.setProperty('--color', agent.color);
    L.marker(agent, { icon: L.divIcon({ html: pin, className: '', iconSize: [30, 30] }), zIndexOffset: 1000, title: agent.name }).addTo(layer);
  });
}

function update(changes) {
  state = { ...state, ...changes };
  const plan = buildPlan(state);
  [renderSummary, renderAgents, renderLocations, renderMap].forEach((render) => render(plan));
}

function fitMap() {
  const points = [...state.agents, ...state.locations];
  if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [40, 40] });
}

function showMessage(lines) {
  const extra = lines.length - MAX_ERRORS_SHOWN;
  $('message').textContent = [...lines.slice(0, MAX_ERRORS_SHOWN), ...(extra > 0 ? [`…and ${extra} more.`] : [])].join('\n');
  $('message').hidden = lines.length === 0;
}

function loadPoints(key, text) {
  const { points, errors } = parsePoints(text, key === 'agents' ? 'A' : 'L');
  if (points.length === 0) {
    showMessage([...errors, 'Nothing was loaded, so the current data was kept.']);
    return;
  }
  showMessage(errors.map((error) => `Skipped. ${error}`));
  update({ [key]: points, manual: {}, focusedAgent: null });
  fitMap();
}

function onFile(key) {
  return async ({ target }) => {
    const [file] = target.files;
    if (!file) return;
    try {
      loadPoints(key, await file.text());
    } catch {
      showMessage(['This file could not be read. Save it as CSV and try again.']);
    }
    target.value = '';
  };
}

function downloadPlan() {
  const rows = buildPlan(state).rows.map(({ location, agent, km, manual }) => ({
    location: location.name, agent: agent?.name ?? null, km, manual,
  }));
  const url = URL.createObjectURL(new Blob(['\uFEFF', toAssignmentCsv(rows)], { type: 'text/csv' }));
  element('a', { href: url, download: 'assignments.csv' }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

$('agents-file').addEventListener('change', onFile('agents'));
$('locations-file').addEventListener('change', onFile('locations'));
$('export').addEventListener('click', downloadPlan);
$('reset').addEventListener('click', () => update({ manual: {} }));
$('limit').addEventListener('input', ({ target }) => {
  if (target.validity.valid && target.value) update({ maxPerAgent: target.valueAsNumber });
});
$('agents').addEventListener('click', ({ target }) => {
  const id = target.closest('button')?.dataset.agent;
  if (!id) return;
  update({ focusedAgent: state.focusedAgent === id ? null : id });
  document.querySelector(`[data-agent="${id}"]`).focus();
});
$('locations').addEventListener('change', ({ target }) => {
  const id = target.dataset.location;
  update({ manual: { ...state.manual, [id]: target.value || null } });
  document.querySelector(`[data-location="${id}"]`)?.focus();
});

async function loadSample() {
  const read = async (path) => {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${path}: ${response.status}`);
    return response.text();
  };
  const [agents, locations] = await Promise.all([read('data/agents.csv'), read('data/locations.csv')]);
  update({ agents: parsePoints(agents, 'A').points, locations: parsePoints(locations, 'L').points });
  fitMap();
}

map.setView([43.7, -79.4], 11);
loadSample().catch(() => showMessage(['The sample data did not load. Upload your own agents and locations files.']));
