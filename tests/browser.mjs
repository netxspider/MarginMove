import { chromium } from 'playwright'
import { readFile } from 'node:fs/promises'
import { strict as assert } from 'node:assert'
import { read } from '../src/engine.ts'
const browser = await chromium.launch()
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({ viewport: { width, height: 844 } })
    const click = (name) =>
      page.getByRole('button', { name, exact: true }).click()
    await page.goto(process.env.APP_URL || 'http://127.0.0.1:4173/')
    await click('Try a sample')
    await page.getByRole('button', { name: 'Needs review 2' }).waitFor()
    await click('Select on page')
    await click('20')
    await click('minutes')
    await click('Use selection')
    await click('Accept match')
    await page.getByText('not', { exact: true }).waitFor()
    await click('Skip')
    await click('Export')
    await page.getByText('8 of 9 annotations', { exact: true }).waitFor()
    const saving = page.waitForEvent('download')
    await click('Download PDF')
    const out = read(await readFile(await (await saving).path()), true)
    assert.equal(out.marks.length, 8)
    assert.equal(
      out.marks.find((m) => m.note === 'Set a timer for each stop.')?.source
        .quote,
      '20 minutes',
    )
    await page.close()
    console.log('Passed at', width)
  }
} finally {
  await browser.close()
}
