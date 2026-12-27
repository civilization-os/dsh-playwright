export class BrowserController {
  state = {
    configured: {
      browser: 'auto', headless: false, timeoutMs: 10000, width: 1280, height: 800,
      connectionMode: 'launch', cdpEndpoint: '',
      ignoreHTTPSErrors: false, exposeAuthFields: false, trustedOrigins: [],
      visionBaseUrl: '', visionApiKey: '', visionModel: '', visualHighlight: true,
    },
    browsers: [], selected: '', launch: 'unchecked', probeError: '', activePages: 0,
    connectionMode: 'launch', cdpConnected: false,
    runbooks: [], selectedRunbook: undefined, runbookVersions: [],
    loading: true, saving: false, error: '', saved: false, lastAction: '',
  }
  listeners = new Set()
  lifetime = new AbortController()
  requestId = 0
  silentPending = false
  constructor(call) { this.call = call }
  getSnapshot = () => this.state
  subscribe = listener => { this.listeners.add(listener); return () => this.listeners.delete(listener) }
  publish(patch) {
    if (this.lifetime.signal.aborted) return
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
  async request(endpoint, args = {}, options = {}) {
    const silent = endpoint === 'status' && options.silent === true
    if (endpoint === 'status' && this.state.saving) return false
    if (silent && this.silentPending) return false
    if (silent) this.silentPending = true
    const requestId = ++this.requestId
    const saving = endpoint !== 'status'
    if (!silent) this.publish({ loading: !saving, saving, error: '', saved: false, lastAction: endpoint })
    try {
      const result = await this.call(endpoint, args, this.lifetime.signal)
      if (this.lifetime.signal.aborted || requestId !== this.requestId) return false
      if (!result.ok) {
        const message = typeof result.error?.message === 'string' && result.error.message.trim()
          ? result.error.message.trim()
          : 'failed'
        if (!silent) this.publish({ loading: false, saving: false, error: message, saved: false })
        return false
      }
      const nextValue = result.value && Object.hasOwn(result.value, 'launch')
        ? { ...result.value, probeError: result.value.probeError || '' }
        : result.value
      this.publish(silent
        ? nextValue
        : { ...nextValue, loading: false, saving: false, saved: endpoint === 'save' || endpoint === 'launch-cdp' || endpoint === 'runbook-revise' })
      return true
    } catch (err) {
      const message = typeof err?.message === 'string' && err.message.trim() ? err.message.trim() : 'failed'
      if (!silent && requestId === this.requestId) this.publish({ loading: false, saving: false, error: message, saved: false })
      return false
    } finally {
      if (silent) this.silentPending = false
    }
  }
  dispose() { this.lifetime.abort(); this.listeners.clear() }
}
