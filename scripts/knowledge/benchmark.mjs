import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { runBenchmark } from '../../server/knowledge/benchmark.js'
import { loadLibrary } from '../../server/knowledge/pipeline.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/library')
const library = await loadLibrary(root)
const report = runBenchmark(library)
await writeFile(path.join(root, 'evaluation-report.json'), JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))
if (!report.passed) process.exitCode = 1
