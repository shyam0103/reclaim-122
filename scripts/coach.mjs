import { writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const styles = ['gentle','balanced','direct']
const cases = ['reset','win','rest','start','partial','return']
const prompt = `Write one encouraging sentence per situation for a habit tracker.
Return only a JSON object keyed by gentle, balanced, direct.
Each contains exactly these string fields: reset (after setback), win (celebrate),
rest (excused day, no pressure), start (first step), partial (appreciate effort),
return (welcome back after a gap). Keep each under 110 characters, plain English,
no numbers, facts, names, guilt, medical advice, or links. Be kind in all styles.`

export async function generate(key, request = fetch, model = 'gemma-4-26b-a4b-it') {
  if (!key) throw Error('Set GEMMA_API_KEY locally for a project with billing disabled.')
  if (!['gemma-4-26b-a4b-it','gemma-4-31b-it'].includes(model)) throw Error('Unsupported Gemma model')
  const response = await request('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent', {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(180000),
    headers:{'Content-Type':'application/json','x-goog-api-key':key},
    body:JSON.stringify({contents:[{parts:[{text:prompt}]}]})
  })
  if (!response.ok) throw Error('Gemma request failed (' + response.status + '). No retry.')
  const parts = (await response.json()).candidates?.[0]?.content?.parts ?? []
  const text = parts.filter(p => !p.thought).map(p => p.text).join('').trim()
  const raw = JSON.parse(text.replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''))
  const result = {}
  for (const style of styles) {
    result[style] = {}
    for (const item of cases) {
      const line = raw?.[style]?.[item]
      if (typeof line !== 'string' || line.trim().length < 5 || line.length > 140 ||
          /[<>\r\n\d]|https?:|www\./i.test(line)) throw Error('Invalid coaching text')
      result[style][item] = line.trim()
    }
  }
  return result
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const messages = await generate(process.env.GEMMA_API_KEY, fetch, process.argv.includes('--31b') ? 'gemma-4-31b-it' : undefined)
    await writeFile('coach-candidate.json',JSON.stringify(messages,null,2)+'\n')
    console.log('Review coach-candidate.json before replacing src/lib/coachMessages.json.')
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid Gemma response' : error.message)
    process.exitCode = 1
  }
}
