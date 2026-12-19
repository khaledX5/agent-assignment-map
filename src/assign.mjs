const EARTH_RADIUS_KM = 6371;
const toRadians = (degrees) => (degrees * Math.PI) / 180;

/** Straight-line (great-circle) distance in kilometres. */
export function distanceKm(a, b) {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Shortest agent-location pairs are matched first, so a full agent passes
 * the rest on to the next closest one. Manual choices are never changed.
 * Returns { [locationId]: agentId | null }.
 */
export function assignByProximity(agents, locations, { maxPerAgent, manual = {} }) {
  const assigned = new Map();
  const load = new Map(agents.map(({ id }) => [id, 0]));
  const assign = (locationId, agentId) => {
    assigned.set(locationId, agentId);
    if (agentId !== null) load.set(agentId, load.get(agentId) + 1);
  };

  const isManual = ({ id }) => Object.hasOwn(manual, id);
  locations.filter(isManual).forEach(({ id }) => assign(id, manual[id]));

  locations
    .filter((location) => !isManual(location))
    .flatMap((location) =>
      agents.map((agent) => ({ locationId: location.id, agentId: agent.id, km: distanceKm(agent, location) })),
    )
    .sort((a, b) => a.km - b.km)
    .forEach(({ locationId, agentId }) => {
      if (!assigned.has(locationId) && load.get(agentId) < maxPerAgent) assign(locationId, agentId);
    });

  return Object.fromEntries(locations.map(({ id }) => [id, assigned.get(id) ?? null]));
}
