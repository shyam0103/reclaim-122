import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { generate } from './coach.mjs'

test('one generic call, no retry on quota errors, valid output only', async () => {
  const fixture = JSON.parse(readFileSync('src/lib/coachMessages.json','utf8'))
  let calls = 0
  const response = await generate('test-key', async (url, options) => {
    calls++
    assert.match(url,/gemma-4-26b-a4b-it/)
    assert.deepEqual(Object.keys(JSON.parse(options.body)),['contents'])
    assert.ok(!options.body.includes('test-key'))
    return Response.json({candidates:[{content:{parts:[{text:JSON.stringify(fixture)}]}}]})
  })
  assert.deepEqual(response,fixture)
  assert.equal(calls,1)
  await assert.rejects(generate('test',async () => {calls++; return new Response(null,{status:429})}))
  assert.equal(calls,2)
  await assert.rejects(generate('test',async () => Response.json({})))
  await assert.rejects(generate(''))
})
test('31B is opt-in and rejects unrelated models before calling the API', async () => {
  const urls = []
  const send = async url => {urls.push(url); return new Response(null,{status:503})}
  await assert.rejects(generate('key',send,'gemma-4-31b-it'), /503/)
  await assert.rejects(generate('key',send,'other'), /Unsupported/)
  assert.deepEqual(urls,['https://generativelanguage.googleapis.com/v1beta/models/gemma-4-31b-it:generateContent'])
})
