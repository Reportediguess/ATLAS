/**
 * ATLAS AI — WebLLM worker.
 *
 * All model downloading, WebGPU compilation and token generation happen in this
 * module worker so the dashboard UI stays responsive. The main thread talks to
 * it through `CreateWebWorkerMLCEngine` in `webllm.js`.
 */

import { WebWorkerMLCEngineHandler } from '@mlc-ai/web-llm'

const handler = new WebWorkerMLCEngineHandler()

self.onmessage = (event) => {
  handler.onmessage(event)
}
