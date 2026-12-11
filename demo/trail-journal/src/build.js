import { readdirSync, readFileSync, writeFileSync } from 'node:fs'

for (const file of readdirSync('posts')) {
  const source = readFileSync(`posts/${file}`, 'utf8')
  const [, front, body] = source.split('---')
  const title = front.match(/title: (.*)/)[1]
  writeFileSync(`dist/${file.replace('.md', '.html')}`, `<h1>${title}</h1>\n${body}`)
}
