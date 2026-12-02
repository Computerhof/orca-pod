import { assert, test } from 'orca/testing'
import { modelFor, placeFor, withModel } from './launch'

test('tidying up takes the mid-size model where the agent has a stable name for it', () => {
  assert.equal(modelFor('claude', 'auto'), 'sonnet')
  assert.equal(modelFor('Claude', undefined), 'sonnet')
  // Another agent keeps its own default: a foreign model id would stop it from starting.
  assert.equal(modelFor('codex', 'auto'), null)
  assert.equal(modelFor('claude', 'default'), null)
  assert.equal(modelFor('codex', ' gpt-x-mini '), 'gpt-x-mini')
  assert.equal(modelFor('pi', 'provider/model:1'), 'provider/model:1')
})

test('what is not plainly a model id never reaches the command line', () => {
  assert.equal(modelFor('claude', 'sonnet; rm -rf ~'), null)
  assert.equal(modelFor('claude', 'a && b'), null)
  assert.equal(modelFor('claude', '$(whoami)'), null)
  assert.equal(modelFor('claude', '--dangerous'), null)
  assert.equal(modelFor('claude', '"x"'), null)
})

test('the model is added to the command, or replaces the one that is there', () => {
  assert.equal(withModel('claude', 'sonnet'), 'claude --model sonnet')
  assert.equal(withModel('claude --model opus --verbose', 'sonnet'), 'claude --model sonnet --verbose')
  assert.equal(withModel('claude --model=opus', 'sonnet'), 'claude --model sonnet')
  assert.equal(withModel('claude --verbose', null), 'claude --verbose')
})

test('the tidy-up agent runs where it was told, else in a plain folder, not in your project', () => {
  const places = [
    { id: 'w1', kind: 'worktree', name: 'shop' },
    { id: 'f1', kind: 'folder', name: 'Scratch' },
    { id: 'w2', kind: 'worktree', name: 'blog' }
  ]
  assert.equal(placeFor(places, 'BLOG', 'w1'), 'w2')
  assert.equal(placeFor(places, '', 'w1'), 'f1')
  assert.equal(placeFor(places, 'gone', 'w1'), 'f1')
  const projects = places.filter((place) => place.kind !== 'folder')
  assert.equal(placeFor(projects, '', 'w2'), 'w2')
  assert.equal(placeFor(projects, '', null), 'w1')
  assert.equal(placeFor([], '', null), null)
})
