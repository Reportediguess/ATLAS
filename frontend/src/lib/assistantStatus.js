/**
 * ATLAS AI — assistant routing and status labels.
 *
 * Backend health (`/api/health`), backend provider status (`/api/ai/status`)
 * and the browser model state are independent signals. This helper maps them
 * to the explicit labels the UI shows and decides which generation path a
 * question should use:
 *
 * 1. A backend-configured provider (for example local Ollama) is preferred
 *    whenever it is actually reachable with its model available.
 * 2. A provider that is configured but unreachable is never silently replaced:
 *    the honest MODEL UNAVAILABLE state is kept.
 * 3. When the backend reports no provider configured (public Render mode), the
 *    browser WebLLM model is used. If WebGPU or the model is unavailable, the
 *    existing offline-knowledge mode remains available.
 */

import { browserModelLabel } from './webllm'

export function backendModelReady(engineStatus) {
  return Boolean(
    engineStatus &&
      engineStatus.isGenerative &&
      engineStatus.reachable !== false &&
      engineStatus.modelAvailable !== false,
  )
}

export function backendProviderConfigured(engineStatus) {
  return Boolean(
    engineStatus &&
      (engineStatus.providerConfigured ||
        engineStatus.engine === 'provider-unreachable' ||
        (engineStatus.isGenerative && engineStatus.reachable === false) ||
        (engineStatus.isGenerative && engineStatus.modelAvailable === false)),
  )
}

export function browserModelEligible(engineStatus) {
  return Boolean(
    engineStatus &&
      !engineStatus.statusUnavailable &&
      !backendProviderConfigured(engineStatus) &&
      engineStatus.engine !== 'generative',
  )
}

export function resolveAssistantStatus({ connection, engineStatus, browserModel }) {
  const browser = browserModel || { status: 'idle' }
  const providerConfigured = backendProviderConfigured(engineStatus)
  const publicMode = browserModelEligible(engineStatus)

  if (providerConfigured) {
    if (backendModelReady(engineStatus) && connection === 'online') {
      return {
        state: 'backend-model-ready',
        label: 'BACKEND MODEL READY',
        detail: engineStatus?.model ? `Backend generative model · ${engineStatus.model}` : 'Backend generative model',
        tone: 'green',
        mode: 'backend',
        progress: null,
        providerConfigured: true,
        browserEligible: false,
      }
    }
    return {
      state: 'model-unavailable',
      label: 'MODEL UNAVAILABLE',
      detail:
        connection === 'offline' || connection === 'reconnecting'
          ? 'Backend unreachable · configured model cannot be reached'
          : `Configured model${engineStatus?.model ? ` (${engineStatus.model})` : ''} is not reachable`,
      tone: 'amber',
      mode: 'backend',
      progress: null,
      providerConfigured: true,
      browserEligible: false,
    }
  }

  if (browser.status === 'checking') {
    return {
      state: 'webgpu-checking',
      label: 'WEBGPU CHECKING',
      detail: 'Checking browser WebGPU support',
      tone: 'muted',
      mode: 'browser',
      progress: null,
      providerConfigured: false,
      browserEligible: publicMode,
    }
  }
  if (browser.status === 'downloading') {
    const percent = Math.round(Math.max(0, Math.min(1, browser.progress || 0)) * 100)
    return {
      state: 'model-downloading',
      label: 'MODEL DOWNLOADING',
      detail: `${percent}%${browser.progressText ? ` · ${browser.progressText}` : ''}`,
      tone: 'amber',
      mode: 'browser',
      progress: browser.progress || 0,
      providerConfigured: false,
      browserEligible: publicMode,
    }
  }
  if (browser.status === 'generating') {
    return {
      state: 'generating',
      label: 'GENERATING RESPONSE',
      detail: browserModelLabel(browser),
      tone: 'cyan',
      mode: 'browser',
      progress: null,
      providerConfigured: false,
      browserEligible: publicMode,
    }
  }
  if (browser.status === 'ready') {
    return {
      state: 'model-ready',
      label: 'MODEL READY',
      detail: browserModelLabel(browser),
      tone: 'green',
      mode: 'browser',
      progress: null,
      providerConfigured: false,
      browserEligible: publicMode,
    }
  }
  if (browser.status === 'unsupported' || browser.status === 'unavailable') {
    const noAdapter = /no webgpu adapter|no available adapter|adapter.*not available|webgpu is not available/i.test(String(browser.error || ''))
    return {
      state: 'model-unavailable',
      label: noAdapter ? 'WEBGPU UNAVAILABLE' : 'MODEL UNAVAILABLE',
      detail: browser.error || 'WebGPU is not available in this browser',
      tone: 'amber',
      mode: 'browser',
      progress: null,
      providerConfigured: false,
      browserEligible: publicMode,
      error: browser.error || null,
    }
  }

  if (publicMode) {
    return {
      state: 'model-idle',
      label: 'MODEL NOT LOADED',
      detail: 'Browser AI · downloads once on first question',
      tone: 'muted',
      mode: 'browser',
      progress: null,
      providerConfigured: false,
      browserEligible: true,
    }
  }

  if (engineStatus?.statusUnavailable || connection !== 'online') {
    return {
      state: 'model-unavailable',
      label: 'MODEL UNAVAILABLE',
      detail: 'Backend AI status unavailable',
      tone: 'amber',
      mode: 'offline',
      progress: null,
      providerConfigured: false,
      browserEligible: false,
    }
  }

  return {
    state: 'offline-knowledge',
    label: 'OFFLINE KNOWLEDGE',
    detail: 'Bundled guidance · no model',
    tone: 'violet',
    mode: 'offline',
    progress: null,
    providerConfigured: false,
    browserEligible: false,
  }
}
