import { assert, test } from 'orca/testing'
import { agentFor, launchArgs, modelFor, placeFor, selectorFor } from './launch'

test('tidying up takes the mid-size model where the agent has a stable name for it', () => {
  assert.equal(modelFor('claude', 'auto'), 'sonnet')
  assert.equal(modelFor('Claude', undefined), 'sonnet')
  // Another agent keeps its own default: a foreign model id would stop it from starting.
  assert.equal(modelFor('codex', 'auto'), null)
  assert.equal(modelFor('claude', 'default'), null)
  assert.equal(modelFor('codex', ' gpt-x-mini '), 'gpt-x-mini')
  assert.equal(modelFor('pi', 'provider/model:1'), 'provider/model:1')
})

test('what is not plainly an id never reaches the command line', () => {
  assert.equal(modelFor('claude', 'sonnet; rm -rf ~'), null)
  assert.equal(modelFor('claude', 'a && b'), null)
  assert.equal(modelFor('claude', '$(whoami)'), null)
  assert.equal(modelFor('claude', '--dangerous'), null)
  assert.equal(agentFor('claude --x'), null)
  assert.equal(agentFor('--help'), null)
  assert.equal(agentFor(''), 'claude')
  assert.equal(agentFor(' codex '), 'codex')
})

const places = [
  { id: 'r1::C:/shop', kind: 'worktree', name: 'shop', path: 'C:/shop' },
  { id: 'folder:b1', kind: 'folder', name: 'Tudi', path: 'C:/bots/tudi' },
  { id: 'folder:b2', kind: 'folder', name: 'Putzerfisch', path: 'C:/bots/fish' },
  { id: 'r2::C:/blog', kind: 'worktree', name: 'blog', path: 'C:/blog' }
]

test('the tidy-up agent runs where it was told, else in the home of the fish', () => {
  assert.equal(placeFor(places, 'BLOG', 'r1::C:/shop')?.name, 'blog')
  assert.equal(placeFor(places, '', 'r1::C:/shop')?.name, 'Putzerfisch')
  assert.equal(placeFor(places, 'gone', 'r1::C:/shop')?.name, 'Putzerfisch')
  // Somebody else's bot folder is not the fish's home: then the focused workspace it is.
  const homeless = places.filter((place) => place.name !== 'Putzerfisch')
  assert.equal(placeFor(homeless, '', 'r2::C:/blog')?.name, 'blog')
  assert.equal(placeFor(homeless, '', null)?.name, 'shop')
  assert.equal(placeFor([], '', null), null)
})

test('the launch is a chat with the model named, in words Orca understands', () => {
  assert.equal(selectorFor(places[2]!), 'folder:b2')
  assert.equal(selectorFor(places[0]!), 'path:C:/shop')
  assert.equal(selectorFor({ id: 'x', kind: 'worktree', name: 'x' }), 'id:x')
  assert.deepEqual(
    launchArgs({ agent: 'claude', model: 'sonnet', place: places[2]!, prompt: 'Tidy\n  up.' }),
    [
      'agent',
      'launch',
      '--agent',
      'claude',
      '--surface',
      'chat',
      '--model',
      'sonnet',
      '--worktree',
      'folder:b2',
      '--prompt',
      'Tidy up.',
      '--json'
    ]
  )
  const plain = launchArgs({ agent: 'codex', model: null, place: places[0]!, prompt: 'x' })
  assert.equal(plain.includes('--model'), false)
})
