/** Minimal, refined Playwright settings & runbook panel aligned with dsh-skill-mcp. */
import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { BrowserController } from './controller.js'
import { zh, en } from './locales.js'
import css from './styles.css'

export const inject = ['slots', 'locale', 'connection']
const namespace = 'settings.playwright-browser'
const pollIntervalMs = 3000

export function apply(ctx) {
  const rpcCall = (endpoint, args, signal) => ctx.connection.rpc.call('/playwright-browser', endpoint, args, signal)
  const controller = new BrowserController(rpcCall)
  ctx.effect(() => ctx.locale.register(namespace, { zh, en }))
  ctx.effect(() => () => controller.dispose())
  ctx.effect(() => {
    const style = document.createElement('style')
    style.textContent = css
    document.head.append(style)
    return () => style.remove()
  })
  ctx.on('connection/reset', () => { void controller.request('status') })
  const t = ctx.locale.bind(namespace)
  const PANEL_ID = 'playwright-browser'
  const face = () => ({ hooks: { browser: controller }, request: (endpoint, args, options) => controller.request(endpoint, args, options), rpcCall })

  ctx.slots.inject('main', () => ctx.slots.register({
    name: 'main', key: PANEL_ID, locale: namespace,
    inject: face,
  }, PlaywrightPage))

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist', id: PANEL_ID, order: 22, locale: namespace,
    label: () => t('panel'),
  }, PlaywrightIcon))

  const LIVE_TAB_ID = '@civilization/deepseek-harness-playwright:live'
  ctx.inject(['sidebarRightTabs'], scope => {
    const SidebarTitle = props => <LiveSidebarTitle t={props?.t || t} />
    const SidebarPane = props => <LiveSidebarPane rpcCall={rpcCall} t={props?.t || t} />
    scope.effect(() => scope.sidebarRightTabs.register({
      id: LIVE_TAB_ID,
      kind: 'playwright-live',
      priority: 'extension',
      title: () => t('liveTabTitle'),
      guide: [{
        id: 'playwright-live',
        order: 25,
        title: () => t('liveTabTitle'),
        description: () => t('liveTabGuideDesc'),
        icon: PlaywrightIcon,
      }],
    }))
    scope.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: LIVE_TAB_ID,
      locale: namespace,
    }, SidebarPane)))
    scope.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register({
      name: 'sidebar.right.pane.tab.title',
      key: LIVE_TAB_ID,
      locale: namespace,
    }, SidebarTitle)))
  })
}

function LiveSidebarTitle({ t }) {
  return <>
    <PlaywrightIcon size={15} />
    <span>{t('liveTabTitle')}</span>
  </>
}

function LiveSidebarPane({ rpcCall, t }) {
  return <div className="dsh-pw-sidebar-live">
    <LiveViewWorkbench compact rpcCall={rpcCall} t={t} />
  </div>
}

/* ── Minimal SVG Icon Set (1.5px stroke, currentColor) ─────────────────────── */

const IconProps = { viewBox: '0 0 16 16', width: 14, height: 14, fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true' }

const Icons = {
  search: () => <svg {...IconProps}><circle cx="7" cy="7" r="4.5" /><path d="m10.5 10.5 3 3" /></svg>,
  refresh: ({ spinning = false } = {}) => <svg {...IconProps} className={spinning ? 'dsh-pw-spin' : undefined}><path d="M13 8a5 5 0 1 1-1.35-3.42" /><path d="M13 2.75V5.5h-2.75" /></svg>,
  chevron: () => <svg {...IconProps} width={13} height={13} className="dsh-pw-chevron"><path d="m6 4 4 4-4 4" /></svg>,
  check: () => <svg {...IconProps}><path d="m3.5 8.5 3 3 6-6.5" /></svg>,
  x: () => <svg {...IconProps}><path d="m4.25 4.25 7.5 7.5M11.75 4.25l-7.5 7.5" /></svg>,
  alert: () => <svg {...IconProps} width={15} height={15}><path d="M8 2.25 14 13H2L8 2.25Z" /><path d="M8 6.5v3M8 11.2h.01" /></svg>,
  eye: () => <svg {...IconProps}><path d="M1.75 8S4 3.75 8 3.75 14.25 8 14.25 8 12 12.25 8 12.25 1.75 8 1.75 8Z" /><circle cx="8" cy="8" r="1.75" /></svg>,
  eyeOff: () => <svg {...IconProps}><path d="M2.25 2.25l11.5 11.5M6.6 6.66A2 2 0 0 0 9.34 9.4M4.1 4.82C2.65 6 1.75 8 1.75 8s2.25 4.25 6.25 4.25c1.1 0 2.08-.29 2.93-.75M11.7 10.6c1.58-1.1 2.55-2.6 2.55-2.6S12 3.75 8 3.75c-.55 0-1.08.08-1.57.22" /></svg>,
  shield: () => <svg {...IconProps}><path d="M8 1.9 13 3.75V7.9c0 3.05-2.08 5.28-5 6.2-2.92-.92-5-3.15-5-6.2V3.75L8 1.9Z" /></svg>,
  sparkles: () => <svg {...IconProps}><path d="M8 2.25 9.25 6l3.75 1.25L9.25 8.5 8 12.25 6.75 8.5 3 7.25 6.75 6 8 2.25Z" /><path d="M12.5 10.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5.5-1.5Z" strokeWidth="1.2" /></svg>,
  browser: () => <svg {...IconProps}><rect x="2" y="2.75" width="12" height="10.5" rx="2" /><path d="M2 5.75h12" /><path d="M4.5 4.25h.01M6.75 4.25h.01" strokeWidth="1.8" /></svg>,
  book: () => <svg {...IconProps}><path d="M3 2.75h7.25A2 2 0 0 1 12.25 4.75v8.5H4.75A1.75 1.75 0 0 1 3 11.5v-8.75Z" /><path d="M3 11.5h9.25" /></svg>,
  copy: () => <svg {...IconProps}><rect x="5.5" y="5.5" width="7.75" height="7.75" rx="1.25" /><path d="M10.5 5.5V4A1.25 1.25 0 0 0 9.25 2.75H4A1.25 1.25 0 0 0 2.75 4v5.25A1.25 1.25 0 0 0 4 10.5h1.5" /></svg>,
  trash: () => <svg {...IconProps}><path d="M3 4.5h10M6 4.5V3.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 .75.75V4.5m1.75 0-.55 8a1.25 1.25 0 0 1-1.25 1.15H6.05A1.25 1.25 0 0 1 4.8 12.5l-.55-8" /></svg>,
  edit: () => <svg {...IconProps}><path d="M11.3 2.7a1.3 1.3 0 0 1 1.85 1.85L5.8 11.9l-2.6.65.65-2.6 7.45-7.25Z" /></svg>,
  plus: () => <svg {...IconProps}><path d="M8 3.25v9.5M3.25 8h9.5" /></svg>,
  arrowLeft: () => <svg {...IconProps}><path d="M10 3.75 5.75 8 10 12.25" /></svg>,
  arrowRight: () => <svg {...IconProps}><path d="M6 3.75 10.25 8 6 12.25" /></svg>,
  monitor: () => <svg {...IconProps}><rect x="2" y="2.75" width="12" height="8.5" rx="1.75" /><path d="M5.5 13.5h5M8 11.25v2.25" /></svg>,
}

export function PlaywrightIcon({ size = 16 }) {
  return <svg viewBox="0 0 16 16" width={size} height={size} fill="none" aria-hidden="true" className="dsh-pw-nav-icon">
    <rect x="1.75" y="2.5" width="12.5" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.35" />
    <path d="M1.75 6h12.5" stroke="currentColor" strokeWidth="1.35" />
    <circle cx="4.25" cy="4.25" r="0.75" fill="currentColor" />
    <circle cx="6.75" cy="4.25" r="0.75" fill="currentColor" />
    <path d="M5.5 9.5l2 2 3.5-3.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
}

/* ── Shared Primitives ─────────────────────────────────────────────────────── */

function ToggleSwitch({ checked, disabled, label, onChange }) {
  return <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    className={`dsh-pw-switch${checked ? ' is-on' : ''}`}
    onClick={onChange}
  >
    <span className="dsh-pw-switch-thumb" aria-hidden="true" />
  </button>
}

function CopyButton({ value, t }) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef()
  useEffect(() => () => window.clearTimeout(timerRef.current), [])
  const onCopy = async event => {
    event.stopPropagation()
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
      window.clearTimeout(timerRef.current)
      timerRef.current = window.setTimeout(() => setCopied(false), 1600)
    } catch {}
  }
  return <button type="button" className={`dsh-pw-icon-btn${copied ? ' is-copied' : ''}`} title={t(copied ? 'copied' : 'copy')} aria-label={t(copied ? 'copied' : 'copy')} onClick={onCopy}>
    {copied ? <Icons.check /> : <Icons.copy />}
  </button>
}

function ToastBar({ state, t }) {
  const [showSaved, setShowSaved] = useState(false)
  useEffect(() => {
    if (!state.saved) { setShowSaved(false); return }
    setShowSaved(true)
    const timer = window.setTimeout(() => setShowSaved(false), 2400)
    return () => window.clearTimeout(timer)
  }, [state.saved])
  if (state.error) {
    const message = state.error === 'failed' ? t('failed') : state.error
    return <div className="dsh-pw-toast is-error" role="alert" title={message}><Icons.alert /><span>{message}</span></div>
  }
  if (showSaved) {
    return <div className="dsh-pw-toast is-success" role="status"><Icons.check /><span>{t('saved')}</span></div>
  }
  return null
}

/* ── Root Page Shell ───────────────────────────────────────────────────────── */

export function PlaywrightPage({ t, useBrowser, request, rpcCall }) {
  const state = useBrowser(value => value)
  const [activeTab, setActiveTab] = useState('settings')
  const [draft, setDraft] = useState(state.configured)
  const [dirty, setDirty] = useState(false)
  const [showApiKey, setShowApiKey] = useState(false)
  const [pathsOpen, setPathsOpen] = useState(false)
  const tabRefs = useRef([])
  const dirtyRef = useRef(false)

  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])

  useEffect(() => {
    if (!dirtyRef.current) setDraft(state.configured)
  }, [state.configured])

  useEffect(() => {
    void request('status')
    let timer
    const poll = () => {
      if (document.visibilityState === 'visible') void request('status', {}, { silent: true })
      timer = window.setTimeout(poll, pollIntervalMs)
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request('status', {}, { silent: true })
    }
    timer = window.setTimeout(poll, pollIntervalMs)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [request])

  const edit = patch => {
    dirtyRef.current = true
    setDirty(true)
    setDraft(current => ({ ...current, ...patch }))
  }

  const discard = () => {
    dirtyRef.current = false
    setDirty(false)
    setDraft(state.configured)
  }

  const save = async () => {
    const normalized = {
      ...draft,
      trustedOrigins: (draft.trustedOrigins ?? []).map(item => item.trim()).filter(Boolean),
    }
    if (await request('save', normalized)) {
      dirtyRef.current = false
      setDirty(false)
    }
  }

  const tabs = [
    { id: 'settings', label: t('tabSettings') },
    { id: 'live', label: t('tabLive'), count: state.activePages > 0 ? state.activePages : undefined },
    { id: 'runbooks', label: t('tabRunbooks'), count: state.runbooks.length },
  ]

  const onTabKeyDown = (event, index) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const next = (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length
    setActiveTab(tabs[next].id)
    tabRefs.current[next]?.focus()
  }

  const found = id => state.browsers.some(item => item.id === id)
  const browserPath = id => state.browsers.find(item => item.id === id)?.path
  const launchTone = state.launch === 'available' ? 'success' : state.launch === 'failed' || state.launch === 'missing' ? 'error' : 'neutral'
  const probing = state.saving && state.lastAction === 'probe'
  const launchingCdp = state.saving && state.lastAction === 'launch-cdp'
  const launchDebugBrowser = async () => {
    let port = 9222
    try {
      const raw = (draft.cdpEndpoint || '').trim()
      if (raw) {
        const parsed = new URL(raw)
        if (parsed.port) port = Number(parsed.port)
      }
    } catch {}
    if (await request('launch-cdp', { port })) {
      dirtyRef.current = false
      setDirty(false)
    }
  }

  const isCdp = (draft.connectionMode || 'launch') === 'cdp'
  const driverLabel = state.selected === 'cdp' ? t('cdpLabel') : state.selected === 'chrome' ? 'Chrome' : state.selected === 'msedge' ? 'Edge' : t('missing')
  const driverTone = state.selected ? (state.selected === 'cdp' && !state.cdpConnected && state.launch !== 'available' ? 'warn' : 'success') : 'neutral'

  return <div className="dsh-pw-page">
    <div className="dsh-pw-shell">
      <header className="dsh-pw-topbar">
        <div className="dsh-pw-brand">
          <div className="dsh-pw-title-row">
            <h1 className="dsh-pw-page-title">{t('title')}</h1>
            <ToastBar state={state} t={t} />
            {dirty && !state.saving && <span className="dsh-pw-dirty-pill"><span className="dsh-pw-dot dot-warn" aria-hidden="true" />{t('unsaved')}</span>}
          </div>
          <p className="dsh-pw-page-intro">{t('intro')}</p>
        </div>
        <div className="dsh-pw-segmented" role="tablist" aria-label={t('title')}>
          {tabs.map((tab, index) => <button
            key={tab.id}
            ref={el => { tabRefs.current[index] = el }}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            className={activeTab === tab.id ? 'is-active' : undefined}
            onClick={() => setActiveTab(tab.id)}
            onKeyDown={event => onTabKeyDown(event, index)}
          >
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && <span className="dsh-pw-tab-count">{tab.count}</span>}
          </button>)}
        </div>
      </header>

      <div className="dsh-pw-actionbar">
        <p className="dsh-pw-actionbar-hint">
          {t(activeTab === 'settings' ? (isCdp ? 'cdpProfile' : 'profile') : activeTab === 'live' ? 'liveIntro' : 'runbooksIntro')}
        </p>
        <div className="dsh-pw-actionbar-btns">
          <button
            type="button"
            className="dsh-pw-btn"
            disabled={state.saving}
            onClick={() => void request('probe')}
          >
            <Icons.refresh spinning={probing} />
            <span>{t(probing ? 'probing' : 'probe')}</span>
          </button>
          {activeTab === 'settings' && <>
            {dirty && <button type="button" className="dsh-pw-btn" disabled={state.saving} onClick={discard}>{t('resetDraft')}</button>}
            <button type="button" className="dsh-pw-btn dsh-pw-btn-primary" disabled={state.saving || !dirty} onClick={() => void save()}>
              {t(state.saving && state.lastAction === 'save' ? 'saving' : 'save')}
            </button>
          </>}
        </div>
      </div>

      <main className="dsh-pw-main">
        {activeTab === 'settings' ? <section className="dsh-pw-stack">
          {/* Compact Runtime KPI Strip */}
          <div className="dsh-pw-stats">
            <div className="dsh-pw-stat">
              <span className="dsh-pw-stat-top">
                <span className={`dsh-pw-dot dot-${driverTone}`} aria-hidden="true" />
                <span>{t('selected')}</span>
              </span>
              <strong>{driverLabel}</strong>
            </div>
            <div className="dsh-pw-stat">
              <span className="dsh-pw-stat-top">
                <span className={`dsh-pw-dot dot-${launchTone}`} aria-hidden="true" />
                <span>{t('checks')}</span>
              </span>
              <strong className={launchTone === 'error' ? 'is-error' : undefined}>{t(`launch_${state.launch}`)}</strong>
            </div>
            <div className="dsh-pw-stat">
              <span className="dsh-pw-stat-top"><span>{t('activePages')}</span></span>
              <strong className="is-num">{state.activePages}</strong>
            </div>
          </div>

          {state.launch === 'failed' && state.probeError && <div className="dsh-pw-error-banner" role="alert">
            <Icons.alert />
            <span><strong>{t('probeErrorLabel')}</strong>{state.probeError}</span>
          </div>}

          {/* Card 1: Browser & Runtime */}
          <section className="dsh-pw-surface">
            <header className="dsh-pw-surface-head">
              <div className="dsh-pw-head-copy">
                <h3><Icons.browser /><span>{t('browserSection')}</span></h3>
                <p>{t('browserSectionIntro')}</p>
              </div>
              <button type="button" className="dsh-pw-disclosure-btn" aria-expanded={pathsOpen} onClick={() => setPathsOpen(prev => !prev)}>
                <span>{t('detectedPaths')}</span>
                <Icons.chevron />
              </button>
            </header>

            {pathsOpen && <div className="dsh-pw-paths">
              <div className="dsh-pw-path-row">
                <span className={`dsh-pw-dot dot-${found('chrome') ? 'success' : 'neutral'}`} aria-hidden="true" />
                <strong>{t('chrome')}</strong>
                <code title={browserPath('chrome') || t('missing')}>{browserPath('chrome') || t('missing')}</code>
                {browserPath('chrome') && <CopyButton value={browserPath('chrome')} t={t} />}
              </div>
              <div className="dsh-pw-path-row">
                <span className={`dsh-pw-dot dot-${found('msedge') ? 'success' : 'neutral'}`} aria-hidden="true" />
                <strong>{t('msedge')}</strong>
                <code title={browserPath('msedge') || t('missing')}>{browserPath('msedge') || t('missing')}</code>
                {browserPath('msedge') && <CopyButton value={browserPath('msedge')} t={t} />}
              </div>
            </div>}

            <div className="dsh-pw-grid">
              <div className="dsh-pw-field is-wide">
                <span className="dsh-pw-label-text">{t('connectionMode')}</span>
                <div className="dsh-pw-seg-control" role="radiogroup" aria-label={t('connectionMode')}>
                  <button type="button" role="radio" aria-checked={!isCdp} className={!isCdp ? 'is-active' : undefined} onClick={() => edit({ connectionMode: 'launch' })}>{t('connectionLaunch')}</button>
                  <button type="button" role="radio" aria-checked={isCdp} className={isCdp ? 'is-active' : undefined} onClick={() => edit({ connectionMode: 'cdp' })}>{t('connectionCdp')}</button>
                </div>
              </div>

              {isCdp ? <>
                <label className="dsh-pw-field">
                  <span>{t('cdpEndpoint')}</span>
                  <input type="text" className="is-mono" value={draft.cdpEndpoint || ''} placeholder={t('cdpEndpointPlaceholder')} onChange={event => edit({ cdpEndpoint: event.target.value })} />
                </label>

                <label className="dsh-pw-field">
                  <span>{t('timeout')}</span>
                  <input type="number" min="1000" max="120000" step="500" className="is-mono" value={draft.timeoutMs} onChange={event => edit({ timeoutMs: Number(event.target.value) })} />
                </label>

                <div className="dsh-pw-cdp-hint is-wide">
                  <div className="dsh-pw-cdp-hint-top">
                    <span>{t('cdpHintTitle')}</span>
                    <div className="dsh-pw-cdp-hint-actions">
                      <button
                        type="button"
                        className="dsh-pw-btn dsh-pw-btn-primary dsh-pw-btn-sm"
                        disabled={state.saving}
                        onClick={() => void launchDebugBrowser()}
                      >
                        <Icons.browser />
                        <span>{t(launchingCdp ? 'launchingDebugBrowser' : 'launchDebugBrowser')}</span>
                      </button>
                      <CopyButton value={t('cdpCommandWin')} t={t} />
                    </div>
                  </div>
                  <code>{t('cdpCommandWin')}</code>
                  <p>{t('cdpSafeNote')}</p>
                </div>
              </> : <>
                <label className="dsh-pw-field">
                  <span>{t('browser')}</span>
                  <select value={draft.browser} onChange={event => edit({ browser: event.target.value })}>
                    <option value="auto">{t('auto')}</option>
                    <option value="chrome">{t('chrome')}</option>
                    <option value="msedge">{t('msedge')}</option>
                  </select>
                </label>

                <div className="dsh-pw-field">
                  <span className="dsh-pw-label-text">{t('mode')}</span>
                  <div className="dsh-pw-seg-control" role="radiogroup" aria-label={t('mode')}>
                    <button type="button" role="radio" aria-checked={!draft.headless} className={!draft.headless ? 'is-active' : undefined} onClick={() => edit({ headless: false })}>{t('headed')}</button>
                    <button type="button" role="radio" aria-checked={draft.headless} className={draft.headless ? 'is-active' : undefined} onClick={() => edit({ headless: true })}>{t('headless')}</button>
                  </div>
                </div>

                <label className="dsh-pw-field">
                  <span>{t('timeout')}</span>
                  <input type="number" min="1000" max="120000" step="500" className="is-mono" value={draft.timeoutMs} onChange={event => edit({ timeoutMs: Number(event.target.value) })} />
                </label>

                <div className="dsh-pw-field">
                  <span className="dsh-pw-label-text">{t('viewport')}</span>
                  <div className="dsh-pw-viewport">
                    <div className="dsh-pw-affix-input">
                      <span>{t('width')}</span>
                      <input aria-label="width" type="number" min="320" max="7680" className="is-mono" value={draft.width} onChange={event => edit({ width: Number(event.target.value) })} />
                    </div>
                    <span className="dsh-pw-times" aria-hidden="true">×</span>
                    <div className="dsh-pw-affix-input">
                      <span>{t('height')}</span>
                      <input aria-label="height" type="number" min="240" max="4320" className="is-mono" value={draft.height} onChange={event => edit({ height: Number(event.target.value) })} />
                    </div>
                  </div>
                </div>
              </>}
            </div>
          </section>

          {/* Card 2: Trusted Environments */}
          <section className="dsh-pw-surface">
            <header className="dsh-pw-surface-head">
              <div className="dsh-pw-head-copy">
                <h3><Icons.shield /><span>{t('trustedSettings')}</span></h3>
                <p>{t('trustedSettingsIntro')}</p>
              </div>
            </header>

            <div className="dsh-pw-rows">
              <div className="dsh-pw-setting-row">
                <div className="dsh-pw-setting-copy">
                  <strong>{t('ignoreHTTPSErrors')}</strong>
                  <p>{t('ignoreHTTPSErrorsDesc')}</p>
                </div>
                <ToggleSwitch
                  checked={Boolean(draft.ignoreHTTPSErrors)}
                  label={t('ignoreHTTPSErrors')}
                  onChange={() => edit({ ignoreHTTPSErrors: !draft.ignoreHTTPSErrors })}
                />
              </div>

              <div className="dsh-pw-setting-row">
                <div className="dsh-pw-setting-copy">
                  <strong>{t('exposeAuthFields')}</strong>
                  <p>{t('exposeAuthFieldsDesc')}</p>
                </div>
                <ToggleSwitch
                  checked={Boolean(draft.exposeAuthFields)}
                  label={t('exposeAuthFields')}
                  onChange={() => edit({ exposeAuthFields: !draft.exposeAuthFields })}
                />
              </div>

              {draft.exposeAuthFields && <div className="dsh-pw-security-note" role="alert">
                <Icons.alert /><span>{t('exposeAuthFieldsWarning')}</span>
              </div>}

              <div className="dsh-pw-setting-block">
                <label className="dsh-pw-field">
                  <span>{t('trustedOrigins')}</span>
                  <small>{t('trustedOriginsDesc')}</small>
                  <textarea
                    rows={3}
                    className="is-mono"
                    value={(draft.trustedOrigins || []).join('\n')}
                    placeholder={t('trustedOriginsPlaceholder')}
                    onChange={event => edit({ trustedOrigins: event.target.value.split('\n') })}
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Card 3: Vision Grounding */}
          <section className="dsh-pw-surface">
            <header className="dsh-pw-surface-head">
              <div className="dsh-pw-head-copy">
                <h3><Icons.sparkles /><span>{t('visionSettings')}</span></h3>
                <p>{t('visionSettingsIntro')}</p>
              </div>
            </header>

            <div className="dsh-pw-rows">
              <div className="dsh-pw-setting-row">
                <div className="dsh-pw-setting-copy">
                  <strong>{t('visualHighlight')}</strong>
                  <p>{t('visualHighlightDesc')}</p>
                </div>
                <ToggleSwitch
                  checked={draft.visualHighlight !== false}
                  label={t('visualHighlight')}
                  onChange={() => edit({ visualHighlight: draft.visualHighlight === false })}
                />
              </div>

              <div className="dsh-pw-grid is-nested">
                <label className="dsh-pw-field">
                  <span>{t('visionBaseUrl')}</span>
                  <input type="url" className="is-mono" value={draft.visionBaseUrl || ''} placeholder={t('visionBaseUrlPlaceholder')} onChange={event => edit({ visionBaseUrl: event.target.value })} />
                </label>

                <label className="dsh-pw-field">
                  <span>{t('visionModel')}</span>
                  <input type="text" className="is-mono" value={draft.visionModel || ''} placeholder={t('visionModelPlaceholder')} onChange={event => edit({ visionModel: event.target.value })} />
                </label>

                <label className="dsh-pw-field is-wide">
                  <span>{t('visionApiKey')}</span>
                  <div className="dsh-pw-secret-wrap">
                    <input
                      type={showApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      className="is-mono"
                      value={draft.visionApiKey || ''}
                      placeholder={t('visionApiKeyPlaceholder')}
                      onChange={event => edit({ visionApiKey: event.target.value })}
                    />
                    <button
                      type="button"
                      className="dsh-pw-icon-btn dsh-pw-secret-btn"
                      aria-label={t(showApiKey ? 'hideSecret' : 'showSecret')}
                      title={t(showApiKey ? 'hideSecret' : 'showSecret')}
                      onClick={() => setShowApiKey(prev => !prev)}
                    >
                      {showApiKey ? <Icons.eyeOff /> : <Icons.eye />}
                    </button>
                  </div>
                </label>
              </div>
            </div>
          </section>
        </section> : activeTab === 'live' ? <LiveViewWorkbench state={state} rpcCall={rpcCall} t={t} /> : <RunbookWorkbench state={state} request={request} t={t} />}
      </main>
    </div>
  </div>
}

/* ── Live View Workbench (CDP Screencast + Interactive Takeover) ───────────── */

function LiveViewWorkbench({ compact = false, rpcCall, t }) {
  const [pages, setPages] = useState([])
  const [selectedPageId, setSelectedPageId] = useState('')
  const [frame, setFrame] = useState(null)
  const [urlInput, setUrlInput] = useState('')
  const [urlEditing, setUrlEditing] = useState(false)
  const [streamReady, setStreamReady] = useState(false)
  const [transport, setTransport] = useState('sse')
  const [focused, setFocused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [liveError, setLiveError] = useState('')
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState === 'visible')
  const imgRef = useRef(null)
  const stageRef = useRef(null)
  const urlInputRef = useRef(null)
  const draggingRef = useRef(false)
  const lastMoveRef = useRef(0)
  const urlEditingRef = useRef(false)
  const navigatingRef = useRef(false)
  const rpcCallRef = useRef(rpcCall)
  rpcCallRef.current = rpcCall
  const selectedPageIdRef = useRef(selectedPageId)
  selectedPageIdRef.current = selectedPageId
  const refreshFrameRef = useRef(null)

  useEffect(() => {
    urlEditingRef.current = urlEditing
  }, [urlEditing])

  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  const callLiveRpc = async (endpoint, payload = {}, signal) => {
    if (typeof rpcCallRef.current === 'function') {
      const result = await rpcCallRef.current(endpoint, payload, signal)
      if (result && typeof result === 'object' && Object.hasOwn(result, 'ok')) return result
      const msg = result?.error?.message || (typeof result?.error === 'string' ? result.error : result?.message)
      return { ok: false, error: { message: msg || 'Invalid RPC response.' } }
    }
    const res = await fetch(`/playwright-browser/${endpoint}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    })
    const text = await res.text().catch(() => '')
    try {
      const parsed = JSON.parse(text)
      if (parsed && typeof parsed === 'object' && Object.hasOwn(parsed, 'ok')) return parsed
      const msg = parsed?.error?.message || (typeof parsed?.error === 'string' ? parsed.error : parsed?.message)
      return { ok: false, error: { message: msg || `HTTP ${res.status}` } }
    } catch {
      const snippet = text.replace(/\s+/g, ' ').trim().slice(0, 160)
      return { ok: false, error: { message: snippet ? `HTTP ${res.status}: ${snippet}` : `HTTP ${res.status}` } }
    }
  }

  const applyLiveMeta = meta => {
    const nextPages = Array.isArray(meta?.pages) ? meta.pages : []
    setPages(nextPages)
    setStreamReady(true)
    const currentSelected = selectedPageIdRef.current
    if (meta?.pageId && meta.pageId !== currentSelected) {
      setSelectedPageId(meta.pageId)
    } else if (!meta?.pageId && nextPages.length === 0) {
      setFrame(null)
      setSelectedPageId('')
    }
    const active = nextPages.find(p => p.id === (meta?.pageId || currentSelected)) || nextPages[0]
    if (active && !urlEditingRef.current && !navigatingRef.current) {
      setUrlInput(active.rawUrl || active.url || '')
    }
  }

  useEffect(() => {
    if (!visible) {
      setStreamReady(false)
      refreshFrameRef.current = null
      return undefined
    }

    if (transport === 'rpc' && typeof rpcCallRef.current === 'function') {
      let cancelled = false
      let timer = null
      let inFlight = false
      const abort = new AbortController()

      const pollOnce = async () => {
        if (cancelled || inFlight) return
        inFlight = true
        let hasPages = false
        try {
          const json = await callLiveRpc('live-frame', { pageId: selectedPageIdRef.current || undefined }, abort.signal)
          if (cancelled) return
          if (json?.ok && json.value) {
            applyLiveMeta(json.value)
            hasPages = Array.isArray(json.value.pages) && json.value.pages.length > 0
            if (json.value.frame?.data) {
              setFrame(json.value.frame)
              setLiveError('')
            } else if (!hasPages) {
              setFrame(null)
            }
          }
        } catch {}
        finally {
          inFlight = false
          if (!cancelled) {
            timer = window.setTimeout(() => { void pollOnce() }, hasPages ? 500 : 1500)
          }
        }
      }

      refreshFrameRef.current = () => {
        if (cancelled) return
        if (timer) window.clearTimeout(timer)
        timer = window.setTimeout(() => { void pollOnce() }, 80)
      }
      void pollOnce()
      return () => {
        cancelled = true
        refreshFrameRef.current = null
        if (timer) window.clearTimeout(timer)
        abort.abort()
      }
    }

    refreshFrameRef.current = null
    const query = selectedPageId ? `?pageId=${encodeURIComponent(selectedPageId)}` : ''
    const es = new EventSource(`/playwright-live/stream${query}`)
    setLiveError('')
    let received = false
    let closed = false

    const fallbackToRpc = () => {
      if (closed || received || typeof rpcCallRef.current !== 'function') return
      closed = true
      es.close()
      setTransport('rpc')
    }

    const startupTimer = window.setTimeout(fallbackToRpc, 2500)

    const onMeta = event => {
      try {
        received = true
        window.clearTimeout(startupTimer)
        applyLiveMeta(JSON.parse(event.data))
      } catch {}
    }

    const onFrame = event => {
      try {
        const payload = JSON.parse(event.data)
        if (!payload?.data) return
        received = true
        window.clearTimeout(startupTimer)
        setFrame(payload)
        setStreamReady(true)
        setLiveError('')
      } catch {}
    }

    const onStreamError = event => {
      try {
        if (event?.data) {
          const parsed = JSON.parse(event.data)
          if (parsed?.message) setLiveError(parsed.message)
          return
        }
      } catch {}
      fallbackToRpc()
    }

    es.addEventListener('meta', onMeta)
    es.addEventListener('frame', onFrame)
    es.addEventListener('error', onStreamError)
    return () => {
      closed = true
      window.clearTimeout(startupTimer)
      es.removeEventListener('meta', onMeta)
      es.removeEventListener('frame', onFrame)
      es.removeEventListener('error', onStreamError)
      es.close()
    }
  }, [selectedPageId, visible, transport])

  const activePage = pages.find(p => p.id === selectedPageId) || pages[0]
  const activePageId = activePage?.id || selectedPageId

  useEffect(() => {
    if (!urlEditing && !navigatingRef.current && activePage) {
      setUrlInput(activePage.rawUrl || activePage.url || '')
    }
  }, [activePage?.id, activePage?.rawUrl, activePage?.url, urlEditing])

  const sendInput = async (payload, trackBusy = false) => {
    if (trackBusy) setBusy(true)
    setLiveError('')
    try {
      const json = await callLiveRpc('live-input', payload)
      if (!json.ok) {
        setLiveError(json.error?.message || t('failed'))
        return false
      }
      if (Array.isArray(json.value?.pages)) setPages(json.value.pages)
      if (json.value?.pageId && ['open-blank', 'new-tab'].includes(payload.action)) {
        setSelectedPageId(json.value.pageId)
      }
      if (payload.action === 'close-tab' && payload.pageId === selectedPageId) {
        setSelectedPageId(json.value?.pages?.[0]?.id || '')
        setFrame(null)
      }
      refreshFrameRef.current?.()
      return true
    } catch (err) {
      setLiveError(err?.message || t('failed'))
      return false
    } finally {
      if (trackBusy) setBusy(false)
    }
  }

  const normalizedPoint = event => {
    const img = imgRef.current
    if (!img) return null
    const rect = img.getBoundingClientRect()
    if (!(rect.width > 0) || !(rect.height > 0)) return null
    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height))
    return { nx, ny }
  }

  useEffect(() => {
    const img = imgRef.current
    if (!img || !activePageId) return undefined
    const onWheel = event => {
      event.preventDefault()
      const pt = normalizedPoint(event)
      if (!pt) return
      void sendInput({
        action: 'wheel',
        pageId: activePageId,
        nx: pt.nx,
        ny: pt.ny,
        deltaX: Math.round(event.deltaX),
        deltaY: Math.round(event.deltaY),
      })
    }
    img.addEventListener('wheel', onWheel, { passive: false })
    return () => img.removeEventListener('wheel', onWheel)
  }, [activePageId, frame?.pageId])

  const mouseButton = button => button === 2 ? 'right' : button === 1 ? 'middle' : 'left'

  const onMouseDown = event => {
    if (!activePageId) return
    event.preventDefault()
    stageRef.current?.focus()
    const pt = normalizedPoint(event)
    if (!pt) return
    draggingRef.current = true
    void sendInput({
      action: 'mouse',
      eventType: 'down',
      pageId: activePageId,
      nx: pt.nx,
      ny: pt.ny,
      button: mouseButton(event.button),
    })
  }

  const onMouseUp = event => {
    if (!activePageId) return
    event.preventDefault()
    draggingRef.current = false
    const pt = normalizedPoint(event)
    if (!pt) return
    void sendInput({
      action: 'mouse',
      eventType: 'up',
      pageId: activePageId,
      nx: pt.nx,
      ny: pt.ny,
      button: mouseButton(event.button),
    })
  }

  const onMouseMove = event => {
    if (!activePageId || !draggingRef.current) return
    const now = Date.now()
    if (now - lastMoveRef.current < 45) return
    lastMoveRef.current = now
    const pt = normalizedPoint(event)
    if (!pt) return
    void sendInput({
      action: 'mouse',
      eventType: 'move',
      pageId: activePageId,
      nx: pt.nx,
      ny: pt.ny,
    })
  }

  const onDoubleClick = event => {
    if (!activePageId) return
    event.preventDefault()
    const pt = normalizedPoint(event)
    if (!pt) return
    void sendInput({
      action: 'mouse',
      eventType: 'dblclick',
      pageId: activePageId,
      nx: pt.nx,
      ny: pt.ny,
      button: 'left',
    })
  }

  const onContextMenu = event => {
    event.preventDefault()
  }

  const onKeyDown = event => {
    if (!activePageId || !focused) return
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return
    event.preventDefault()
    const hasMod = event.ctrlKey || event.metaKey || event.altKey
    if (!hasMod && event.key.length === 1) {
      void sendInput({ action: 'key', pageId: activePageId, text: event.key })
      return
    }
    const parts = []
    if (event.ctrlKey) parts.push('Control')
    if (event.metaKey) parts.push('Meta')
    if (event.altKey) parts.push('Alt')
    if (event.shiftKey && event.key.length > 1) parts.push('Shift')
    const keyName = event.key === ' ' ? 'Space' : event.key
    parts.push(keyName)
    void sendInput({ action: 'key', pageId: activePageId, key: parts.join('+') })
  }

  const onNavigate = async event => {
    event.preventDefault()
    const targetUrl = urlInput.trim()
    if (!activePageId || !targetUrl) return
    navigatingRef.current = true
    urlEditingRef.current = false
    setUrlEditing(false)
    urlInputRef.current?.blur()
    try {
      await sendInput({ action: 'navigate', pageId: activePageId, url: targetUrl }, true)
    } finally {
      navigatingRef.current = false
    }
  }

  const tabLabel = page => {
    if (page.title) return page.title
    try {
      const u = new URL(page.rawUrl || page.url)
      return u.hostname || page.url
    } catch {
      return page.url || t('liveNewTab')
    }
  }

  return <section className={`dsh-pw-stack${compact ? ' is-compact' : ''}`}>
    {liveError && <div className="dsh-pw-error-banner" role="alert">
      <Icons.alert />
      <span>{liveError}</span>
    </div>}

    <section className={`dsh-pw-surface dsh-pw-live-card${compact ? ' is-compact' : ''}`}>
      {/* Mini Tab Strip */}
      <div className="dsh-pw-live-tabs">
        <div className="dsh-pw-live-tab-list" role="tablist" aria-label={t('tabLive')}>
          {pages.map(page => {
            const isActive = page.id === activePageId
            return <div key={page.id} className={`dsh-pw-live-tab${isActive ? ' is-active' : ''}`}>
              <button
                type="button"
                className="dsh-pw-live-tab-btn"
                title={page.rawUrl || page.url}
                onClick={() => setSelectedPageId(page.id)}
              >
                <span className={`dsh-pw-dot dot-${isActive ? 'success' : 'neutral'}`} aria-hidden="true" />
                <span>{tabLabel(page)}</span>
              </button>
              <button
                type="button"
                className="dsh-pw-live-tab-close"
                aria-label={t('close')}
                onClick={() => void sendInput({ action: 'close-tab', pageId: page.id }, true)}
              >
                <Icons.x />
              </button>
            </div>
          })}
          <button
            type="button"
            className="dsh-pw-icon-btn"
            title={t('liveNewTab')}
            aria-label={t('liveNewTab')}
            disabled={busy}
            onClick={() => void sendInput({ action: 'new-tab' }, true)}
          >
            <Icons.plus />
          </button>
        </div>

        <span className={`dsh-pw-badge${frame ? ' is-active' : ''}`}>
          <span className={`dsh-pw-dot dot-${focused ? 'warn' : frame ? 'success' : 'neutral'}`} aria-hidden="true" />
          {focused ? t('liveTakeoverActive') : frame ? t('liveStreaming') : t('liveIdle')}
        </span>
      </div>

      {/* Navigation Bar */}
      <div className="dsh-pw-live-navbar">
        <div className="dsh-pw-live-nav-btns">
          <button type="button" className="dsh-pw-icon-btn" disabled={!activePageId || busy} title={t('liveBack')} aria-label={t('liveBack')} onClick={() => void sendInput({ action: 'back', pageId: activePageId })}>
            <Icons.arrowLeft />
          </button>
          <button type="button" className="dsh-pw-icon-btn" disabled={!activePageId || busy} title={t('liveForward')} aria-label={t('liveForward')} onClick={() => void sendInput({ action: 'forward', pageId: activePageId })}>
            <Icons.arrowRight />
          </button>
          <button type="button" className="dsh-pw-icon-btn" disabled={!activePageId || busy} title={t('liveReload')} aria-label={t('liveReload')} onClick={() => void sendInput({ action: 'reload', pageId: activePageId })}>
            <Icons.refresh spinning={busy} />
          </button>
        </div>
        <form className="dsh-pw-live-url-form" onSubmit={onNavigate}>
          <input
            ref={urlInputRef}
            type="text"
            className="dsh-pw-live-url-input is-mono"
            disabled={!activePageId}
            value={urlInput}
            placeholder={t('liveUrlPlaceholder')}
            onFocus={() => { urlEditingRef.current = true; setUrlEditing(true) }}
            onBlur={() => { urlEditingRef.current = false; setUrlEditing(false) }}
            onChange={event => setUrlInput(event.target.value)}
          />
        </form>
      </div>

      {/* Viewport Stage */}
      {pages.length === 0 ? <div className="dsh-pw-live-empty">
        <div className="dsh-pw-empty-icon"><Icons.monitor /></div>
        <strong>{t('liveEmptyTitle')}</strong>
        <p>{t('liveEmptyHint')}</p>
        <button
          type="button"
          className="dsh-pw-btn dsh-pw-btn-primary"
          disabled={busy}
          onClick={() => void sendInput({ action: 'open-blank' }, true)}
        >
          <Icons.browser />
          <span>{t(busy ? 'launchingDebugBrowser' : 'liveStartBrowser')}</span>
        </button>
      </div> : <div
        ref={stageRef}
        tabIndex={0}
        className={`dsh-pw-live-stage${focused ? ' is-focused' : ''}`}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); draggingRef.current = false }}
        onKeyDown={onKeyDown}
      >
        {frame?.data ? <img
          ref={imgRef}
          className="dsh-pw-live-frame"
          src={`data:image/jpeg;base64,${frame.data}`}
          alt={activePage?.title || t('tabLive')}
          draggable={false}
          onMouseDown={onMouseDown}
          onMouseUp={onMouseUp}
          onMouseMove={onMouseMove}
          onDoubleClick={onDoubleClick}
          onContextMenu={onContextMenu}
        /> : <div className="dsh-pw-live-loading">
          <Icons.refresh spinning />
          <span>{streamReady ? t('liveWaitingFrame') : t('liveConnecting')}</span>
        </div>}
      </div>}

      <footer className="dsh-pw-live-foot">
        <span>{t('liveTakeoverHint')}</span>
        {frame?.width && frame?.height && <code className="dsh-pw-live-dim">{frame.width} × {frame.height}</code>}
      </footer>
    </section>
  </section>
}

/* ── Runbooks View ─────────────────────────────────────────────────────────── */

function RunbookWorkbench({ state, request, t }) {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const [filter, setFilter] = useState('all')
  const [openId, setOpenId] = useState('')
  const [editing, setEditing] = useState(false)
  const [deleteId, setDeleteId] = useState('')

  const needle = deferredQuery.trim().toLocaleLowerCase()
  const visible = state.runbooks.filter(item =>
    (filter === 'all' || (filter === 'active' && item.activeId) || (filter === 'draft' && item.activeId !== item.id))
    && (!needle || `${item.name} ${item.task} ${item.origin}${item.path}`.toLocaleLowerCase().includes(needle))
  )

  const open = async id => {
    setOpenId(id)
    setEditing(false)
    if (!await request('runbook-detail', { id })) setOpenId('')
  }
  const close = () => { setOpenId(''); setEditing(false) }
  const toggle = (event, item) => {
    event?.stopPropagation()
    const activeLatest = item.activeId === item.id
    void request('runbook-enable', { id: activeLatest ? item.activeId : item.id, enabled: !activeLatest })
  }

  return <section className="dsh-pw-stack">
    {state.runbooks.length > 0 && <div className="dsh-pw-filterbar">
      <div className="dsh-pw-search">
        <Icons.search />
        <input
          type="search"
          aria-label={t('searchRunbooks')}
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder={t('searchRunbooks')}
        />
        {query && <button type="button" className="dsh-pw-search-clear" aria-label={t('clearSearch')} onClick={() => setQuery('')}><Icons.x /></button>}
      </div>
      <div className="dsh-pw-seg-control dsh-pw-filter-seg" role="group" aria-label={t('filterRunbooks')}>
        {['all', 'active', 'draft'].map(value => <button
          type="button"
          key={value}
          aria-pressed={filter === value}
          className={filter === value ? 'is-active' : undefined}
          onClick={() => setFilter(value)}
        >{t(`filter_${value}`)}</button>)}
      </div>
    </div>}

    {!state.runbooks.length ? <section className="dsh-pw-surface dsh-pw-empty">
      <div className="dsh-pw-empty-icon"><Icons.book /></div>
      <strong>{t('runbooksEmpty')}</strong>
      <p>{t('runbooksEmptyHint')}</p>
    </section> : !visible.length ? <section className="dsh-pw-surface dsh-pw-empty">
      <div className="dsh-pw-empty-icon"><Icons.search /></div>
      <strong>{t('runbooksNoMatch')}</strong>
      <p>{t('runbooksNoMatchHint')}</p>
    </section> : <div className="dsh-pw-runbook-grid">
      {visible.map(item => {
        const isLatestActive = item.activeId === item.id
        const hasActive = Boolean(item.activeId)
        return <article className="dsh-pw-runbook" key={item.id} onClick={() => open(item.id)}>
          <div className="dsh-pw-runbook-top">
            <span className={`dsh-pw-badge${hasActive ? ' is-active' : ''}`}>
              <span className={`dsh-pw-dot dot-${hasActive ? 'success' : 'neutral'}`} aria-hidden="true" />
              {isLatestActive ? t('active') : hasActive ? `${t('active')} v${item.activeVersion}` : t('draft')}
            </span>
            <code className="dsh-pw-runbook-origin" title={`${item.origin}${item.path}`}>{item.origin}{item.path}</code>
          </div>

          <h3 className="dsh-pw-runbook-title">{item.name}</h3>
          <p className="dsh-pw-runbook-task">{item.task}</p>
          {item.instructionsPreview ? <p className="dsh-pw-runbook-instructions">{item.instructionsPreview}</p> : null}

          <div className="dsh-pw-runbook-footer" onClick={event => event.stopPropagation()}>
            <div className="dsh-pw-runbook-meta">
              <span>v{item.version}{item.versionCount > 1 ? ` / ${item.versionCount}` : ''}</span>
              <span>·</span>
              <span>{item.stepCount} {t('steps')}</span>
              <span>·</span>
              <span className="is-stat-ok">{item.successCount} ok</span>
              <span className={item.failureCount > 0 ? 'is-stat-err' : undefined}>{item.failureCount} fail</span>
            </div>
            <div className="dsh-pw-runbook-actions">
              <button type="button" className="dsh-pw-icon-btn is-danger" title={t('delete')} aria-label={`${t('delete')} ${item.name}`} onClick={() => setDeleteId(item.id)}>
                <Icons.trash />
              </button>
              <ToggleSwitch
                checked={isLatestActive}
                disabled={state.saving}
                label={`${t(isLatestActive ? 'disable' : 'enableVersion')} ${item.name}`}
                onChange={event => toggle(event, item)}
              />
            </div>
          </div>
        </article>
      })}
    </div>}

    <p className="dsh-pw-footnote">{t('runbooksNote')}</p>

    {openId && state.selectedRunbook?.id === openId && <RunbookDetail
      item={state.selectedRunbook}
      versions={state.runbookVersions ?? []}
      busy={state.saving}
      editing={editing}
      setEditing={setEditing}
      request={request}
      onOpen={open}
      onClose={close}
      onDelete={setDeleteId}
      t={t}
    />}

    {deleteId && <ConfirmDialog
      title={t('deleteRunbook')}
      body={t('deleteRunbookHint')}
      busy={state.saving}
      onCancel={() => setDeleteId('')}
      onConfirm={async () => {
        if (await request('runbook-delete', { id: deleteId })) {
          if (openId === deleteId) close()
          setDeleteId('')
        }
      }}
      t={t}
    />}
  </section>
}

function RunbookDetail({ item, versions, busy, editing, setEditing, request, onOpen, onClose, onDelete, t }) {
  const [draft, setDraft] = useState(() => editableRunbook(item))
  useEffect(() => setDraft(editableRunbook(item)), [item.id])
  useDialogDismiss(onClose)
  const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
  const save = async () => {
    const ok = await request('runbook-revise', {
      id: item.id, name: draft.name, task: draft.task, instructions: draft.instructions,
      inputs: lines(draft.inputs), preconditions: lines(draft.preconditions), successCriteria: draft.successCriteria,
    })
    if (ok) onClose()
  }

  return <div className="dsh-pw-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <section className="dsh-pw-dialog" role="dialog" aria-modal="true" aria-labelledby="dsh-pw-runbook-title">
      <header className="dsh-pw-dialog-head">
        <div>
          <span className={`dsh-pw-badge${item.enabled ? ' is-active' : ''}`}>
            <span className={`dsh-pw-dot dot-${item.enabled ? 'success' : 'neutral'}`} aria-hidden="true" />
            {t(item.enabled ? 'active' : 'draft')}
          </span>
          <h3 id="dsh-pw-runbook-title">{item.name}</h3>
          <p className="dsh-pw-dialog-sub"><code>{item.origin}{item.path}</code> · {t('version')} {item.version}</p>
        </div>
        <button className="dsh-pw-icon-btn" type="button" onClick={onClose} aria-label={t('close')}><Icons.x /></button>
      </header>

      {editing ? <div className="dsh-pw-dialog-body dsh-pw-grid">
        <label className="dsh-pw-field"><span>{t('runbookName')}</span><input value={draft.name} onChange={event => set('name', event.target.value)} /></label>
        <label className="dsh-pw-field"><span>{t('runbookTask')}</span><input value={draft.task} onChange={event => set('task', event.target.value)} /></label>
        <label className="dsh-pw-field"><span>{t('inputs')}</span><textarea rows={3} className="is-mono" value={draft.inputs} onChange={event => set('inputs', event.target.value)} placeholder={t('onePerLine')} /></label>
        <label className="dsh-pw-field"><span>{t('preconditions')}</span><textarea rows={3} value={draft.preconditions} onChange={event => set('preconditions', event.target.value)} placeholder={t('onePerLine')} /></label>
        <label className="dsh-pw-field is-wide"><span>{t('instructions')}</span><textarea rows={7} className="is-mono" value={draft.instructions} onChange={event => set('instructions', event.target.value)} /></label>
        <label className="dsh-pw-field is-wide"><span>{t('successCriteria')}</span><textarea rows={3} value={draft.successCriteria} onChange={event => set('successCriteria', event.target.value)} /></label>
      </div> : <div className="dsh-pw-dialog-body">
        <section className="dsh-pw-detail-sec"><h4>{t('runbookTask')}</h4><p>{item.task}</p></section>
        {item.inputs.length > 0 && <section className="dsh-pw-detail-sec"><h4>{t('inputs')}</h4><div className="dsh-pw-chips">{item.inputs.map(value => <code key={value}>{value}</code>)}</div></section>}
        {item.preconditions.length > 0 && <section className="dsh-pw-detail-sec"><h4>{t('preconditions')}</h4><ul className="dsh-pw-bullets">{item.preconditions.map(value => <li key={value}>{value}</li>)}</ul></section>}
        {item.instructions && <section className="dsh-pw-detail-sec"><h4>{t('instructions')}</h4><p className="dsh-pw-preserve">{item.instructions}</p></section>}
        {item.successCriteria && <section className="dsh-pw-detail-sec"><h4>{t('successCriteria')}</h4><p className="dsh-pw-preserve">{item.successCriteria}</p></section>}
        <section className="dsh-pw-detail-sec">
          <div className="dsh-pw-sec-head"><h4>{t('steps')}</h4><span className="dsh-pw-tab-count">{item.steps.length}</span></div>
          {item.steps.length
            ? <ol className="dsh-pw-steps">{item.steps.map((step, index) => <RunbookStep key={`${step.type}-${index}`} step={step} index={index} t={t} />)}</ol>
            : <p className="dsh-pw-muted">{t('noRecordedSteps')}</p>}
        </section>
        <section className="dsh-pw-detail-sec">
          <div className="dsh-pw-sec-head"><h4>{t('versions')}</h4><span className="dsh-pw-tab-count">{versions.length}</span></div>
          <div className="dsh-pw-versions">
            {versions.map(version => <button type="button" className={version.id === item.id ? 'is-active' : undefined} aria-pressed={version.id === item.id} key={version.id} onClick={() => onOpen(version.id)}>
              <strong>v{version.version}</strong>
              <small>{version.enabled ? t('active') : formatDate(version.updatedAt)}</small>
            </button>)}
          </div>
        </section>
      </div>}

      <footer className="dsh-pw-dialog-foot">
        <button type="button" className="dsh-pw-btn dsh-pw-btn-danger" onClick={() => onDelete(item.id)}><Icons.trash /><span>{t('delete')}</span></button>
        <span className="dsh-pw-spacer" />
        <button type="button" className="dsh-pw-btn" onClick={() => setEditing(!editing)}>{!editing && <Icons.edit />}<span>{t(editing ? 'cancel' : 'edit')}</span></button>
        {editing
          ? <button type="button" className="dsh-pw-btn dsh-pw-btn-primary" disabled={busy || !draft.name.trim() || !draft.task.trim()} onClick={save}>{t(busy ? 'saving' : 'saveRevision')}</button>
          : <button type="button" className="dsh-pw-btn dsh-pw-btn-primary" disabled={busy} onClick={() => request('runbook-enable', { id: item.id, enabled: !item.enabled })}>{t(item.enabled ? 'disable' : 'enableVersion')}</button>}
      </footer>
    </section>
  </div>
}

function RunbookStep({ step, index, t }) {
  const title = step.type === 'act' ? `${step.action ?? t('action')} · ${step.role ?? ''} ${step.name ?? ''}`
    : step.type === 'request' ? `${step.method ?? 'GET'} ${step.path ?? ''}`
    : step.type === 'open' ? step.url ?? t('open')
    : step.type === 'wait' ? t('wait') : step.type
  const detail = step.type === 'request' ? [...(step.queryKeys ?? []), ...(step.bodyKeys ?? [])].join(' · ') : step.frameUrl ?? ''
  return <li>
    <span className="dsh-pw-step-idx">{String(index + 1).padStart(2, '0')}</span>
    <div className="dsh-pw-step-copy"><strong>{title}</strong>{detail ? <p>{detail}</p> : null}</div>
    {step.status ? <em className="dsh-pw-step-status">{step.status}</em> : null}
  </li>
}

function ConfirmDialog({ title, body, busy, onCancel, onConfirm, t }) {
  useDialogDismiss(onCancel)
  return <div className="dsh-pw-overlay is-confirm" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !busy) onCancel() }}>
    <section className="dsh-pw-dialog dsh-pw-confirm" role="alertdialog" aria-modal="true" aria-labelledby="dsh-pw-confirm-title">
      <div className="dsh-pw-confirm-body">
        <div className="dsh-pw-confirm-icon" aria-hidden="true"><Icons.alert /></div>
        <h3 id="dsh-pw-confirm-title">{title}</h3>
        <p>{body}</p>
      </div>
      <footer className="dsh-pw-dialog-foot">
        <button type="button" className="dsh-pw-btn" disabled={busy} onClick={onCancel}>{t('cancel')}</button>
        <button type="button" className="dsh-pw-btn dsh-pw-btn-solid-danger" disabled={busy} onClick={onConfirm}>{t('confirmDelete')}</button>
      </footer>
    </section>
  </div>
}

const editableRunbook = item => ({
  name: item.name, task: item.task, instructions: item.instructions ?? '',
  inputs: (item.inputs ?? []).join('\n'), preconditions: (item.preconditions ?? []).join('\n'),
  successCriteria: item.successCriteria ?? '',
})
const lines = value => value.split(/\r?\n/).map(item => item.trim()).filter(Boolean)
const formatDate = value => new Date(value).toLocaleDateString()
function useDialogDismiss(onDismiss) {
  useEffect(() => {
    const listener = event => { if (event.key === 'Escape') onDismiss() }
    document.addEventListener('keydown', listener)
    return () => document.removeEventListener('keydown', listener)
  }, [onDismiss])
}
