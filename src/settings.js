import { access, mkdir, open, readFile, rename } from 'node:fs/promises'
import { constants } from 'node:fs'
import { dirname, join } from 'node:path'
import { randomUUID } from 'node:crypto'

export const defaults = Object.freeze({
  browser: 'auto',
  headless: false,
  timeoutMs: 10000,
  width: 1280,
  height: 800,
  connectionMode: 'launch',
  cdpEndpoint: '',
  ignoreHTTPSErrors: false,
  exposeAuthFields: false,
  trustedOrigins: [],
  visionBaseUrl: '',
  visionApiKey: '',
  visionModel: '',
  visualHighlight: true,
})

export class SettingsStore {
  constructor(path) { this.path = path }
  async read() {
    try { return validateSettings({ ...defaults, ...JSON.parse(await readFile(this.path, 'utf8')) }) }
    catch (error) { if (error.code === 'ENOENT') return { ...defaults }; throw error }
  }
  async write(value) {
    const settings = validateSettings(value)
    await mkdir(dirname(this.path), { recursive: true })
    const temporary = `${this.path}.${randomUUID()}.tmp`
    const file = await open(temporary, 'wx', 0o600)
    try { await file.writeFile(`${JSON.stringify(settings, null, 2)}\n`); await file.sync() } finally { await file.close() }
    await rename(temporary, this.path)
    return settings
  }
}

export function validateSettings(value) {
  if (!['auto', 'chrome', 'msedge'].includes(value.browser)) throw new Error('Invalid browser selection.')
  if (typeof value.headless !== 'boolean') throw new Error('Invalid headless setting.')
  for (const key of ['timeoutMs', 'width', 'height']) {
    if (!Number.isInteger(value[key]) || value[key] < 1 || value[key] > (key === 'timeoutMs' ? 120000 : 10000)) throw new Error(`Invalid ${key}.`)
  }
  if (value.ignoreHTTPSErrors !== undefined && typeof value.ignoreHTTPSErrors !== 'boolean') throw new Error('Invalid ignoreHTTPSErrors setting.')
  if (value.exposeAuthFields !== undefined && typeof value.exposeAuthFields !== 'boolean') throw new Error('Invalid exposeAuthFields setting.')
  let trustedOrigins = []
  if (value.trustedOrigins !== undefined) {
    if (!Array.isArray(value.trustedOrigins)) throw new Error('Invalid trustedOrigins setting.')
    trustedOrigins = value.trustedOrigins.map(item => {
      if (typeof item !== 'string') throw new Error('Invalid trustedOrigins item.')
      const trimmed = item.trim()
      if (!trimmed) return ''
      try {
        const url = new URL(trimmed)
        return url.origin.toLowerCase()
      } catch {
        throw new Error(`Invalid trustedOrigins entry: ${trimmed}`)
      }
    }).filter(Boolean)
  }
  if (value.visionBaseUrl !== undefined && typeof value.visionBaseUrl !== 'string') throw new Error('Invalid visionBaseUrl setting.')
  const visionBaseUrl = typeof value.visionBaseUrl === 'string' ? value.visionBaseUrl.trim() : ''
  if (visionBaseUrl) {
    let parsedVisionUrl
    try { parsedVisionUrl = new URL(visionBaseUrl) } catch { throw new Error('Invalid visionBaseUrl setting.') }
    if (!['http:', 'https:'].includes(parsedVisionUrl.protocol) || parsedVisionUrl.username || parsedVisionUrl.password) {
      throw new Error('Invalid visionBaseUrl setting.')
    }
  }
  if (value.visionApiKey !== undefined && typeof value.visionApiKey !== 'string') throw new Error('Invalid visionApiKey setting.')
  if (value.visionModel !== undefined && typeof value.visionModel !== 'string') throw new Error('Invalid visionModel setting.')
  if (value.visualHighlight !== undefined && typeof value.visualHighlight !== 'boolean') throw new Error('Invalid visualHighlight setting.')
  const connectionMode = value.connectionMode ?? 'launch'
  if (!['launch', 'cdp'].includes(connectionMode)) throw new Error('Invalid connectionMode setting.')
  if (value.cdpEndpoint !== undefined && typeof value.cdpEndpoint !== 'string') throw new Error('Invalid cdpEndpoint setting.')
  const cdpEndpoint = typeof value.cdpEndpoint === 'string' ? value.cdpEndpoint.trim() : ''
  if (cdpEndpoint) {
    let parsedCdpUrl
    try { parsedCdpUrl = new URL(cdpEndpoint) } catch { throw new Error('Invalid cdpEndpoint URL.') }
    if (!['http:', 'https:', 'ws:', 'wss:'].includes(parsedCdpUrl.protocol) || parsedCdpUrl.username || parsedCdpUrl.password) {
      throw new Error('cdpEndpoint must use http(s) or ws(s) without embedded credentials.')
    }
  }
  return {
    browser: value.browser,
    headless: value.headless,
    timeoutMs: value.timeoutMs,
    width: value.width,
    height: value.height,
    connectionMode,
    cdpEndpoint,
    ignoreHTTPSErrors: Boolean(value.ignoreHTTPSErrors),
    exposeAuthFields: Boolean(value.exposeAuthFields),
    trustedOrigins,
    visionBaseUrl,
    visionApiKey: typeof value.visionApiKey === 'string' ? value.visionApiKey.trim() : '',
    visionModel: typeof value.visionModel === 'string' ? value.visionModel.trim() : '',
    visualHighlight: value.visualHighlight !== undefined ? Boolean(value.visualHighlight) : true,
  }
}

export async function discoverBrowsers(env = process.env, platform = process.platform) {
  const candidates = platform === 'win32' ? [
    ['chrome', join(env.PROGRAMFILES || 'C:\\Program Files', 'Google/Chrome/Application/chrome.exe')],
    ['chrome', join(env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google/Chrome/Application/chrome.exe')],
    ['chrome', join(env.LOCALAPPDATA || '', 'Google/Chrome/Application/chrome.exe')],
    ['msedge', join(env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft/Edge/Application/msedge.exe')],
    ['msedge', join(env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft/Edge/Application/msedge.exe')],
  ] : platform === 'darwin' ? [
    ['chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'],
    ['msedge', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  ] : [['chrome', '/usr/bin/google-chrome'], ['chrome', '/usr/bin/google-chrome-stable'], ['msedge', '/usr/bin/microsoft-edge']]
  const found = []
  for (const [id, path] of candidates) {
    if (found.some(item => item.id === id)) continue
    try { await access(path, constants.X_OK); found.push({ id, path }) } catch { /* candidate absent */ }
  }
  return found
}
