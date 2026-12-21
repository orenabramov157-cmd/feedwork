import { writeFile } from 'node:fs/promises'
import { chromium } from '/Users/orenabramov/feedwork-teams/node_modules/playwright-core/index.mjs'
import axe from 'axe-core'

const live = 'https://feedworkstudio.com'
const sizes = [[390, 844], [1440, 900]]
const failures = new Map(), rules = new Map(), links = new Map(), shares = new Map()
const metadata = { title: new Map(), description: new Map() }
const brief = error => error.message.split('\n')[0].slice(0, 160)
function add(map, key, value) {
  if (!map.has(key)) map.set(key, new Set())
  map.get(key).add(value)
}
async function pool(items, work) {
  const iterator = items.values()
  await Promise.all(Array.from({length: 6}, async () => {
    for (const item of iterator) await work(item)
  }))
}

// Measure the largest session of shifts, with a 1s gap and 5s window.
function observeShifts() {
  let start, last, sum = 0
  window.siteCLS = 0
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) {
      if (e.hadRecentInput) continue
      if (!sum || e.startTime - last >= 1000 || e.startTime - start >= 5000) {
        start = e.startTime
        sum = 0
      }
      last = e.startTime
      sum += e.value
      window.siteCLS = Math.max(window.siteCLS, sum)
    }
  }).observe({type: 'layout-shift', buffered: true})
}

async function inspect() {
  const issues = []
  const meta = name => document.querySelector(`meta[${name.startsWith('og:') ? 'property' : 'name'}="${name}"]`)?.content.trim()
  const title = document.title.trim(), description = meta('description')
  const count = document.querySelectorAll('h1').length
  if (count !== 1) issues.push('h1 count ' + count)
  if (!document.documentElement.lang.trim()) issues.push('missing lang')
  for (const [name, value, min, max] of [['title', title, 1, 65], ['description', description, 70, 165]]) {
    if (!value) issues.push('missing ' + name)
    else if ([...value].length < min || [...value].length > max) issues.push(name + ' length ' + [...value].length)
  }
  for (const name of ['og:title','og:description','og:image','twitter:card','theme-color'])
    if (!meta(name)) issues.push('missing ' + name)
  for (const script of document.querySelectorAll('script[type="application/ld+json" i]')) {
    try { JSON.parse(script.textContent) } catch { issues.push('invalid JSON-LD') }
  }
  if (document.body.innerText.includes('—')) issues.push('visible em dash')
  const overflow = document.documentElement.scrollWidth - innerWidth
  if (overflow > 0) issues.push('horizontal overflow ' + overflow + 'px')
  if (window.siteCLS > 0.05) issues.push('CLS ' + window.siteCLS.toFixed(5))
  const images = [...document.images]
  for (const img of images) img.loading = 'eager'
  let timer
  await Promise.race([
    Promise.allSettled(images.map(img => img.decode())),
    new Promise(resolve => { timer = setTimeout(resolve, 10000) })
  ])
  clearTimeout(timer)
  for (const img of images) {
    const problems = []
    if (!img.complete || !img.naturalWidth) problems.push('broken')
    if (!img.hasAttribute('alt')) problems.push('missing alt')
    for (const attr of ['width','height'])
      if (!(Number(img.getAttribute(attr)) > 0)) problems.push('missing/invalid ' + attr)
    if (problems.length) issues.push(problems.join(', ') + ' image ' + (img.currentSrc || img.src).slice(0,120))
  }
  return { issues, title, description, og: meta('og:image'), base: document.baseURI,
    canonical: document.querySelector('link[rel~=canonical]')?.getAttribute('href')?.trim(),
    hrefs: [...document.links].map(a => a.getAttribute('href')) }
}

async function accessibility(path) {
  const result = await window.axe.run(document, {
    runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22a','wcag22aa'],
    resultTypes: ['violations'], elementRef: true
  })
  const findings = []
  for (const rule of result.violations) {
    const example = rule.nodes.find(node => {
      if (path !== '/receptionist' || rule.id !== 'color-contrast') return true
      const line = node.element?.closest('#rxFlow li, .rc-ln')
      if (!line) return true
      const word = node.element.closest('.rc-ln .w')
      return [line, word].every(el => !el || Number(getComputedStyle(el).opacity) >= 1)
    })
    if (example) {
      const ratio = example.any[0]?.data?.contrastRatio
      findings.push([rule.id, example.target.join(' ') + (ratio ? ' (' + ratio + ':1)' : '')])
    }
  }
  return findings
}

async function audit(context, base, [path, width, height]) {
  const fail = issue => add(failures, path + ' | ' + issue, width)
  const page = await context.newPage()
  const own = url => [base, live].includes(new URL(url).origin)
  try {
    await page.setViewportSize({width, height})
    await page.addInitScript(observeShifts)
    page.on('pageerror', e => fail('page error ' + brief(e)))
    page.on('requestfailed', r => {
      if (own(r.url())) fail(r.failure().errorText + ' ' + r.url())
    })
    page.on('response', r => {
      if (r.status() >= 400 && own(r.url())) fail('HTTP ' + r.status() + ' ' + r.url())
    })
    const response = await page.goto(base + path, {waitUntil:'load', timeout:45000})
    if (response?.status() !== 200) fail('page status ' + response?.status())
    await page.waitForTimeout(3000)
    const data = await page.evaluate(inspect)
    for (const issue of data.issues) fail(issue)
    for (const [key, map] of Object.entries(metadata)) if (data[key]) add(map, data[key], path)
    if (data.canonical?.replace(/\/$/, '') !== (live + path).replace(/\/$/, ''))
      fail('canonical ' + (data.canonical || 'missing'))
    if (data.og) {
      try { add(shares, new URL(data.og, data.base).href, path) }
      catch { fail('invalid og:image') }
    }
    for (const href of data.hrefs) {
      try {
        const url = new URL(href, data.base)
        url.hash = ''
        if (own(url)) add(links, url.href, path)
      } catch { fail('invalid link ' + href) }
    }
    await page.evaluate(axe.source)
    for (const [id, selector] of await page.evaluate(accessibility, path.replace(/\/$/, ''))) {
      if (!rules.has(id)) rules.set(id, new Map())
      rules.get(id).set(path, selector)
    }
  } catch (e) { fail('check error ' + brief(e)) }
  finally { await page.close() }
}

async function run() {
  const base = new URL(process.argv[2] || live).origin
  const sitemap = await fetch(base + '/sitemap.xml', {signal: AbortSignal.timeout(30000)})
  if (sitemap.status !== 200) throw Error('sitemap HTTP ' + sitemap.status)
  const xml = await sitemap.text()
  const browser = await chromium.launch({channel:'chrome'}).catch(() =>
    chromium.launch({args:['--single-process','--no-zygote']}))
  try {
    const context = await browser.newContext()
    const helper = await context.newPage()
    const paths = await helper.evaluate(xml => {
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      const urls = [...doc.querySelectorAll('urlset > url')]
      if (doc.querySelector('parsererror') || !urls.length) throw Error('invalid or empty sitemap')
      return [...new Set(urls.map(entry => {
        const url = new URL(entry.querySelector('loc').textContent.trim())
        return url.pathname + url.search
      }))]
    }, xml)
    await pool(paths.flatMap(path => sizes.map(size => [path, ...size])), job => audit(context, base, job))
    for (const [key, map] of Object.entries(metadata))
      for (const pages of map.values()) if (pages.size > 1)
        failures.set('duplicate ' + key + ' | ' + [...pages].sort().join(', '), null)
    await pool([...links], async ([url, pages]) => {
      try {
        const response = await fetch(url, {signal: AbortSignal.timeout(20000)})
        await response.body?.cancel()
        if (response.status !== 200) throw Error('HTTP ' + response.status)
      } catch (e) { failures.set('link ' + url + ' | ' + brief(e) + ' from ' + [...pages].sort()[0], null) }
    })
    for (const [url, pages] of shares) {
      const loaded = await helper.evaluate(async url => {
        const img = new Image()
        img.src = url
        return Promise.race([img.decode().then(() => img.naturalWidth > 0, () => false),
          new Promise(resolve => setTimeout(() => resolve(false), 15000))])
      }, url)
      if (!loaded) failures.set('broken og:image ' + url + ' | ' + pages.size + ' pages', null)
    }
  } finally { await browser.close() }
}

try { await run() } catch (e) { failures.set('check incomplete | ' + brief(e), null) }
const lines = [...failures].sort().map(([issue, widths]) =>
  issue + (widths?.size === 1 ? ' [' + [...widths][0] + 'px]' : ''))
for (const [id, pages] of [...rules].sort(([a],[b]) =>
  Number(a === 'color-contrast') - Number(b === 'color-contrast') || a.localeCompare(b))) {
  const [path, selector] = [...pages].sort()[0]
  lines.push((id === 'color-contrast' ? 'Colour contrast' : 'axe') +
    ' | ' + id + ' | ' + pages.size + (pages.size === 1 ? ' page' : ' pages') + ' | ' + path + ' ' + selector)
}
process.exitCode = lines.length ? 1 : 0
lines.push(lines.length ? 'FAIL ' + lines.length : 'PASS')
const report = lines.join('\n') + '\n'
await writeFile(new URL('last-report.txt', import.meta.url), report)
process.stdout.write(report)
