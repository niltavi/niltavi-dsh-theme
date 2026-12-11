// Scripted OpenAI-compatible chat endpoint. It answers the three demo prompts
// with fixed English replies so the README screenshots are reproducible.
import { createServer } from 'node:http'
import { appendFileSync } from 'node:fs'

const PORT = Number(process.env.MOCK_PORT ?? 4599)
const LOG = process.env.MOCK_LOG

const SCRIPTS = [
  {
    match: /^add a reading time/i,
    tool: { pick: /bash|shell|exec/i, args: tool => argsFor(tool, 'cat src/build.js && wc -w posts/*.md') },
    reply: `Both posts are short, so a word count is enough. At about 220 words a minute:

| Post | Words | Reading time |
| --- | ---: | ---: |
| Ridge Loop at First Light | 39 | 1 min |
| Lake Trail After Rain | 32 | 1 min |

I'd add it in \`src/build.js\`, right after the title is parsed:

\`\`\`js
const words = body.trim().split(/\\s+/).length
const minutes = Math.max(1, Math.round(words / 220))
const badge = \`<p class="reading-time">\${minutes} min read</p>\`
writeFileSync(\`dist/\${file.replace('.md', '.html')}\`, \`<h1>\${title}</h1>\\n\${badge}\\n\${body}\`)
\`\`\`

Want me to apply the change and rebuild?`,
  },
  {
    match: /^summari[sz]e/i,
    reply: `Two outings this fortnight, **19.2 km** in total.

- **Ridge Loop** (Nov 28, 11.4 km): frosty start, clear by the second saddle. The pine descent is steeper than the map shows.
- **Lake Trail** (Dec 5, 7.8 km): muddy first stretch, dry gravel along the shore, kingfishers near the old jetty.

Worth noting for next time: the ridge descent and the muddy lake start both call for proper boots.`,
  },
  {
    match: /^the rss feed/i,
    reply: `The feed's \`<link>\` points to \`example.com/trail-journal\`, but the site is published at the root. Change it to:

\`\`\`xml
<link>https://example.com/</link>
\`\`\`

The feed also has no \`<item>\` entries yet, so readers will see an empty channel until the build script writes them.`,
  },
]

function argsFor(tool, command) {
  const props = tool?.function?.parameters?.properties ?? {}
  const key = ['command', 'cmd', 'script', 'code'].find(k => k in props) ?? Object.keys(props)[0] ?? 'command'
  return JSON.stringify({ [key]: command })
}

const text = m => (typeof m.content === 'string' ? m.content : (m.content ?? []).map(p => p.text ?? '').join(''))

function send(res, body, model) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
  const id = 'chatcmpl-demo'
  const chunk = delta => res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', created: 0, model, choices: [{ index: 0, delta, finish_reason: null }] })}\n\n`)
  const finish = reason => {
    res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', created: 0, model, choices: [{ index: 0, delta: {}, finish_reason: reason }], usage: { prompt_tokens: 4200, completion_tokens: 180, total_tokens: 4380 } })}\n\n`)
    res.write('data: [DONE]\n\n')
    res.end()
  }
  if (body.toolCall) {
    chunk({ role: 'assistant', tool_calls: [{ index: 0, id: 'call_demo_1', type: 'function', function: { name: body.toolCall.name, arguments: body.toolCall.arguments } }] })
    return finish('tool_calls')
  }
  const words = body.text.match(/\S+\s*/g) ?? []
  chunk({ role: 'assistant', content: '' })
  let i = 0
  const timer = setInterval(() => {
    if (i >= words.length) { clearInterval(timer); return finish('stop') }
    chunk({ content: words.slice(i, i + 6).join('') })
    i += 6
  }, 15)
}

createServer((req, res) => {
  if (req.method === 'GET') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ data: [{ id: 'demo' }] })) }
  let raw = ''
  req.on('data', c => (raw += c))
  req.on('end', () => {
    const body = JSON.parse(raw || '{}')
    const msgs = body.messages ?? []
    // The harness appends a time-context user message; use the latest user message that names a script.
    const users = msgs.filter(m => m.role === 'user')
    const lastUser = [...users].reverse().find(m => SCRIPTS.some(s => s.match.test(text(m).trim()))) ?? users[users.length - 1]
    const prompt = lastUser ? text(lastUser) : ''
    if (LOG) appendFileSync(LOG, JSON.stringify({ url: req.url, prompt: prompt.slice(0, 200), tools: (body.tools ?? []).map(t => t.function?.name), roles: msgs.map(m => m.role) }) + '\n')
    // Title requests and anything unscripted get a short neutral reply.
    const isTitle = /session title/i.test(msgs.map(text).join(' ')) && !(body.tools ?? []).length
    const script = SCRIPTS.find(s => s.match.test(prompt.trim()))
    if (isTitle) {
      const script = SCRIPTS.find(s => new RegExp(s.match.source.replace('^', ''), 'i').test(prompt))
      const t = script === SCRIPTS[0] ? 'Reading time badge' : script === SCRIPTS[1] ? 'Fortnight trail summary' : script === SCRIPTS[2] ? 'Fix RSS feed link' : 'New session'
      return send(res, { text: t }, body.model)
    }
    if (!script) return send(res, { text: 'Sure. What would you like to work on?' }, body.model)
    const afterLastUser = msgs.slice(msgs.lastIndexOf(lastUser) + 1)
    const usedTool = afterLastUser.some(m => m.role === 'tool')
    if (script.tool && !usedTool) {
      const tool = (body.tools ?? []).find(t => script.tool.pick.test(t.function?.name ?? ''))
      if (tool) return send(res, { toolCall: { name: tool.function.name, arguments: script.tool.args(tool) } }, body.model)
    }
    send(res, { text: script.reply }, body.model)
  })
}).listen(PORT, '127.0.0.1', () => console.log(`mock model on ${PORT}`))
