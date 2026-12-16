import { assert, test } from 'orca/testing'
import type { Agent, Summary } from './core/types'
import {
  cardOf,
  bytes,
  cleanerCard,
  dayText,
  findingText,
  langOf,
  nameOf,
  since,
  stateTone,
  statusBarText,
  statusBarTone,
  summaryParts
} from './i18n'

const none: Summary = {
  total: 0,
  working: 0,
  blocked: 0,
  succeeded: 0,
  failed: 0,
  ended: 0,
  workspaces: 0
}

test('German speakers get German, everyone else English', () => {
  assert.equal(langOf('de-DE'), 'de')
  assert.equal(langOf('DE'), 'de')
  assert.equal(langOf('fr'), 'en')
  assert.equal(langOf(null), 'en')
})

test('the line under the tank names only what is there', () => {
  const summary = { ...none, total: 4, working: 1, blocked: 1, ended: 2 }
  assert.deepEqual(
    summaryParts(summary, 'de').map((p) => p.text),
    ['4 Orcas', '1 jagt', '1 wartet auf dich', '2 ruhen']
  )
  assert.equal(summaryParts(summary, 'de')[2]?.tone, 'blocked')
  assert.deepEqual(summaryParts(none, 'en'), [{ text: 'No orca in sight', tone: 'plain' }])
})

test('the status bar puts who needs you first and turns amber', () => {
  const summary = { ...none, total: 5, working: 4, blocked: 1 }
  assert.equal(statusBarText(summary, 'de'), '1 wartet auf dich · 4 jagen')
  assert.equal(statusBarTone(summary), 'warning')
  assert.equal(statusBarText({ ...none, total: 2, ended: 2 }, 'en'), '2 orcas')
  assert.equal(statusBarTone(none), 'neutral')
  assert.equal(statusBarText(none, 'de'), 'Pod')
})

test('a name tag falls back from title to workspace to Orca', () => {
  assert.equal(nameOf({ title: ' api-tests ', workspaceName: 'shop' }), 'api-tests')
  assert.equal(nameOf({ title: '', workspaceName: 'shop' }), 'shop')
  assert.equal(nameOf({ title: null, workspaceName: null }), 'Orca')
})

test('time in a state reads in minutes, then hours', () => {
  assert.equal(since(0, 30_000), '<1 m')
  assert.equal(since(0, 8 * 60_000), '8 m')
  assert.equal(since(0, 125 * 60_000), '2 h')
  assert.equal(since(0, 47 * 3_600_000), '47 h')
  assert.equal(since(0, 75 * 3_600_000), '3 d')
  assert.equal(since(100, 0), '<1 m')
})

test('a finished agent reads by how it ended', () => {
  assert.equal(stateTone({ state: 'working', outcome: null }), 'working')
  assert.equal(stateTone({ state: 'done', outcome: 'success' }), 'success')
  assert.equal(stateTone({ state: 'done', outcome: 'failure' }), 'failure')
  assert.equal(stateTone({ state: 'done', outcome: 'cancellation' }), 'ended')
})

test('the card over an orca says who, where, how and how to get there', () => {
  const agent: Agent = {
    key: 't:1',
    workspaceId: 'w',
    workspaceName: 'shop',
    title: 'api-tests',
    kind: 'claude',
    state: 'working',
    outcome: null,
    stateStartedAt: 0,
    sessionId: null
  }
  assert.equal(
    cardOf(agent, 8 * 60_000, 'de'),
    'api-tests\nshop\nClaude · jagt · 8 m\nDoppelklick: zum Agenten'
  )
  // No title: the workspace is the name and is not said twice. A question is one click away.
  assert.equal(
    cardOf({ ...agent, title: null, state: 'waiting', helper: true }, 0, 'en'),
    'shop\nClaude · asks you · helper · <1 m\nClick: go to the agent'
  )
})

test('the cleaner fish says what it found in a sentence', () => {
  const who = { title: 'api-tests', workspaceName: 'shop' }
  const finding = { id: 'x', kind: 'forgotten' as const, key: 't:1', since: 0 }
  assert.equal(
    findingText(finding, who, 2 * 3_600_000, 'de'),
    'api-tests wartet seit 2 h auf dich'
  )
  assert.equal(
    findingText({ ...finding, kind: 'stale' }, undefined, 72 * 3_600_000, 'en'),
    'Orca finished 3 d ago and is still open'
  )
  const GB = 1024 ** 3
  const disk = { id: 'd', kind: 'disk' as const, key: null, since: 0, free: 7.4 * GB, total: 931 * GB }
  assert.equal(findingText(disk, undefined, 0, 'de'), 'Platte fast voll: 7,4 GB von 931,0 GB frei')
  assert.equal(bytes(2 * GB, 'en'), '2.0 GB')
  const dormant = { id: 'w', kind: 'dormant' as const, key: null, since: 0, count: 7, names: ['a', 'b'] }
  assert.equal(
    findingText(dormant, undefined, 90 * 86_400_000, 'de'),
    '7 Workspaces seit über 30 Tagen unberührt, der älteste seit 90 d (a, b …)'
  )
  const old = { id: 'o', kind: 'outdated' as const, key: 't:1', since: 0, runs: '2.1.300', installed: '2.1.346' }
  assert.equal(
    findingText(old, who, 0, 'de'),
    'api-tests läuft noch mit 2.1.300, installiert ist 2.1.346: neu starten'
  )
  assert.equal(dayText({ finished: 12, failed: 1, asked: 3 }, 'de'), 'Heute: 12 fertig · 1 gescheitert · 3 Rückfragen')
  assert.equal(dayText({ finished: 0, failed: 0, asked: 1 }, 'en'), 'Today: 1 question')
  assert.equal(dayText({ finished: 0, failed: 0, asked: 0 }, 'en'), null)
  assert.equal(cleanerCard(0, 'de'), 'Putzerfisch\nAlles sauber.')
  assert.equal(cleanerCard(2, 'en'), 'Cleaner fish\n2 notes')
})
