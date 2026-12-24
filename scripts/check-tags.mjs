import {readFileSync} from 'node:fs'
import {auditFinderTags} from '../web/tag-audit.js'

const path=process.argv[2]||new URL('../web/data/catalog.json',import.meta.url)
const data=JSON.parse(readFileSync(path,'utf8'))
const {total,covered,missing,gaps}=auditFinderTags(data)
console.log(`Skill gem tag coverage: ${covered}/${total} across ${data.skills.length} skills`)
for(const label of missing){
 console.error('Unlisted tag',JSON.stringify(label),'on',gaps.get(label).map(skill=>skill.id).join(', '))
}
if(missing.length)process.exitCode=1
