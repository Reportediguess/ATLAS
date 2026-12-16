import { Cpu, Download, Loader2, RefreshCw, TriangleAlert } from 'lucide-react'
import { useChat } from '../../context/ChatContext'
import { useData } from '../../context/DataContext'
import { resolveAssistantStatus } from '../../lib/assistantStatus'

/**
 * Explicit browser-model status strip.
 *
 * Shown only when no backend provider is configured (public deployment mode).
 * It never implies that backend health means the browser model is ready:
 * MODEL NOT LOADED, WEBGPU CHECKING, MODEL DOWNLOADING, MODEL READY and
 * MODEL UNAVAILABLE are distinct states driven by the browser model store.
 */
export function BrowserModelNotice({ compact = false }) {
  const { engineStatus, browserModel, loadBrowserAI } = useChat()
  const { connection } = useData()
  const status = resolveAssistantStatus({ connection, engineStatus, browserModel })

  if (status.mode !== 'browser') return null

  const shell = compact
    ? 'border-b border-atlas-amber/15 bg-atlas-amber/[0.06] px-3 py-1.5'
    : 'border-b border-atlas-amber/15 bg-atlas-amber/[0.06] px-3 py-2'
  const textSize = compact ? 'text-[8.5px]' : 'text-[9px]'
  const iconSize = compact ? 10 : 12

  if (status.state === 'model-idle') {
    return (
      <div className={`flex shrink-0 items-start gap-1.5 ${shell}`}>
        <Cpu size={iconSize} className="mt-0.5 shrink-0 text-atlas-amber" />
        <div className="min-w-0 flex-1">
          <p className={`${textSize} leading-relaxed text-atlas-amber/90`}>
            <span className="font-semibold">Browser AI is not loaded yet.</span> ATLAS can run a
            generative model locally in this browser with WebGPU (Qwen2.5-1.5B-Instruct, about 1 GB
            downloaded once and cached by your browser). It loads automatically on your first
            question, or you can start it now.
          </p>
          <button
            type="button"
            onClick={loadBrowserAI}
            className="mt-1 inline-flex items-center gap-1 rounded-md border border-atlas-cyan/30 bg-atlas-cyan/[0.08] px-2 py-1 text-[8.5px] font-medium text-atlas-cyan transition-colors hover:bg-atlas-cyan/[0.14]"
          >
            <Download size={9} /> Load browser model now
          </button>
        </div>
      </div>
    )
  }

  if (status.state === 'webgpu-checking') {
    return (
      <div className={`flex shrink-0 items-start gap-1.5 ${shell}`}>
        <Loader2 size={iconSize} className="mt-0.5 shrink-0 animate-spin text-atlas-muted" />
        <p className={`${textSize} leading-relaxed text-atlas-muted`}>
          <span className="font-semibold text-slate-200">WEBGPU CHECKING</span> — inspecting this
          browser and GPU adapter to see whether the local model can run.
        </p>
      </div>
    )
  }

  if (status.state === 'model-downloading') {
    const percent = Math.round(Math.max(0, Math.min(1, status.progress || 0)) * 100)
    return (
      <div className={`flex shrink-0 flex-col gap-1 ${shell}`}>
        <div className="flex items-start gap-1.5">
          <Loader2 size={iconSize} className="mt-0.5 shrink-0 animate-spin text-atlas-amber" />
          <p className={`min-w-0 flex-1 ${textSize} leading-relaxed text-atlas-amber/90`}>
            <span className="font-semibold">MODEL DOWNLOADING · {percent}%</span>
            {browserModel.progressText ? (
              <span className="ml-1 text-atlas-muted"> {browserModel.progressText}</span>
            ) : (
              <span className="ml-1 text-atlas-muted">Downloading model files once; your browser caches them for later visits.</span>
            )}
          </p>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-white/[0.07]">
          <div
            className="h-full rounded-full bg-atlas-amber transition-all duration-300"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    )
  }

  if (status.state === 'model-unavailable') {
    // Only offer retry when WebGPU is actually supported; a missing adapter
    // (e.g. navigator.gpu.requestAdapter() returned null) cannot be fixed by retry.
    const noAdapter = /no webgpu adapter|no available adapter|adapter.*not available|webgpu is not available/i.test(
      String(browserModel.error || ''),
    ) || browserModel.supported === false || browserModel.reason === 'no-adapter' || browserModel.reason === 'no-webgpu'
    const canRetry = browserModel.supported === true && !noAdapter
    return (
      <div className={`flex shrink-0 items-start gap-1.5 ${shell}`}>
        <TriangleAlert size={iconSize} className="mt-0.5 shrink-0 text-atlas-amber" />
        <div className="min-w-0 flex-1">
          <p className={`${textSize} leading-relaxed text-atlas-amber/90`}>
            <span className="font-semibold">{status.label || 'MODEL UNAVAILABLE'}.</span>{' '}
            {browserModel.error ||
              'WebGPU is not available in this browser, so the local model cannot run.'}{' '}
            {noAdapter
              ? 'ATLAS is using bundled offline knowledge and the dashboard context instead. (On some laptops, Chrome reports WebGPU but no usable adapter is exposed; a browser/GPU/driver update or a different browser may help.)'
              : 'ATLAS is using bundled offline knowledge and the dashboard context until the model loads.'}
          </p>
          {canRetry && (
            <button
              type="button"
              onClick={loadBrowserAI}
              className="mt-1 inline-flex items-center gap-1 rounded-md border border-atlas-amber/30 bg-atlas-amber/[0.08] px-2 py-1 text-[8.5px] font-medium text-atlas-amber transition-colors hover:bg-atlas-amber/[0.14]"
            >
              <RefreshCw size={9} /> Retry model load
            </button>
          )}
        </div>
      </div>
    )
  }

  return null
}
