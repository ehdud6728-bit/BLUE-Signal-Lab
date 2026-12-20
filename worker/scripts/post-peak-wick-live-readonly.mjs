// Read-only operational samples, no credentials or raw history printed.
import {tursoPostPeakWick} from '../src/turso-post-peak-wick.ts';
import {G80Missing} from '../src/g80-overlay.ts';
const samples=[
 {code:'016580',day:'2026-12-02',close:10740,peak:'2026-11-20',repeat:false,support:true,n:7},
 {code:'028050',day:'2026-11-23',close:55500,peak:'2026-11-13',repeat:true,support:false,n:5},
 {code:'053350',day:'2026-11-17',close:5300,peak:'2026-11-03',repeat:true,support:false,n:9},
 {code:'187270',day:'2026-12-03',close:3205,peak:'2026-12-01',repeat:null,support:null,n:1}
];
let match=0,mismatch=0,unknown=0;const results=[];
for(const x of samples){
 try{
  const p=new URLSearchParams({day:x.day,code:x.code,close:String(x.close)});
  const r=await tursoPostPeakWick(process.env,p,'2026-12-20');
  if(r.status==='UNKNOWN'){unknown++;results.push({code:x.code,day:x.day,status:r.status,reason:r.reason});continue}
  const ok=r.status==='OBSERVED'&&r.peak_day===x.peak&&r.context?.repeat===x.repeat&&r.context?.support_fail===x.support&&r.context?.n===x.n;
  if(ok)match++;else mismatch++;
  results.push({code:x.code,day:x.day,status:r.status,reason:r.reason,parity:ok,context:r.context,peak:r.peak_day,proof_mode:r.proof?.history_mode,first_observed:r.proof?.first_observed,tracking:r.tracking?.observed});
 }catch(e){unknown++;results.push({code:x.code,day:x.day,status:'UNKNOWN',reason:e instanceof G80Missing?'G80_MISSING':'READ_FAILED'})}
}
console.log(JSON.stringify({match,mismatch,unknown,results},null,2));
if(mismatch)throw Error('ARCHIVE_LIVE_PARITY_MISMATCH');
if(!match)throw Error('NO_VERIFIED_LIVE_SAMPLE');
