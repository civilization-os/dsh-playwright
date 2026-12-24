import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { BrowserManager, computeAriaDelta } from '../src/browser.js'
import { defaults } from '../src/settings.js'
import { launchTestBrowser } from './browser.helper.js'

test('computeAriaDelta captures added and removed lines cleanly', () => {
  const before = '- heading "Login"\n- button "Submit" [ref=e1]\n- text: Idle'
  const after = '- heading "Login"\n- button "Submit" [ref=e1]\n- text: Saved!'
  const delta = computeAriaDelta(before, after)
  assert.deepEqual(delta, { added: ['- text: Saved!'], removed: ['- text: Idle'] })
  assert.equal(computeAriaDelta(before, before), undefined)
  const many = Array.from({ length: 10 }, (_, i) => `- item ${i}`).join('\n')
  const limited = computeAriaDelta('', many, 3)
  assert.equal(limited.added.length, 3)
  assert.equal(limited.truncated, true)
})

test('short ref IDs, aria mode snapshot, and act delta work end-to-end', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-v2-aria-'))
  t.after(async () => {
    await browser.close()
    await rm(dir, { recursive: true, force: true })
  })

  const page = await browser.newPage()
  await page.setContent(`
    <main>
      <h1>Greeting</h1>
      <button id="go" onclick="document.getElementById('status').textContent = 'Hello World!'">Say Hi</button>
      <p id="status">Waiting</p>
    </main>
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  // 1. interactive mode yields short refs (e1, e2...)
  const interactive = await manager.snapshot({ pageId, mode: 'interactive' })
  assert.ok(interactive.elements.length >= 1)
  assert.match(interactive.elements[0].ref, /^e\d+$/)

  // 2. aria mode yields Playwright native AI snapshot with [ref=...]
  const ariaSnap = await manager.snapshot({ pageId, mode: 'aria' })
  assert.equal(ariaSnap.mode, 'aria')
  assert.match(ariaSnap.aria, /button "Say Hi"/)
  const refMatch = ariaSnap.aria.match(/button "Say Hi" \[ref=([^\]]+)\]/)
  assert.ok(refMatch, `Expected aria ref on Say Hi button in:\n${ariaSnap.aria}`)

  // 3. Cached snapshotId query works for aria mode
  const filtered = await manager.snapshot({ snapshotId: ariaSnap.snapshotId, query: 'Say Hi' })
  assert.match(filtered.aria, /Say Hi/)
  assert.equal(filtered.aria.includes('Greeting'), false)

  // 4. act on aria ref works and returns compact delta
  const acted = await manager.act({ pageId, ref: refMatch[1], action: 'click' })
  assert.equal(acted.ok, true)
  assert.equal(acted.refMode, 'aria')
  assert.ok(acted.delta, 'Expected delta after DOM update')
  assert.ok(acted.delta.added.some(line => line.includes('Hello World!')))
  assert.ok(acted.delta.removed.some(line => line.includes('Waiting')))
})

test('browser_act check, uncheck, upload and browser_act_batch work end-to-end', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  const dir = await mkdtemp(join(tmpdir(), 'dsh-pw-v2-batch-'))
  const sampleFile = join(dir, 'sample.txt')
  await writeFile(sampleFile, 'hello upload')
  t.after(async () => {
    await browser.close()
    await rm(dir, { recursive: true, force: true })
  })

  const page = await browser.newPage()
  await page.setContent(`
    <form onsubmit="event.preventDefault(); document.getElementById('out').textContent = document.getElementById('name').value + ':' + document.getElementById('agree').checked + ':' + (document.getElementById('file').files[0]?.name || '')">
      <label>Name <input id="name" type="text" /></label>
      <label><input id="agree" type="checkbox" /> Agree</label>
      <label>File <input id="file" type="file" /></label>
      <button type="submit">Send</button>
    </form>
    <p id="out">Pending</p>
  `)

  const manager = new BrowserManager({ read: async () => defaults }, dir)
  const pageId = manager.track(page)
  manager.page = async () => page

  const snap = await manager.snapshot({ pageId, mode: 'interactive' })
  const byName = needle => snap.elements.find(el => (el.name || '').includes(needle))
  const nameRef = byName('Name').ref
  const agreeRef = byName('Agree').ref
  const fileRef = byName('File').ref
  const submitRef = byName('Send').ref

  // Check & uncheck individually
  await manager.act({ pageId, ref: agreeRef, action: 'check' })
  assert.equal(await page.locator('#agree').isChecked(), true)
  await manager.act({ pageId, ref: agreeRef, action: 'uncheck' })
  assert.equal(await page.locator('#agree').isChecked(), false)

  // Batch fill + check + upload + submit in one call
  const batch = await manager.actBatch({
    pageId,
    steps: [
      { ref: nameRef, action: 'fill', value: 'Ada' },
      { ref: agreeRef, action: 'check' },
      { ref: fileRef, action: 'upload', files: [sampleFile] },
      { ref: submitRef, action: 'click' },
    ],
  })
  assert.equal(batch.ok, true)
  assert.equal(batch.completed, 4)
  assert.equal(await page.locator('#out').textContent(), 'Ada:true:sample.txt')
  assert.ok(batch.delta?.added?.some(line => line.includes('Ada:true:sample.txt')))

  // stopOnError halts at invalid ref
  const partial = await manager.actBatch({
    pageId,
    steps: [
      { ref: 'nonexistent-ref', action: 'click' },
      { ref: submitRef, action: 'click' },
    ],
  })
  assert.equal(partial.ok, false)
  assert.equal(partial.stoppedAt, 1)
  assert.equal(partial.completed, 1)
})

test('browser_console captures logs, warnings, errors, and pageerror', async t => {
  const browser = await launchTestBrowser()
  if (!browser) return t.skip('no Chrome, Edge, or cached Chromium is available')
  t.after(() => browser.close())

  const page = await browser.newPage()
  const manager = new BrowserManager({ read: async () => defaults }, '')
  const pageId = manager.track(page)
  manager.page = async () => page

  await page.setContent('<p>Console Test</p>')
  await page.evaluate(() => {
    console.log('info-msg')
    console.warn('warn-msg')
    console.error('err-msg')
    setTimeout(() => { throw new Error('boom-pageerror') }, 0)
  })
  await page.waitForTimeout(80)

  const all = await manager.console(pageId, 'list', 'all')
  assert.ok(all.messages.some(m => m.level === 'log' && m.text.includes('info-msg')))
  assert.ok(all.messages.some(m => m.level === 'warning' && m.text.includes('warn-msg')))
  assert.ok(all.messages.some(m => m.level === 'error' && m.text.includes('err-msg')))
  assert.ok(all.messages.some(m => m.level === 'pageerror' && m.text.includes('boom-pageerror')))

  const errors = await manager.console(pageId, 'list', 'error')
  assert.equal(errors.messages.every(m => m.level === 'error' || m.level === 'pageerror'), true)
  assert.ok(errors.messages.length >= 2)

  const cleared = await manager.console(pageId, 'clear')
  assert.ok(cleared.cleared >= 4)
  assert.equal((await manager.console(pageId, 'list')).captured, 0)
})
