// Read the Thai ASR leaderboard the way a person does: flip the page's own controls, then print its tables.
// Usage: node leaderboard.mjs "button:Open weights" "button:Offline" "switch:Isan"
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1600, height: 2000 } })
await page.goto('https://thai-asr-leaderboard.visai.ai/', { waitUntil: 'networkidle' })

// Switches have no text of their own: show the text around them.
const switches = await page.$$eval('[role=switch]', (els) =>
  els.map((e) => (e.closest('label')?.textContent || e.parentElement?.parentElement?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 160) + ` checked=${e.checked}`),
)
console.log('== switches\n' + switches.join('\n'))

for (const action of process.argv.slice(2)) {
  const [kind, text] = action.split(':')
  const re = new RegExp(text, 'i')
  if (kind === 'switch') {
    const i = switches.findIndex((s) => re.test(s))
    await page.locator('[role=switch]').nth(i).click({ force: true })
  } else {
    await page.getByRole('button', { name: re }).first().click()
  }
  console.log(`== did ${action}`)
  await page.waitForTimeout(800)
}
const more = page.getByRole('button', { name: /Show all/ }).first()
if (await more.isVisible()) await more.click()
await page.waitForTimeout(500)
const tables = await page.$$eval('table', (ts) =>
  ts.map((t) => [...t.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join(' | ')).join('\n')),
)
tables.forEach((t, i) => console.log(`== table ${i}\n${t}`))
await browser.close()
