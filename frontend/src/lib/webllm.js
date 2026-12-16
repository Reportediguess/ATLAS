/**
 * ATLAS AI — browser-hosted generative model (WebLLM + WebGPU).
 *
 * Architecture:
 * - The model runs entirely in the visitor's browser. No Render-hosted model
 *   and no provider API key are involved.
 * - A dedicated module worker (`webllm.worker.js`) owns inference so the UI
 *   thread stays responsive.
 * - WebGPU support is checked before loading. The smallest suitable model in
 *   the installed registry is selected for the adapter's shader-f16 support:
 *     Qwen2.5-1.5B-Instruct (4k context, multilingual incl. Hindi).
 * - Model files are fetched from Hugging Face by WebLLM on first use and stored
 *   in the browser's Cache Storage. Later visits reuse the cache. Private
 *   browsing or browser storage eviction may require a fresh download.
 * - Every state transition is exposed through a tiny external store so the UI
 *   can show WEBGPU CHECKING / MODEL DOWNLOADING / MODEL READY /
 *   GENERATING RESPONSE / MODEL UNAVAILABLE without conflating it with backend
 *   health.
 */

const MODEL_IDS = {
  f16: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
  f32: 'Qwen2.5-1.5B-Instruct-q4f32_1-MLC',
}

export const BROWSER_MODEL_LABEL = 'Qwen2.5-1.5B-Instruct'
export const BROWSER_MODEL_PROVIDER = 'webllm-browser'
export const BROWSER_MODEL_CONTEXT = 4096
export const BROWSER_MODEL_MAX_TOKENS = 768

const INITIAL_STATE = {
  status: 'idle', // idle | checking | downloading | ready | generating | unsupported | unavailable
  supported: null,
  reason: null,
  error: null,
  progress: 0,
  progressText: '',
  modelId: null,
  precision: null,
  vramMB: null,
  adapter: null,
}

export class BrowserModelError extends Error {
  constructor(message, code = 'browser-model-error') {
    super(message)
    this.name = 'BrowserModelError'
    this.code = code
  }
}

let state = { ...INITIAL_STATE }
const listeners = new Set()

function setState(patch) {
  state = { ...state, ...patch }
  for (const listener of listeners) listener()
}

export function subscribeBrowserModel(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getBrowserModelSnapshot() {
  return state
}

function adapterSummary(adapter) {
  if (!adapter) return null
  const info = adapter.info || {}
  return {
    vendor: info.vendor || '',
    architecture: info.architecture || '',
    description: info.description || '',
  }
}

function cleanText(value, max = 220) {
  const text = String(value == null ? '' : value).replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

let supportPromise = null

/**
 * Probe WebGPU and choose the model variant that matches the adapter.
 * Safe to call repeatedly; the result is memoised for the page lifetime.
 */
export function checkBrowserSupport() {
  if (supportPromise) return supportPromise

  if (typeof navigator === 'undefined' || !navigator.gpu) {
    const message =
      'WebGPU is not available in this browser. ATLAS is using bundled offline knowledge instead of a browser model.'
    supportPromise = Promise.resolve({
      supported: false,
      reason: 'no-webgpu',
      message,
      modelId: null,
    })
    setState({
      status: 'unsupported',
      supported: false,
      reason: 'no-webgpu',
      error: message,
    })
    return supportPromise
  }

  if (state.status === 'idle') setState({ status: 'checking' })

  supportPromise = (async () => {
    try {
      const adapter = await navigator.gpu.requestAdapter()
      if (!adapter) {
        const message =
          'No WebGPU adapter is available on this device. ATLAS is using bundled offline knowledge instead of a browser model.'
        setState({
          status: 'unsupported',
          supported: false,
          reason: 'no-adapter',
          error: message,
        })
        return { supported: false, reason: 'no-adapter', message, modelId: null }
      }

      const features = adapter.features ? Array.from(adapter.features) : []
      const hasF16 = features.includes('shader-f16')
      const modelId = hasF16 ? MODEL_IDS.f16 : MODEL_IDS.f32
      const precision = hasF16 ? 'q4f16' : 'q4f32'
      const adapterInfo = adapterSummary(adapter)

      setState({
        status: state.status === 'checking' ? 'idle' : state.status,
        supported: true,
        reason: null,
        error: null,
        modelId,
        precision,
        vramMB: hasF16 ? 1630 : 1889,
        adapter: adapterInfo,
      })
      return {
        supported: true,
        reason: null,
        message: null,
        modelId,
        precision,
        adapter: adapterInfo,
        model: {
          id: modelId,
          label: BROWSER_MODEL_LABEL,
          precision,
          vramMB: hasF16 ? 1630 : 1889,
          contextWindow: BROWSER_MODEL_CONTEXT,
        },
      }
    } catch (err) {
      const message = `The WebGPU check failed (${cleanText(err?.message || err, 140)}). ATLAS is using bundled offline knowledge instead of a browser model.`
      setState({
        status: 'unsupported',
        supported: false,
        reason: 'adapter-error',
        error: message,
      })
      return { supported: false, reason: 'adapter-error', message, modelId: null }
    }
  })()

  return supportPromise
}

let engine = null
let workerRef = null
let loadPromise = null
let generating = false

function explainLoadFailure(error) {
  const raw = String(error?.message || error || '').trim()
  const lower = raw.toLowerCase()
  if (/out of memory|oom|memory|device lost|device.*lost/.test(lower)) {
    return 'This device does not have enough GPU memory (or WebGPU device memory was lost) to load the browser model. ATLAS is using bundled offline knowledge. Close other heavy tabs or use a desktop browser with more GPU memory.'
  }
  if (/fetch|network|failed to load|load.*fail|download|http|resolve|timeout/.test(lower)) {
    return `The browser model files could not be downloaded. Check your internet connection and retry. (${cleanText(raw, 120) || 'network error'}) ATLAS is using bundled offline knowledge meanwhile.`
  }
  if (/shader|webgpu|adapter|device|unsupported|not supported/.test(lower)) {
    return `This browser/GPU combination could not run the WebGPU model (${cleanText(raw, 140) || 'unsupported'}). ATLAS is using bundled offline knowledge meanwhile.`
  }
  return `The browser model could not be loaded${raw ? ` (${cleanText(raw, 160)})` : ''}. ATLAS is using bundled offline knowledge meanwhile.`
}

function isModelNotLoadedError(error) {
  const raw = String(error?.message || error || '')
  const name = String(error?.name || '')
  return /ModelNotLoadedError/i.test(name) || /model not loaded|not loaded before/i.test(raw)
}

function isDisposedError(error) {
  const raw = String(error?.message || error || '').toLowerCase()
  const name = String(error?.name || '').toLowerCase()
  return /disposed|already been disposed|object has already been disposed/.test(raw + ' ' + name)
}

function explainGenerationFailure(error) {
  const raw = String(error?.message || error || '').trim()
  const lower = raw.toLowerCase()
  if (isModelNotLoadedError(error)) {
    return 'The browser AI engine was not initialized (the model is not loaded). It was reset; press Retry to load it again, or continue with offline knowledge mode.'
  }
  if (isDisposedError(error)) {
    return 'The browser AI engine was disposed before it could finish. It was reset; press Retry to load a fresh model session. ATLAS can use offline knowledge meanwhile.'
  }
  if (/out of memory|oom|device lost|device.*lost|destroyed/.test(lower)) {
    return 'The browser model stopped because WebGPU memory was exhausted or the GPU device was lost. The model was unloaded; retry to load it again.'
  }
  if (/no webgpu adapter|no available adapter|adapter.*not available|requestadapter.*null/i.test(lower)) {
    return 'No WebGPU adapter is available on this device, so the browser model cannot run. ATLAS will use bundled offline knowledge instead.'
  }
  if (/empty answer/.test(lower)) {
    return 'The browser model returned an empty answer. Please try rephrasing or retry.'
  }
  return `Browser model generation failed${raw ? ` (${cleanText(raw, 160)})` : ''}.`
}

function resetEngineState(status = 'unavailable', error = null) {
  const w = workerRef
  engine = null
  workerRef = null
  loadPromise = null
  generating = false
  try { w?.terminate() } catch { /* ignore */ }
  setState({
    status,
    supported: status === 'unsupported' ? false : state.supported,
    error,
    progress: 0,
    progressText: '',
  })
}

/**
 * Create (or reuse) the worker-hosted WebLLM engine. The first call downloads
 * and compiles the model; later calls resolve immediately from the loaded engine
 * and WebLLM's persistent cache. READY is only reported after a real engine
 * instance is created.
 */
export async function loadBrowserModel() {
  if (engine) {
    // Only report READY when we actually hold an initialized engine instance.
    if (state.status !== 'generating') {
      setState({ status: 'ready', error: null })
    }
    return engine
  }
  // Prevent duplicate/concurrent initialization.
  if (loadPromise) return loadPromise

  loadPromise = (async () => {
    const support = await checkBrowserSupport()
    if (!support.supported) {
      const message = support.message || 'WebGPU is not available in this browser.'
      setState({ status: 'unsupported', error: message })
      throw new BrowserModelError(message, 'unsupported')
    }

    setState({
      status: 'downloading',
      progress: 0,
      progressText: 'Preparing WebGPU worker…',
      error: null,
      modelId: support.modelId,
      precision: support.precision,
    })

    let worker = null
    try {
      const webllm = await import('@mlc-ai/web-llm')
      worker = new Worker(new URL('./webllm.worker.js', import.meta.url), {
        type: 'module',
        name: 'atlas-webllm',
      })
      workerRef = worker

      const workerFailure = new Promise((_, reject) => {
        worker.addEventListener('error', (event) => {
          reject(new Error(event?.message || 'The browser model worker failed to start.'))
        })
        worker.addEventListener('messageerror', () => {
          reject(new Error('The browser model worker sent an unreadable message.'))
        })
      })

      const createEngine = webllm.CreateWebWorkerMLCEngine(
        worker,
        support.modelId,
        {
          initProgressCallback: (report) => {
            if (engine) return
            const progress = Number.isFinite(report?.progress)
              ? Math.max(0, Math.min(1, Number(report.progress)))
              : 0
            setState({
              status: 'downloading',
              progress,
              progressText: cleanText(report?.text || 'Loading model files…'),
            })
          },
        },
        { temperature: 0.6, top_p: 0.9 },
      )

      const created = await Promise.race([createEngine, workerFailure])
      engine = created
      const record = webllm.prebuiltAppConfig?.model_list?.find(
        (item) => item.model_id === support.modelId,
      )
      setState({
        status: 'ready',
        progress: 1,
        progressText: 'Model ready',
        error: null,
        vramMB: record?.vram_required_MB ?? state.vramMB,
        modelId: support.modelId,
        precision: support.precision,
      })
      return engine
    } catch (err) {
      const message = explainLoadFailure(err)
      const lower = String(err?.message || err || '').toLowerCase()
      const unsupported = /no webgpu adapter|no available adapter|adapter.*not available|webgpu is not available|not supported|unsupported/.test(lower)
      // Never leave a half-initialized engine behind; reset so status is honest.
      resetEngineState(unsupported ? 'unsupported' : 'unavailable', message)
      throw new BrowserModelError(message, 'load-failed')
    }
  })()

  try {
    return await loadPromise
  } catch (err) {
    loadPromise = null
    throw err
  }
}

/**
 * Stream a chat completion from the browser model.
 *
 * `onDelta(token, fullText)` is called for each streamed token. Aborting
 * `signal` calls WebLLM's interruptGenerate so the worker stops sampling; the
 * caller keeps any partial text it already rendered.
 */
export async function generateBrowserReply({ messages, onDelta, signal }) {
  const eng = await loadBrowserModel()
  if (!eng) {
    resetEngineState('unavailable', 'The browser AI engine did not initialize. Please retry loading the model.')
    throw new BrowserModelError('Browser AI engine is not initialized.', 'model-not-loaded')
  }
  if (signal?.aborted) throw new DOMException('Generation stopped.', 'AbortError')
  if (generating) {
    throw new BrowserModelError('The browser model is already generating a response.', 'busy')
  }

  generating = true
  // Only mark generating when we have a real initialized engine instance.
  setState({ status: 'generating', error: null, progress: 0 })
  let text = ''
  let fatal = false
  const interrupt = () => {
    try {
      eng.interruptGenerate()
    } catch {
      // The generation may already have finished.
    }
  }

  try {
    const stream = await eng.chat.completions.create({
      messages,
      stream: true,
      temperature: 0.6,
      top_p: 0.9,
      max_tokens: BROWSER_MODEL_MAX_TOKENS,
    })
    signal?.addEventListener('abort', interrupt, { once: true })
    try {
      for await (const chunk of stream) {
        if (signal?.aborted) break
        const delta = chunk?.choices?.[0]?.delta?.content || ''
        if (delta) {
          text += delta
          onDelta?.(delta, text)
        }
      }
    } finally {
      signal?.removeEventListener('abort', interrupt)
    }
    if (signal?.aborted) throw new DOMException('Generation stopped.', 'AbortError')
  } catch (err) {
    if (signal?.aborted || err?.name === 'AbortError') {
      throw new DOMException('Generation stopped.', 'AbortError')
    }
    const message = explainGenerationFailure(err)
    const lower = String(err?.message || err || '').toLowerCase()
    // ModelNotLoadedError / missing adapter / device loss means the engine is
    // not usable. Reset it so we never report READY with an uninitialized engine.
    fatal =
      isModelNotLoadedError(err) ||
      isDisposedError(err) ||
      /out of memory|oom|device lost|device.*lost|destroyed|disposed|no webgpu adapter|no available adapter|adapter.*not available/.test(lower)
    if (fatal) {
      const fatalStatus = /no webgpu adapter|no available adapter|adapter.*not available/.test(lower)
        ? 'unsupported'
        : 'unavailable'
      // Dispose/reset the broken engine so a retry creates a fresh session.
      // Never reuse an engine that threw disposed/not-loaded/device-lost.
      resetEngineState(fatalStatus, message)
    }
    throw new BrowserModelError(
      message,
      fatal && isModelNotLoadedError(err)
        ? 'model-not-loaded'
        : fatal && isDisposedError(err)
          ? 'engine-disposed'
          : 'generation-failed',
    )
  } finally {
    generating = false
    if (state.status === 'generating') {
      // Only report READY when a real engine instance is still initialized.
      setState({ status: fatal || !engine ? 'unavailable' : 'ready' })
    }
  }

  if (!text.trim()) {
    const error = new BrowserModelError(
      'The browser model returned an empty answer. Please retry.',
      'empty',
    )
    throw error
  }

  return {
    text,
    modelId: state.modelId,
    precision: state.precision,
    vramMB: state.vramMB,
    adapter: state.adapter,
  }
}

/**
 * Human-readable label used on each generated response so the provider/model
 * is always explicit.
 */
export function browserModelLabel(snapshot = state) {
  const precision = snapshot?.precision ? ` · ${snapshot.precision}` : ''
  return `${BROWSER_MODEL_LABEL}${precision} · WebGPU browser`
}

export function isBrowserGenerating() {
  return generating
}
