// End-to-end check of long-file transcription in a real browser, the way a user does it.
// Usage: node long_audio.mjs <app-url> <audio-file> <model-button-text> <out-dir> [stop-at-fraction] [resume]
// Prints a JSON summary; saves screenshots + the .srt into <out-dir>. Needs `playwright` installed.
import { execSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const { chromium } = createRequire(import.meta.url)('playwright')
const [url, audio, modelText, outDir, stopAt, resume] = process.argv.slice(2)
mkdirSync(outDir, { recursive: true })

// Whole-browser memory (all Chromium processes), sampled from outside.
let peakMB = 0
const memSamples = []
const sampleMem = () => {
  const kb = execSync("ps -eo rss,comm | awk '/chrom|headless/ {s+=$1} END {print s+0}'").toString()
  const mb = Math.round(Number(kb) / 1024)
  peakMB = Math.max(peakMB, mb)
  return mb
}
const memTimer = setInterval(sampleMem, 1000)

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 900, height: 1400 } })
const errors = []
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 500))
})
page.on('pageerror', (e) => errors.push(String(e).slice(0, 500)))

await page.goto(url)
const t0 = Date.now()
const radio = page.getByRole('radio', { name: new RegExp(modelText) }).first()
// The picker may be collapsed behind a "change model" button.
if (!(await radio.isVisible())) await page.getByRole('button', { name: /เปลี่ยนโมเดล/ }).click()
await radio.click()
await page.getByRole('button', { name: 'แปลงเป็นข้อความ' }).waitFor()
await page.locator('input[type=file]').setInputFiles(audio)
const convert = page.getByRole('button', { name: 'แปลงเป็นข้อความ' })
await page.waitForFunction(() => {
  const b = [...document.querySelectorAll('button')].find((x) => x.textContent?.includes('แปลงเป็นข้อความ'))
  return b && !b.disabled
}, null, { timeout: 15 * 60_000 })
const modelMs = Date.now() - t0
await page.waitForTimeout(1500) // let the duration probe fill in
await page.screenshot({ path: `${outDir}/1-picked.png`, fullPage: true })

const t1 = Date.now()
await convert.click()
const progress = page.locator('[role=progressbar][aria-label="กำลังแปลงเสียง"]')
const timeline = []
let shot = 2

/** Poll until the run ends; optionally press stop once at `stopFrac`. */
async function waitDone(stopFrac) {
  let shotMid = false
  let stopped = false
  let lastLog = 0
  await page.waitForTimeout(1500)
  for (;;) {
    if (await page.getByRole('button', { name: /ดาวน์โหลด .txt/ }).isVisible()) return
    if (await page.locator('[role=alert]').isVisible()) return
    const pct = Number((await progress.getAttribute('aria-valuenow').catch(() => null)) ?? 0)
    if (Date.now() - lastLog > 30_000) {
      lastLog = Date.now()
      const label = await page.locator('.progress-label').textContent().catch(() => '')
      timeline.push({ s: Math.round((Date.now() - t1) / 1000), pct, memMB: sampleMem(), label: label?.replace(/\s+/g, ' ').trim() })
      console.error(JSON.stringify(timeline.at(-1)))
    }
    if (!shotMid && pct >= 20) {
      shotMid = true
      await page.screenshot({ path: `${outDir}/${shot++}-running.png`, fullPage: true })
    }
    if (stopFrac && !stopped && pct >= Number(stopFrac) * 100) {
      stopped = true
      await page.getByRole('button', { name: /หยุดและเก็บส่วนที่ถอดแล้ว/ }).click()
    }
    await page.waitForTimeout(1000)
  }
}

await waitDone(stopAt)
let stoppedSummary = null
if (stopAt && resume) {
  await page.screenshot({ path: `${outDir}/${shot++}-stopped.png`, fullPage: true })
  const srtBtn = page.getByRole('button', { name: /ซับไตเติล .srt/ })
  stoppedSummary = {
    srtEnabled: await srtBtn.isEnabled(),
    metrics: (await page.locator('.metrics').textContent())?.replace(/\s+/g, ' ').trim(),
    resumeBar: (await page.locator('.resume-bar').textContent())?.replace(/\s+/g, ' ').trim(),
  }
  if (stoppedSummary.srtEnabled) {
    const [dl] = await Promise.all([page.waitForEvent('download'), srtBtn.click()])
    await dl.saveAs(`${outDir}/stopped.srt`)
    stoppedSummary.cues = (readFileSync(`${outDir}/stopped.srt`, 'utf8').match(/-->/g) ?? []).length
  }
  console.error(JSON.stringify({ stoppedSummary }))
  await page.getByRole('button', { name: /ทำต่อจาก/ }).click()
  await waitDone(null)
}
const runMs = Date.now() - t1
await page.screenshot({ path: `${outDir}/${shot++}-done.png`, fullPage: true })

const alert = await page.locator('[role=alert]').textContent().catch(() => null)
let srt = ''
if (!alert) {
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ซับไตเติล .srt/ }).click()])
  await dl.saveAs(`${outDir}/transcript.srt`)
  srt = readFileSync(`${outDir}/transcript.srt`, 'utf8')
}
const metrics = await page.locator('.metrics').textContent().catch(() => '')
clearInterval(memTimer)
await browser.close()

const times = [...srt.matchAll(/(\d\d):(\d\d):(\d\d),(\d{3}) -->/g)].map((m) => +m[1] * 3600 + +m[2] * 60 + +m[3] + +m[4] / 1000)
const monotonic = times.every((t, i) => i === 0 || t >= times[i - 1] - 0.5)
const summary = {
  alert,
  modelMs,
  runMs,
  peakMB,
  cues: times.length,
  firstCue: times[0],
  lastCue: times.at(-1),
  monotonic,
  stoppedSummary,
  metrics: metrics?.replace(/\s+/g, ' ').trim(),
  sample: srt.split('\n').slice(0, 12).join(' | '),
  errors: errors.slice(0, 5),
  timeline,
}
console.log(JSON.stringify(summary, null, 2))
if (alert || !times.length || !monotonic) process.exit(1)
