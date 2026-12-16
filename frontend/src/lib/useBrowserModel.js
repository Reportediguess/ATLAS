import { useEffect, useSyncExternalStore } from 'react'
import {
  checkBrowserSupport,
  getBrowserModelSnapshot,
  subscribeBrowserModel,
} from './webllm'

/**
 * Subscribe to the browser-model state machine and start the one-time WebGPU
 * check on mount. Checking WebGPU does not download the model.
 */
export function useBrowserModel() {
  const snapshot = useSyncExternalStore(
    subscribeBrowserModel,
    getBrowserModelSnapshot,
    getBrowserModelSnapshot,
  )

  useEffect(() => {
    checkBrowserSupport()
  }, [])

  return snapshot
}
