import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {evaluateBundle,validateBundle,canonicalJson,SCORER_VERSION} from '../dist/engine.js';
const args=process.argv.slice(2);
const file=args[0];
if (!file || file.startsWith('--')) {
 console.error('Usage: node scripts/evaluate.mjs BUNDLE.json [--run RUN_ID] [--output REPORT.json]');
 process.exit(1);
}
try {
 const parsed=JSON.parse(await readFile(file,'utf8'));
 const bundle=parsed.bundle||parsed;
 const check=validateBundle(bundle);
 if (!check.valid) throw new Error(check.errors.join('\n'));
 const runIndex=args.indexOf('--run'),outputIndex=args.indexOf('--output');
 const selected=runIndex>=0?[bundle.runs.find(r=>r.id===args[runIndex+1])]:bundle.runs;
 if(selected.some(x=>!x))throw new Error('Unknown run ID.');
 if(outputIndex>=0&&!args[outputIndex+1])throw new Error('--output requires a path.');
 const report={report_version:'0.1.0',created_at:new Date().toISOString(),input_sha256:createHash('sha256').update(canonicalJson(bundle)).digest('hex'),fingerprint_algorithm:'SHA-256; canonical JSON with sorted object keys',scorer_version:SCORER_VERSION,bundle,evaluations:selected.map(r=>evaluateBundle(bundle,r.id)),reviews:parsed.bundle&&Array.isArray(parsed.reviews)?parsed.reviews:[]};
 const text=JSON.stringify(report,null,2);
 if(outputIndex>=0) await writeFile(args[outputIndex+1],text);
 else console.log(text);
} catch(error){console.error(error.message);process.exit(1);}
