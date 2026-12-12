// Read the Thai ASR leaderboard the way a person does: flip the page's own switches, then print the table.
// Usage: node leaderboard.mjs [switch-label-regex ...]   e.g. node leaderboard.mjs Offline Isan
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1600, height: 2000 } })
await page.goto('https://thai-asr-leaderboard.visai.ai/', { waitUntil: 'networkidle' })
const controls = await page.$$eval('button, label, [role=switch], [role=tab], input', (els) =>
  els.map((e) => `${e.tagName} role=${e.getAttribute('role')} aria-pressed=${e.getAttribute('aria-pressed')} aria-checked=${e.getAttribute('aria-checked')} :: ${(e.textContent || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 80)}`),
)
console.log('== controls\n' + controls.join('\n'))
for (const label of process.argv.slice(2)) {
  const el = page.getByText(new RegExp(label, 'i')).first()
  console.log(`== click ${label}: ${await el.textContent()}`)
  await el.click()
  await page.waitForTimeout(800)
}
const rows = await page.$$eval('table tr', (trs) => trs.map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')))
console.log('== table\n' + rows.join('\n'))
await browser.close()
