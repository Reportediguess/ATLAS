import { useSyncExternalStore } from 'react'
import { BASE_MAPS, getActiveBaseMapId, subscribeBaseMap } from './mapConfig'

/**
 * The base map that is actually rendering right now (configured provider or the
 * automatic OpenStreetMap fallback). Keeps labels honest when a key is invalid.
 */
export function useActiveBaseMap() {
  const id = useSyncExternalStore(subscribeBaseMap, getActiveBaseMapId, getActiveBaseMapId)
  return BASE_MAPS[id] || BASE_MAPS.osm
}
