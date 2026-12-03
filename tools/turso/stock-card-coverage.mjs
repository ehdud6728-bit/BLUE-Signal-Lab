import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
const sha=x=>createHash('sha256').update(x).digest('hex');
const code=/^[0-9A-Z]{6}$/;
const need=(x,m)=>{if(!x)throw Error(m)};
export function inspectSnapshot(row){
 const raw=String(row.payload_json);
 need(sha(raw)===row.payload_sha256,'COVERAGE_PAYLOAD_HASH');
 const p=JSON.parse(raw);
 need(p.schema==='BLUE_STOCK_CARD_CLASSIFICATION_V1'&&p.day===row.trade_day&&p.eod_sha256===row.day_sha256&&p.industry_source==='KRX_VIA_PYKRX_1_2_9'&&p.theme_status==='REQUESTED_DATE_MEMBERS_UNVERIFIED'&&p.rows&&typeof p.rows==='object'&&!Array.isArray(p.rows),'COVERAGE_SCHEMA');
 const rows=Object.entries(p.rows);
 need(rows.every(([c,r])=>code.test(c)&&['KOSPI','KOSDAQ'].includes(r.market)&&Array.isArray(r.themes)&&r.themes.every(t=>typeof t.label==='string'&&typeof t.index==='string')),'COVERAGE_ROWS');
 const scopes={};
 for(const market of ['KOSPI','KOSDAQ']){
  const a=rows.filter(([,r])=>r.market===market),eligible=p.coverage?.[market]?.eligible;
  need(Number.isSafeInteger(eligible)&&eligible>=a.length,'COVERAGE_DENOMINATOR');
  const theme=a.filter(([,r])=>r.themes.length>0).length;
  scopes[market]={eligible,matched:a.length,industry:a.filter(([,r])=>typeof r.industry==='string'&&r.industry.length).length,theme,theme_pct:eligible?100*theme/eligible:null};
 }
 need(rows.reduce((n,[,r])=>n+r.themes.length,0)===p.links,'COVERAGE_LINK_COUNT');
 const eligible=Object.values(scopes).reduce((n,m)=>n+m.eligible,0),matched=rows.length,theme=rows.filter(([,r])=>r.themes.length).length;
 return {day:p.day,eligible,matched,theme,theme_pct:eligible?100*theme/eligible:null,links:p.links,index_groups:p.theme_coverage,markets:scopes};
}
export async function coverageReport(db){
 const query=async(sql,args=[])=> (await db.execute({sql,args})).rows;
 const latest=(await query('SELECT MAX(trade_day) AS day FROM blue_eod_ingest_audit_v1'))[0]?.day??null;
 const exists=(await query("SELECT name FROM sqlite_master WHERE type='table' AND name='blue_stock_card_classification_v1'")).length>0;
 if(!exists)return {status:'TABLE_MISSING',latest_eod:latest,latest_classification:null,days:[],writes:0};
 const rows=await query('SELECT s.trade_day,s.payload_json,s.payload_sha256,a.day_sha256 FROM blue_stock_card_classification_v1 s LEFT JOIN blue_eod_ingest_audit_v1 a ON a.trade_day=s.trade_day ORDER BY s.trade_day DESC LIMIT 15');
 const days=rows.map(inspectSnapshot),newest=days[0]?.day??null;
 return {status:newest?'AUDITED_COVERAGE':'NO_SNAPSHOT',latest_eod:latest,latest_classification:newest,days,writes:0};
}
async function main(){
 const {createClient}=await import('@libsql/client');
 const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN,intMode:'string'});
 try{const report=await coverageReport(db);const path='output/card-classification/report';await mkdir(path,{recursive:true});await writeFile(path+'/report.json',JSON.stringify(report,null,2)+'\n');console.log('BLUE_CARD_COVERAGE',JSON.stringify(report));}finally{db.close();}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('BLUE_CARD_COVERAGE_FAILED',/^COVERAGE_[A-Z_]+$/.test(e?.message||'')?e.message:'SANITIZED_FAILURE');process.exitCode=1});
