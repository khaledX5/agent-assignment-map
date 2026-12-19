import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assignByProximity, distanceKm } from '../src/assign.mjs';
import { parsePoints, toAssignmentCsv } from '../src/csv.mjs';

const agent = (id, lat, lng) => ({ id, name: id, lat, lng });
const site = agent;

test('measures a known distance (Toronto to Ottawa is about 352 km)', () => {
  const km = distanceKm({ lat: 43.6532, lng: -79.3832 }, { lat: 45.4215, lng: -75.6972 });
  assert.ok(Math.abs(km - 352) < 3, `got ${km}`);
});

test('gives each location to its closest agent when nobody is full', () => {
  const result = assignByProximity([agent('a', 0, 0), agent('b', 0, 10)], [site('s1', 0, 1), site('s2', 0, 9)], { maxPerAgent: 5 });
  assert.deepEqual(result, { s1: 'a', s2: 'b' });
});

test('sends the overflow to the next closest agent when the closest is full', () => {
  const result = assignByProximity([agent('a', 0, 0), agent('b', 0, 10)], [site('s1', 0, 2), site('s2', 0, 1)], { maxPerAgent: 1 });
  assert.deepEqual(result, { s1: 'b', s2: 'a' });
});

test('leaves locations unassigned when every agent is full', () => {
  const result = assignByProximity([agent('a', 0, 0)], [site('s1', 0, 1), site('s2', 0, 2)], { maxPerAgent: 1 });
  assert.deepEqual(result, { s1: 'a', s2: null });
});

test('keeps manual choices and counts them toward the limit', () => {
  const result = assignByProximity([agent('a', 0, 0), agent('b', 0, 10)], [site('s1', 0, 1), site('s2', 0, 9)], { maxPerAgent: 1, manual: { s2: 'a' } });
  assert.deepEqual(result, { s1: 'b', s2: 'a' });
});

test('keeps a location that was manually set to unassigned', () => {
  const result = assignByProximity([agent('a', 0, 0)], [site('s1', 0, 1)], { maxPerAgent: 5, manual: { s1: null } });
  assert.deepEqual(result, { s1: null });
});

test('reads quoted names, a BOM, Windows line endings and reordered columns', () => {
  const { points, errors } = parsePoints('\uFEFFLongitude,Name,Latitude\r\n-79.1,"Main St, ""North""",43.5\r\n', 'L');
  assert.deepEqual(errors, []);
  assert.deepEqual(points, [{ id: 'L1', name: 'Main St, "North"', lat: 43.5, lng: -79.1 }]);
});

test('skips bad rows and says which line is wrong', () => {
  const { points, errors } = parsePoints('name,lat,lng\nOk,43,-79\nBad,143,-79\nEmpty,,\n', 'A');
  assert.equal(points.length, 1);
  assert.match(errors[0], /Line 3/);
  assert.match(errors[1], /Line 4/);
});

test('rejects a file without the needed columns', () => {
  const { points, errors } = parsePoints('name,address\nA,1 Main St\n', 'A');
  assert.equal(points.length, 0);
  assert.match(errors[0], /name, lat and lng/);
});

test('exports the plan and neutralises spreadsheet formulas', () => {
  const csv = toAssignmentCsv([{ location: '=SUM(A1)', agent: 'Maya, R', km: 1.234, manual: true }, { location: 'X', agent: null, km: null, manual: false }]);
  assert.equal(csv, 'location,agent,distance_km,set_by\r\n\'=SUM(A1),"Maya, R",1.2,manual\r\nX,Unassigned,,auto\r\n');
});

test('sample data loads cleanly and every location gets an agent', () => {
  const read = (f) => readFileSync(new URL(`../data/${f}`, import.meta.url), 'utf8');
  const agents = parsePoints(read('agents.csv'), 'A');
  const sites = parsePoints(read('locations.csv'), 'L');
  assert.deepEqual([agents.errors, sites.errors], [[], []]);
  const result = assignByProximity(agents.points, sites.points, { maxPerAgent: 5 });
  assert.equal(Object.values(result).filter(Boolean).length, 24);
});
