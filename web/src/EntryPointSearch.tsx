import {useEffect,useMemo,useState} from 'react';
import {ENTRY_VERSION,ENTRY_LABELS,type EntryState,type EntryItem,type EntryView} from './entry-point-search';
import './entry-point-search.css';
const price=(x:number|null)=>x===null?'미확인':Math.round(x).toLocaleString('ko-KR')+'원';
function Mini({r}:{r:EntryItem}){
 const b=r.bars,hi=Math.max(...b.flatMap(x=>[x.h,x.blue,x.green]),r.crossLow??0),lo=Math.min(...b.flatMap(x=>[x.l,x.blue,x.green]),r.crossLow??Infinity);
 const y=(v:number)=>12+(hi-v)/Math.max(hi-lo,1)*102,x=(i:number)=>10+300*(i+.5)/b.length,step=300/b.length;
 return <svg viewBox="0 0 340 138" role="img" aria-label={r.name+' 관찰 일봉과 파란점선, 112선'}>
 <polyline points={b.map((v,i)=>x(i)+','+y(v.blue)).join(' ')} fill="none" stroke="#2563eb" strokeWidth="1.8" strokeDasharray="3 3"/>
 <polyline points={b.map((v,i)=>x(i)+','+y(v.green)).join(' ')} fill="none" stroke="#16a34a" strokeWidth="1.5"/>
 {r.crossLow!==null&&<line x1="10" x2="310" y1={y(r.crossLow)} y2={y(r.crossLow)} stroke="#64748b" strokeDasharray="5 4"/>}
 {b.map((v,i)=><g key={v.t} fill={v.c>=v.o?'#dc5050':'#2563a6'} stroke={v.c>=v.o?'#dc5050':'#2563a6'}><line x1={x(i)} x2={x(i)} y1={y(v.h)} y2={y(v.l)}/><rect x={x(i)-Math.min(6,step*.3)} y={Math.min(y(v.c),y(v.o))} width={Math.min(12,step*.6)} height={Math.max(1,Math.abs(y(v.c)-y(v.o)))}/></g>)}
 <text x="10" y="132" fontSize="9" fill="currentColor">{b[0].t}</text><text x="310" y="132" textAnchor="end" fontSize="9" fill="currentColor">{b.at(-1)!.t}</text></svg>;
}
function Item({r}:{r:EntryItem}){
 return <article className="entry-card"><header><div><strong>{r.name}</strong><small>{r.code} · {r.market}</small></div><span className={'entry-state '+r.state}>{ENTRY_LABELS[r.state]}</span></header>
 <Mini r={r}/><small>파란 점선: 기존 G80 · 녹색: EMA112 · 회색: 돌파일 저가</small>
 <div className="entry-metrics"><div>종가<b>{price(r.close)}</b></div><div>파란점선<b>{price(r.blue)}</b></div><div>거래대금<b>{(r.amount/1e8).toFixed(1)}억</b></div><div>돌파일 저가<b>{price(r.crossLow)}</b></div><div>접촉일 저가<b>{price(r.contactLow)}</b></div><div>직전 파동 최고 종가<b>{price(r.priorPeak)}</b></div></div>
 <small>{r.crossDay?'돌파 '+r.crossDay+' · 이후 '+r.elapsed+'거래일':'최초 돌파 미확인'} · 수평 저가는 참고 구조선, 확정 손절선 아님.</small>
 <small>기존 연구 검색 원장: {r.existingPattern===null?'미검증':r.existingPattern?r.existingSignals.join(' · '):'당일 검색 없음'} (실전 AI 순위와 별개)</small>
 <div className="entry-flags"><span>수박 근사:</span>{([['upper_green','상단 녹색'],['upper_red','상단 빨강'],['lower_red','하단 빨강']] as const).map(([k,l])=><span key={k} className={r.watermelon[k]?'entry-on':''}>{l} {r.watermelon[k]?'ON':'OFF'}</span>)}</div></article>
}
export default function EntryPointSearch({api}:{api:string}){
 const [day,setDay]=useState(''),[request,setRequest]=useState({day:'',rev:0}),[view,setView]=useState<EntryView|null>(null),[status,setStatus]=useState('loading'),[filter,setFilter]=useState<EntryState|'ALL'>('ALL'),[limit,setLimit]=useState(12),[query,setQuery]=useState('');
 useEffect(()=>{const c=new AbortController();setStatus('loading');setView(null);setFilter('ALL');setLimit(12);setQuery('');
 fetch(api+'/api/research/entry-point'+(request.day?'?day='+encodeURIComponent(request.day):''),{credentials:'include',cache:'no-store',signal:c.signal}).then(async r=>{
 if(c.signal.aborted)return null;if(r.status===401||r.status===403){setStatus('access');return null}if(r.status===409){setStatus('missing');return null}if(!r.ok)throw Error('HTTP');return await r.json() as EntryView;
 }).then(r=>{if(c.signal.aborted||!r)return;if(r.version!==ENTRY_VERSION||!Array.isArray(r.items))throw Error('INVALID');setView(r);setStatus('ready')}).catch(()=>{if(!c.signal.aborted)setStatus('error')});return()=>c.abort()},[api,request]);
 const counts=useMemo(()=>{const out:Partial<Record<EntryState,number>>={};for(const r of view?.items??[])out[r.state]=(out[r.state]??0)+1;return out},[view]);
 const rows=useMemo(()=>view?.items.filter(r=>(filter==='ALL'||r.state===filter)&&(!query||r.code.includes(query)||r.name.includes(query)))??[],[view,filter,query]);
 return <section className="entry-search"><h2>타점 검색</h2><p>파란점선 돌파 → 첫 눌림 · 실제 일봉 관찰 후보. 기존 AI 추천과 독립이며 매수 성과는 검증 중입니다.</p>
 <form onSubmit={e=>{e.preventDefault();setRequest(v=>({day,rev:v.rev+1}))}}><label>기준일 <input type="date" value={day} onChange={e=>setDay(e.target.value)}/></label><button disabled={status==='loading'}>조회</button><button type="button" disabled={status==='loading'} onClick={()=>{setDay('');setRequest(v=>({day:'',rev:v.rev+1}))}}>최신 확정일</button></form>
 {status==='loading'&&<p role="status">감사된 일봉 조회 중…</p>}{status==='access'&&<p role="alert">Cloudflare Access 로그인 필요</p>}{status==='missing'&&<p role="alert">선택일의 감사된 G80 자료 미확보. 0종목으로 처리하지 않습니다.</p>}{status==='error'&&<p role="alert">자료 일치 검증 또는 조회 실패. 이전 자료로 대체하지 않습니다.</p>}
 {view&&<><div className="entry-summary"><b>{view.day} 확정일</b><small>전체 수집 {view.observed} · G80 적격 {view.eligible} · 관찰 {view.items.length} · 이력/봉 미확인 {view.unresolved}</small>{view.day!==view.latestEod&&<small>최신 확정일 {view.latestEod}과 다름</small>}<small>흰색 매물대 구름 원형 미검증 · 필수 조건 미적용</small></div>
 <div className="entry-filters"><button aria-pressed={filter==='ALL'} onClick={()=>{setFilter('ALL');setLimit(12)}}>전체 ({view.items.length})</button>{(Object.keys(ENTRY_LABELS) as EntryState[]).filter(k=>counts[k]).map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setLimit(12)}}>{ENTRY_LABELS[k]} ({counts[k]})</button>)}</div>
 <label>종목 <input value={query} placeholder="종목명 또는 코드" onChange={e=>{setQuery(e.target.value);setLimit(12)}}/></label><small>{rows.length}건 · 거래대금 순 (추천 순위 아님)</small>
 {rows.slice(0,limit).map(r=><Item key={r.code} r={r}/>)}{!rows.length&&<p>해당 조건에 표시할 관찰 종목 없음</p>}{rows.length>limit&&<button onClick={()=>setLimit(v=>v+12)}>더 보기</button>}
 <details><summary>판정과 검증 범위</summary><p>돌파: 전일 종가가 점선 이하, 당일 종가가 위. 첫 눌림: 돌파 이후 이전 접촉 없음, 당일 저가가 점선에 닿고 종가가 회복. 파동: 이전 최고 종가가 돌파 종가보다 높고 당일 종가가 최고 종가보다 낮으며 저가는 전일 저가보다 낮음. 고정 기간·손절률 없음. 이전 보관 창 최대 4개 연결, 미확인 이력은 별도 분리. G80 원천 해시 검증과 실제 매매 성과 검증은 별개입니다.</p><small>원천 SHA-256: {view.overlay_sha256}</small></details></>}
 </section>
}
