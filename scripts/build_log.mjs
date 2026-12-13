#!/usr/bin/env node
// Build the personal DSH activity log from the PostgreSQL memory store.
// Only entries listed in entry_public are published; every title/body is sanitized.
import { readFileSync, readdirSync, writeFileSync, renameSync, existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const ROOT = dirname(fileURLToPath(import.meta.url)) + '/..'
const DATA_DIR = join(ROOT, 'data')
const INDEX_FILE = join(ROOT, 'index.json')
const SCHEMA_VERSION = 1
const GENERATOR = 'build_log.mjs 1.0.0'
const SH = 'Asia/Shanghai'
const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

const require = createRequire(join(ROOT, '..', 'dsh_plugins', 'dsh-sql', 'vendor', 'package.json'))
const { Client } = require('pg')

function arg(name, fallback = null) {
  const i = process.argv.indexOf('--' + name)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
const flags = new Set(process.argv.slice(2).filter((x) => x.startsWith('--')))

function shanghaiDate(offsetDays = 0) {
  const now = new Date(Date.now() + offsetDays * 86400000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: SH, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
}

function weekday(date) {
  const d = new Date(date + 'T00:00:00+08:00')
  return WEEKDAYS[(d.getUTCDay() + 6) % 7]
}

function sanitize(text) {
  let s = String(text ?? '')
  const rules = [
    [/(?<![\w+.\-])([A-Za-z]):[\\/][^\s`'"()<>|，。；：]*/g, (m) => m.replaceAll('/', '\\')],
    [/[A-Za-z]:\\Projects\\Deepseek_Harness_Workspace/gi, '〈工作区〉'],
    [/[A-Za-z]:\\Projects\\DSH_Normal_Workspace/gi, '〈第二工作区〉'],
    [/[A-Za-z]:\\Projects\\/gi, '〈项目目录〉/'],
    [/[A-Za-z]:\\work\\projects\\/gi, '〈项目目录〉/'],
    [/[A-Za-z]:\\work\\/gi, '〈工作目录〉/'],
    [/[A-Za-z]:\\Deepseek_Harness_Temp/gi, '〈临时目录〉'],
    [/[A-Za-z]:\\Temp(?=[\\\s`'"]|$)/gi, '〈临时目录〉'],
    [/[A-Za-z]:\\Users\\[^\\\s`'"]+/gi, '〈用户目录〉'],
    [/[A-Za-z]:\\Apps\\/gi, '〈安装目录〉/'],
    [/[A-Za-z]:\\Program Files(?: \(x86\))?\\/gi, '〈安装目录〉/'],
    [/[A-Za-z]:\\Windows\\/gi, '〈系统目录〉/'],
    [/[A-Za-z]:\\[^\s`'"()<>|，。；：]*/g, '〈本机路径〉'],
    [/~[/\\]/g, '〈用户目录〉/'],
    [/\b(?:192\.168|10|172\.(?:1[6-9]|2[0-9]|3[01]))\.\d+\.\d+\b/g, '〈内网地址〉'],
    [/\bAdministrator(?:-Local)?\b/gi, '〈用户〉'],
    [/\bDESKTOP-[A-Z0-9]+\b/gi, '〈主机名〉'],
  ]
  for (const [re, rep] of rules) s = s.replace(re, rep)
  s = s.replace(/(〈[^〉]+〉)\\/g, '$1/')
  return s
}

function cleanTitle(title, body) {
  const strip = (s) => sanitize(s).replace(/\*+/g, '').replace(/\u0060/g, '').replace(/\s+/g, ' ').trim()
  let t = strip(title || '')
  if (!t && body) {
    t = strip(body).split(/[。\n]/)[0].trim()
    if (t.length > 48) {
      const cut = t.slice(0, 48)
      const m = cut.match(/^[\s\S]*[，、；：]/)
      t = (m ? m[0] : cut).replace(/[，、；：\s]+$/, '') + '…'
    }
  }
  return (t || '未命名记录').slice(0, 60)
}

function projectName(sectionKey, groupLabel) {
  if (groupLabel) return sanitize(groupLabel)
  return { 'SEC:03': '决策', 'SEC:04': '待办' }[sectionKey] || sectionKey
}

function summarize(body) {
  const plain = String(body || '').replace(/\*\*/g, '').replace(/\u0060/g, '').replace(/\s+/g, ' ').trim()
  if (!plain) return ''
  const first = plain.split(/(?<=[。！？])/)[0].trim()
  let s = first
  if (s.length > 120) {
    const cut = s.slice(0, 120)
    const m = cut.match(/^[\s\S]*[，、；：]/)
    s = (m ? m[0] : cut).replace(/[，、；：\s]+$/, '') + '…'
  } else if (plain.length > first.length) {
    s += '…'
  }
  return s
}

async function connect() {
  const cred = readFileSync(join(homedir(), '.dsh', '.credentials.yaml'), 'utf8')
  const password = cred.match(/^\s{2}DSH_MEMORY_PG_PASSWORD:\s*'([^']+)'/m)?.[1]
  if (!password) throw new Error('DSH_MEMORY_PG_PASSWORD not found')
  const client = new Client({ host: '127.0.0.1', port: 5434, user: 'dsh_memory', password, database: 'dsh_memory' })
  await client.connect()
  return client
}

async function fetchDay(client, date) {
  const rows = (await client.query(`
    SELECT e.id, e.date, e.section_key, e.group_label, e.title, e.body, e.content, e.sort_order
      FROM entries e JOIN entry_public p ON p.entry_id = e.id
     WHERE e.status = 'active' AND e.date = $1
     ORDER BY e.sort_order
  `, [date])).rows
  if (!rows.length) return []
  const ids = rows.map((r) => r.id)
  const tags = new Map()
  for (const r of (await client.query('SELECT entry_id, tag FROM entry_tags WHERE entry_id = ANY($1) ORDER BY tag', [ids])).rows) {
    if (!tags.has(r.entry_id)) tags.set(r.entry_id, [])
    tags.get(r.entry_id).push(r.tag)
  }
  return rows.map((r) => {
    const body = sanitize(r.body || r.content || '').trim()
    const title = cleanTitle(r.title, r.title ? '' : body)
    let summary = summarize(body)
    const titleKey = title.replace(/…$/, '').replace(/\s+/g, '').slice(0, 18)
    if (titleKey && summary.replace(/\s+/g, '').startsWith(titleKey)) {
      const idx = summary.search(/[：:。]/)
      if (idx > 0 && idx < 90) summary = summary.slice(idx + 1).trim()
    }
    summary = summary.replace(/^20\d{2}-\d{2}-\d{2}\s*/, '').trim()
    if (summary.length < 10) summary = summarize(body)
    return {
      id: r.id,
      title,
      project: projectName(r.section_key, r.group_label),
      section: r.section_key,
      body,
      summary,
      tags: tags.get(r.id) || [],
    }
  })
}

async function fetchDays(client) {
  const rows = (await client.query(`
    SELECT e.date, count(*)::int AS entries,
           count(DISTINCT COALESCE(e.group_label, e.section_key))::int AS projects
      FROM entries e JOIN entry_public p ON p.entry_id = e.id
     WHERE e.status = 'active'
     GROUP BY e.date ORDER BY e.date DESC
  `)).rows
  return rows
}

function dayPayload(date, entries) {
  return {
    schemaVersion: SCHEMA_VERSION,
    generator: GENERATOR,
    date,
    weekday: weekday(date),
    entries,
  }
}

function writeJson(path, obj) {
  const text = JSON.stringify(obj, null, 2) + '\n'
  const tmp = path + '.tmp'
  writeFileSync(tmp, text, 'utf8')
  renameSync(tmp, path)
}

async function build() {
  mkdirSync(DATA_DIR, { recursive: true })
  const client = await connect()
  try {
    const targetDate = arg('date', shanghaiDate(-1))
    const all = flags.has('--all')
    const days = await fetchDays(client)
    if (!days.length) throw new Error('entry_public has no active entries')

    const dates = all ? days.map((d) => d.date) : [targetDate]
    let written = 0
    for (const date of dates) {
      const entries = await fetchDay(client, date)
      if (!entries.length) {
        console.log('skip ' + date + ': no public entries')
        continue
      }
      writeJson(join(DATA_DIR, date + '.json'), dayPayload(date, entries))
      written += 1
      console.log('wrote data/' + date + '.json (' + entries.length + ' entries)')
    }

    const latest = days[0]
    const index = {
      schemaVersion: SCHEMA_VERSION,
      generator: GENERATOR,
      updated: new Date().toLocaleString('sv-SE', { timeZone: SH }).replace(' ', 'T') + '+08:00',
      latest: { date: latest.date, entries: latest.entries },
      days: days.map((d) => ({
        date: d.date,
        weekday: weekday(d.date),
        entries: d.entries,
        projects: d.projects,
        file: 'data/' + d.date + '.json',
      })),
    }
    writeJson(INDEX_FILE, index)
    console.log('wrote index.json (' + days.length + ' days, ' + written + ' day files)')
  } finally {
    await client.end()
  }
}

async function check() {
  const client = await connect()
  try {
    const days = await fetchDays(client)
    let bad = 0
    for (const d of days) {
      const file = join(DATA_DIR, d.date + '.json')
      if (!existsSync(file)) { console.log('MISSING data/' + d.date + '.json'); bad += 1; continue }
      const disk = JSON.parse(readFileSync(file, 'utf8'))
      const entries = await fetchDay(client, d.date)
      if (JSON.stringify(disk.entries) !== JSON.stringify(entries)) { console.log('DIFF data/' + d.date + '.json'); bad += 1 }
    }
    const index = JSON.parse(readFileSync(INDEX_FILE, 'utf8'))
    if (index.days.length !== days.length) { console.log('DIFF index.json days'); bad += 1 }
    console.log(bad ? bad + ' problem(s)' : 'log is up to date');
    return bad ? 1 : 0
  } finally { await client.end() }
}

function selfTest() {
  if (sanitize('D:\\Projects\\Deepseek_Harness_Workspace\\x') !== '〈工作区〉/x') throw new Error('sanitize workspace')
  if (sanitize('C:\\Users\\foo\\.dsh') !== '〈用户目录〉/.dsh') throw new Error('sanitize user')
  if (!sanitize('192.168.0.5').includes('内网')) throw new Error('sanitize ip')
  if (cleanTitle('', '第一句。第二句') !== '第一句') throw new Error('derive title')
  console.log('log builder self-test ok')
}

const main = async () => {
  if (flags.has('--self-test')) return selfTest()
  if (flags.has('--check')) process.exitCode = await check()
  else await build()
}
main().catch((error) => { console.error(error.message); process.exitCode = 1 })
