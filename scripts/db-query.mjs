#!/usr/bin/env node
// Queries the project's D1 database from the command line, for people and for
// coding agents.
//
//   npm run db:query -- "SELECT id, title FROM articles LIMIT 5"     local database
//   npm run db:query -- --remote "SELECT count(*) AS n FROM articles" production, read-only
//   npm run db:query -- --file query.sql                             SQL from a file
//   npm run db:query -- --json "SELECT ..."                          raw JSON rows
//   npm run db:query -- --remote --write "UPDATE ..."                production, writes allowed
//
// Local is the default. With --remote, anything that is not a read is refused
// unless --write is passed: D1 has no read-only users, so this script is the
// guard. The database name is the script's first argument, set in package.json.

import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { isReadOnly } from './db-guard.mjs'

const [db, ...args] = process.argv.slice(2)
const flags = new Set(args.filter((a) => a.startsWith('--')))
const rest = args.filter((a) => !a.startsWith('--'))
const remote = flags.has('--remote')
const write = flags.has('--write')
const json = flags.has('--json')
const file = flags.has('--file') ? rest.shift() : null
const sql = file ? readFileSync(file, 'utf8') : rest.join(' ')

const fail = (msg) => {
  console.error(msg)
  process.exit(1)
}

if (!db) fail('Missing database name: run it through npm run db:query.')
if (!sql.trim()) fail('Usage: npm run db:query -- [--remote] [--write] [--json] "SQL" | --file path.sql')
if (remote && !write && !isReadOnly(sql)) {
  fail('Refused: this is not a read, and --remote targets production. Add --write if you mean it.')
}
if (remote && write) console.error(`Writing to the PRODUCTION database "${db}".`)

const cmd = ['wrangler', 'd1', 'execute', db, remote ? '--remote' : '--local', '--json']
cmd.push(...(file ? ['--file', file] : ['--command', sql]))

const run = spawnSync('npx', cmd, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
if (run.error) fail(run.error.message)

let out
try {
  out = JSON.parse(run.stdout)
} catch {
  process.stderr.write(run.stderr || '')
  process.stdout.write(run.stdout || '')
  process.exit(run.status || 1)
}

if (json) {
  console.log(JSON.stringify(out.map((r) => r.results ?? []), null, 2))
} else {
  for (const r of out) {
    const rows = r.results ?? []
    if (rows.length) console.table(rows)
    else console.log(`(no rows${r.meta?.changes ? `, ${r.meta.changes} changed` : ''})`)
  }
}
process.exit(run.status ?? 0)
