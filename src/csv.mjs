const COLUMN_ALIASES = {
  name: ['name', 'agent', 'location'],
  lat: ['lat', 'latitude'],
  lng: ['lng', 'lon', 'long', 'longitude'],
};
const FORMULA_START = /^[=+\-@\t\r]/;

function parseRows(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    row.push(cell.trim());
    cell = '';
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  const source = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted && char === '"' && source[i + 1] === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') quoted = !quoted;
    else if (char === ',' && !quoted) endCell();
    else if (char === '\n' && !quoted) endRow();
    else cell += char;
  }
  if (cell || row.length) endRow();
  return rows;
}

const toCoordinate = (value, limit) => {
  const number = value ? Number(value) : NaN;
  return Math.abs(number) <= limit ? number : null;
};

/** Reads a CSV with name, lat and lng columns, in any order. */
export function parsePoints(text, idPrefix) {
  const [header = [], ...rows] = parseRows(text);
  const titles = header.map((title) => title.toLowerCase());
  const find = (key) => titles.findIndex((title) => COLUMN_ALIASES[key].includes(title));
  const columns = { name: find('name'), lat: find('lat'), lng: find('lng') };
  if (Object.values(columns).includes(-1)) {
    return { points: [], errors: ['The file needs name, lat and lng columns.'] };
  }

  const points = [];
  const errors = [];
  rows.forEach((row, index) => {
    if (row.every((value) => value === '')) return;
    const name = row[columns.name];
    const lat = toCoordinate(row[columns.lat], 90);
    const lng = toCoordinate(row[columns.lng], 180);
    if (!name || lat === null || lng === null) {
      errors.push(`Line ${index + 2}: missing name or invalid coordinates.`);
      return;
    }
    points.push({ id: `${idPrefix}${index + 1}`, name, lat, lng });
  });
  return { points, errors };
}

function toCell(value) {
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toAssignmentCsv(rows) {
  const lines = rows.map(({ location, agent, km, manual }) =>
    [toCell(location), toCell(agent ?? 'Unassigned'), km === null ? '' : km.toFixed(1), manual ? 'manual' : 'auto'].join(','),
  );
  return `${['location,agent,distance_km,set_by', ...lines].join('\r\n')}\r\n`;
}
