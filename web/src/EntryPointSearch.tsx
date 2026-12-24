import {useEffect,useMemo,useState} from 'react';
import {ENTRY_VERSION,ENTRY_LABELS,followMetrics,followContact,type EntryState,type EntryItem,type EntryView,type FollowBar} from './entry-point-search';
import {watermelonFlags} from './watermelon-state';
import './entry-point-search.css';
const price=(x:number|null)=>x===null?'미확인':Math.round(x).toLocaleString('ko-KR')+'원';
const pct=(v:number|null)=>v===null?'—':(v>0?'+':'')+v.toFixed(2)+'%';
const guide:Record<EntryState,string>={
 BREAKOUT:'종가 돌파만 확인됐습니다. 이후 파란점선에 처음 닿고 종가가 위에서 유지되는지 관찰하세요.',
 WAVE_RECLAIM:'상승 파동 이후 첫 접촉과 종가 회복이 확인됐습니다. 이후 접촉 저가 유지와 직전 파동 고점 회복 여부를 비교하세요.',
 FIRST_RECLAIM:'점선 접촉 후 회복했지만 뚜렷한 상승 파동은 확인되지 않았습니다. 파동 회복 사례와 구분해 보세요.',
 RETOUCH_FAIL:'첫 접촉일 종가가 점선 아래입니다. 회복 여부와 지지 저가 이탈을 관찰하세요.',
 GAP_BELOW:'점선 아래로 갭 이탈했습니다. 회복 여부를 별도 실패군으로 확인하세요.',
 REPEAT_RECLAIM:'이전 접촉이 있었던 반복 회복입니다. 첫 눌림과 구분해 보세요.',
 REPEAT_FAIL:'반복 접촉 뒤 종가 이탈입니다. 이후 회복 여부를 확인하세요.',
 UNKNOWN_HISTORY:'돌파 이력이 부족해 첫 눌림으로 판정할 수 없습니다.'
};
function Mini({r}:{r:EntryItem}){
 const prior=r.bars.slice(-21),future=r.follow??[],slots:{day:string;bar:FollowBar|null}[]=[...prior.map(b=>({day:b.t,bar:b})),...future],d0=prior.length-1;
 const valid=slots.flatMap(x=>x.bar?[x.bar]:[]),hi=Math.max(...valid.flatMap(x=>[x.h,x.blue??x.h,x.green??x.h]),r.crossLow??0,r.contactLow??0),lo=Math.min(...valid.flatMap(x=>[x.l,x.blue??x.l,x.green??x.l]),r.crossLow??Infinity,r.contactLow??Infinity);
 const left=16,right=320,top=12,bottom=126,step=(right-left)/slots.length,x=(i:number)=>left+step*(i+.5),y=(v:number)=>top+(hi-v)/Math.max(hi-lo,1)*(bottom-top),vmax=Math.max(1,...valid.map(b=>b.v)),d0x=x(d0);
 return <svg viewBox="0 0 356 218" role="img" aria-label={r.name+' 검색일 전후 일봉과 파란점선·112선·수박 근사'}>
 {future.length>0&&<rect x={d0x+step*.5} y={top} width={right-d0x-step*.5} height="180" fill="#2563eb" opacity=".045"/>}
 {[0,.5,1].map(n=>{const v=lo+(hi-lo)*n;return <g key={n}><line x1={left} x2={right} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".12"/><text x="324" y={y(v)+3} fontSize="8" fill="currentColor">{Math.round(v).toLocaleString('ko-KR')}</text></g>})}
 {(['blue','green'] as const).flatMap(k=>slots.slice(1).map((s,j)=>{const a=slots[j].bar?.[k],b=s.bar?.[k];return a==null||b==null?null:<line key={k+j} x1={x(j)} x2={x(j+1)} y1={y(a)} y2={y(b)} stroke={k==='blue'?'#2563eb':'#16a34a'} strokeWidth="1.5" strokeDasharray={k==='blue'?'3 3':undefined}/> }))}
 {r.crossLow!==null&&<line x1={left} x2={right} y1={y(r.crossLow)} y2={y(r.crossLow)} stroke="#64748b" strokeDasharray="5 4"/>}
 {r.contactLow!==null&&r.contactLow!==r.crossLow&&<line x1={d0x} x2={right} y1={y(r.contactLow)} y2={y(r.contactLow)} stroke="#ca8a04" strokeDasharray="4 3"/>}
 {slots.map((s,i)=>{const v=s.bar;if(!v)return null;const color=v.c>=v.o?'#dc5050':'#2563a6';return <g key={s.day} fill={color} stroke={color}><line x1={x(i)} x2={x(i)} y1={y(v.h)} y2={y(v.l)}/><rect x={x(i)-Math.min(6,step*.3)} y={Math.min(y(v.c),y(v.o))} width={Math.min(12,step*.6)} height={Math.max(1,Math.abs(y(v.c)-y(v.o)))}/><rect opacity=".35" stroke="none" x={x(i)-step*.3} y={153-23*v.v/vmax} width={step*.6} height={23*v.v/vmax}/></g>})}
 <line x1={left} x2={right} y1="158" y2="158" stroke="currentColor" opacity=".16"/>
 <text x="2" y="169" fontSize="7" fill="currentColor">상</text><text x="2" y="187" fontSize="7" fill="currentColor">하</text>
 {slots.map((s,i)=>{const b=s.bar,known=b?.blue!=null&&b.green!=null;const f=known?watermelonFlags([b!.c,b!.blue!,b!.green!]):null;return <g key={'wm'+s.day}><rect x={x(i)-step*.42} y="161" width={step*.84} height="6" fill={!f?'#94a3b8':f.upper_green?'#16a34a':'#cbd5e1'} opacity={1}/><rect x={x(i)-step*.42} y="168" width={step*.84} height="6" fill={!f?'#94a3b8':f.upper_red?'#dc5050':'#cbd5e1'}/><rect x={x(i)-step*.42} y="180" width={step*.84} height="9" fill={!f?'#94a3b8':f.lower_red?'#dc5050':'#cbd5e1'}/></g>})}
 <line x1={d0x} x2={d0x} y1={top} y2="193" stroke="#475569" strokeDasharray="2 2"/><text x={d0x} y="9" fontSize="9" textAnchor="middle" fill="currentColor">D0</text>
 <text x={left} y="207" fontSize="8" fill="currentColor">{slots[0].day}</text>{future.length>0&&<text x={d0x} y="216" textAnchor="middle" fontSize="8" fill="currentColor">{prior.at(-1)!.t}</text>}<text x={right} y="207" textAnchor="end" fontSize="8" fill="currentColor">{slots.at(-1)!.day}{future.length?' · D+'+future.length:''}</text></svg>;
}
function Item({r}:{r:EntryItem}){
 const slots=r.follow??[],last=slots.filter(s=>s.bar).at(-1),contact=followContact(slots),metrics=followMetrics(r.close,slots);
 const latest=last?.bar,latestPct=latest?100*(latest.c/r.close-1):null;
 const contactLabel=contact.kind==='NONE'?'확인된 접촉 없음':contact.kind==='UNKNOWN'?'이력 또는 점선 미확인':contact.kind==='RECLAIM'?'접촉·종가 회복':contact.kind==='GAP'?'점선 아래 갭':'접촉·종가 이탈';
 return <article className="entry-card"><header><div><strong>{r.name===r.code?'종목명 미확인':r.name}</strong><small>{r.code} · {r.market}{r.nameAsOf?' · 명칭 기준 '+r.nameAsOf:''}</small></div><span className={'entry-state '+r.state}>{ENTRY_LABELS[r.state]}</span></header>
 <div className="entry-guide"><b>검색일 판정: {ENTRY_LABELS[r.state]}</b><p>{guide[r.state]}</p></div>
 <Mini r={r}/><small>D0 이후 푸른 배경 · 파란 점선 G80 · 녹색 EMA112 · 회색 돌파일 저가 · 노란 점선 접촉일 저가(해당 시) · 아래 거래량</small>
 <small>수박 근사: 상단 녹색/빨강 두 줄 · 하단 빨강 한 줄 · 연회색 OFF, 진회색 미확인 (영상 원형 미검증)</small>
 <div className="entry-metrics"><div>검색일 종가<b>{price(r.close)}</b></div><div>검색일 파란점선<b>{price(r.blue)}</b></div><div>거래대금<b>{(r.amount/1e8).toFixed(1)}억</b></div><div>돌파일 저가<b>{price(r.crossLow)}</b></div><div>접촉일 저가<b>{price(r.contactLow)}</b></div><div>직전 파동 최고 종가<b>{price(r.priorPeak)}</b></div></div>
 <small>{r.crossDay?'돌파 '+r.crossDay+' · 이후 '+r.elapsed+'거래일':'최초 돌파 미확인'} · 수평 저가는 관찰 기준이며 확정 손절선 아님.</small>
 <div className="entry-follow"><strong>검색 이후 관찰 · 최대 D+15</strong>{latest?<><div className="entry-metrics"><div>최근 종가<b>{price(latest.c)}</b></div><div>검색가 대비<b>{pct(latestPct)}</b></div><div>최종 관찰<b>D+{last!.offset}</b></div></div><small>{latest.t} · 검색 이후 첫 접촉: {contactLabel}{contact.day?' ('+contact.day+')':''}</small><small>{latest.blue===null?'최신 파란점선 미확인':latest.c>=latest.blue?'최근 종가 점선 이상':'최근 종가 점선 아래'}{r.crossLow!==null?' · 최근 종가 돌파일 저가 '+(latest.c>=r.crossLow?'이상':'이탈'):''}</small></>:<small>{slots.length?'확정 원천 봉 미확인':'검색 이후 확정봉 대기'}</small>}
 <details><summary>거래일별 종가 · 최고 · 최저 관측</summary><div className="entry-horizons">{metrics.map(m=><div key={m.offset}><b>D+{m.offset}</b><span>{m.status==='OBSERVED'?pct(m.closePct)+' · 최고 '+pct(m.highPct)+' · 최저 '+pct(m.lowPct):m.status==='PENDING'?'확정봉 대기':'원천 경로 미확인'}</span></div>)}</div><small>검색일 종가 기준 그 이후 고가/저가 · 실제 체결 및 수정주가 독립 검증 전</small></details></div>
 <small>기존 연구 검색 원장: {r.existingPattern===null?'미검증':r.existingPattern?r.existingSignals.join(' · '):'당일 검색 없음'} (실전 AI 순위와 별개)</small>
 </article>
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
 {view&&<><div className="entry-summary"><b>{view.day} 확정일</b><small>전체 수집 {view.observed} · G80 적격 {view.eligible} · 관찰 {view.items.length} · 이력/봉 미확인 {view.unresolved}</small>{view.day!==view.latestEod&&<small>최신 확정일 {view.latestEod}과 다름</small>}<small>흰색 매물대 구름 원형 미검증 · 필수 조건 미적용</small><small>검색 이후 저장 확정일 {view.followDays?.length??0}일 · 최대 15일 · 당시 검색 판정은 변경하지 않음</small></div>
 <div className="entry-filters"><button aria-pressed={filter==='ALL'} onClick={()=>{setFilter('ALL');setLimit(12)}}>전체 ({view.items.length})</button>{(Object.keys(ENTRY_LABELS) as EntryState[]).filter(k=>counts[k]).map(k=><button key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setLimit(12)}}>{ENTRY_LABELS[k]} ({counts[k]})</button>)}</div>
 <label>종목 <input value={query} placeholder="종목명 또는 코드" onChange={e=>{setQuery(e.target.value);setLimit(12)}}/></label><small>{rows.length}건 · 거래대금 순 (추천 순위 아님)</small>
 {rows.slice(0,limit).map(r=><Item key={r.code} r={r}/>)}{!rows.length&&<p>해당 조건에 표시할 관찰 종목 없음</p>}{rows.length>limit&&<button onClick={()=>setLimit(v=>v+12)}>더 보기</button>}
 <details><summary>판정과 검증 범위</summary><p>돌파: 전일 종가가 점선 이하, 당일 종가가 위. 첫 눌림: 돌파 이후 이전 접촉 없음, 당일 저가가 점선에 닿고 종가가 회복. 파동: 이전 최고 종가가 돌파 종가보다 높고 당일 종가가 최고 종가보다 낮으며 저가는 전일 저가보다 낮음. 고정 기간·손절률 없음. 이전 보관 창 최대 4개 연결, 미확인 이력은 별도 분리. G80 원천 해시 검증과 실제 매매 성과 검증은 별개입니다.</p><small>원천 SHA-256: {view.overlay_sha256}</small></details></>}
 </section>
}
