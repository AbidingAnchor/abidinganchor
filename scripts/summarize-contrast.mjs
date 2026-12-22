import { readFileSync } from 'node:fs'
const file = process.argv[2]
const data = JSON.parse(readFileSync(file, 'utf8'))
const value = data.result?.result?.value || data.result?.value || data
console.log('theme', value.theme, 'width', value.width, 'groups', value.routes)
for (const row of value.found || []) {
  console.log('\n' + row.route)
  for (const issue of row.issues.slice(0, 5)) {
    console.log(issue.kind, issue.score + '/' + issue.minimum, issue.hero ? 'HERO' : 'card', JSON.stringify(issue.text), issue.fg)
  }
}
