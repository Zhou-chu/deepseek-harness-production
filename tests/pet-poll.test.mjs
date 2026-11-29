import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../modules/profile/@linxin666/dsh-pet/overlay/lib/client.js', import.meta.url), 'utf8')
const code = source.slice(source.indexOf('function createPetPoll('), source.indexOf('// end managed pet poll'))
const createPetPoll = vm.runInNewContext('(' + code.trim() + ')')
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => {resolve=a; reject=b}); return {promise,resolve,reject} }
const tick = () => new Promise(resolve => setImmediate(resolve))
function fixture() {
  let current = 'a', visible = true
  const pets=[], states=[], snapshots=[], errors=[]
  const poll = createPetPoll({
    pets: () => { const d=deferred(); pets.push(d); return d.promise },
    state: id => { const d=deferred(); states.push({id,...d}); return d.promise },
    currentSessionId: () => current, visible: () => visible,
    setPets: value => snapshots.push(value), setSnapshot: value => snapshots.push(value),
    setError: () => errors.push(true)
  })
  return { poll, pets, states, snapshots, errors, select: id => { current=id }, hide: () => {visible=false} }
}
test('polling coalesces pending registry and state calls and refreshes only the newest session', async () => {
  const f=fixture()
  f.poll.refresh()
  for(let i=0;i<50;i++) f.poll.refresh()
  assert.equal(f.pets.length,1); assert.equal(f.states.length,1)
  f.select('b'); f.poll.refresh(); f.select('c'); f.poll.refresh()
  f.pets[0].resolve('pets'); f.states[0].resolve('stale'); await tick()
  assert.deepEqual(f.snapshots,['pets']); assert.equal(f.states.length,2); assert.equal(f.states[1].id,'c')
  f.states[1].resolve('fresh'); await tick()
  assert.deepEqual(f.snapshots,['pets','fresh'])
  f.poll.refresh(); assert.equal(f.pets.length,1); assert.equal(f.states.length,3)
  f.poll.dispose(); f.states[2].resolve('disposed'); await tick()
  assert.deepEqual(f.snapshots,['pets','fresh']); f.poll.refresh(); assert.equal(f.states.length,3)
})
test('failed loads retry normally and hidden client does not start requests', async () => {
  const f=fixture(); f.poll.refresh(); f.pets[0].reject(Error()); f.states[0].reject(Error()); await tick()
  assert.equal(f.errors.length,1)
  f.poll.refresh(); assert.equal(f.pets.length,2); assert.equal(f.states.length,2)
  f.hide(); f.select('b'); f.states[1].resolve('old'); f.pets[1].resolve('registry'); await tick()
  f.poll.refresh(); assert.equal(f.states.length,2)
})
