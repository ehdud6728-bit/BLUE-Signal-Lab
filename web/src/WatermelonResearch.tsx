import {useEffect,useState} from 'react';
type Bar={t:string;o:number;h:number;l:number;c:number;v:number;blue:number;green:number;legacy:number;active:boolean;ripe:boolean;short:boolean;narrow:boolean;doji:boolean;quiet:boolean};
type Candidate={code:string;name?:string;day:string;anchor:string;close:number;blue:number;green:number;volume_ratio:number;bars:Bar[];concrete:null;tracking?:{entry:number|null;entry_day:string|null;observed:number;missing:boolean;selection20:string;horizons:{n:number;observed:number;complete:boolean;mfe:number|null;mae:number|null}[]}};
type Snapshot={day:string;status:string;total:number|null;page:number;limit?:number;latest?:string;audit?:{observed:number;eligible:number};items:Candidate[]};
const fmt=(v:number)=>Math.round(v).toLocaleString('ko-KR');
const pct=(v:number|null)=>v==null?'—':(v>0?'+':'')+v.toFixed(2)+'%';
function Mini({item}:{item:Candidate}){
 const bars=item.bars;const [selected,setSelected]=useState(bars.length-1);
 if(!bars.length)return null;
 const min=Math.min(...bars.flatMap(b=>[b.l,b.blue,b.green,b.legacy])),max=Math.max(...bars.flatMap(b=>[b.h,b.blue,b.green,b.legacy]));
 const range=Math.max(1,max-min),X=(i:number)=>12+316*i/Math.max(1,bars.length-1),Y=(v:number)=>12+112*(max-v)/range;
 const b=bars[Math.min(selected,bars.length-1)];
 return <div className="g79-mini">
 <svg viewBox="0 0 340 182" role="img" aria-label={item.code+' 연구 미니차트'} style={{width:'100%',maxWidth:520}}>
 {(['legacy','blue','green'] as const).map((k,i)=><polyline key={k} points={bars.map((v,j)=>X(j)+','+Y(v[k])).join(' ')} fill="none" stroke={['#e99132','#3265d8','#26864b'][i]} strokeWidth={i===1?2:1.5} strokeDasharray={i===2?undefined:'3 3'}/>)}
 {bars.map((v,i)=>{const x=X(i),color=v.c>=v.o?'#d74646':'#527dc4',label=v.t+' '+[v.doji?'도지':'',v.short?'짧은 몸통':'',v.narrow?'좁은 변동폭':'',v.quiet?'압축·거래량 감소':''].filter(Boolean).join(' · ');return <g key={v.t}><title>{label}</title><line x1={x} x2={x} y1={Y(v.h)} y2={Y(v.l)} stroke={color}/><rect x={x-2.8} y={Y(Math.max(v.o,v.c))} width="5.6" height={Math.max(1,Y(Math.min(v.o,v.c))-Y(Math.max(v.o,v.c)))} fill={color}/>{(v.short||v.narrow||v.doji)&&<path d={'M'+x+' '+Math.max(1,Y(v.h)-8)+' l3 3 -3 3 -3 -3 Z'} fill="#c79526"/>}{v.quiet&&<circle cx={x} cy={Math.min(131,Y(v.l)+5)} r="2.5" fill="#26864b"/>}<rect x={x-4} y="139" width="8" height="7" fill={v.active?'#35996b':'#bfc3c9'}/><rect x={x-4} y="148" width="8" height="7" fill={v.ripe?'#dc4545':'#bfc3c9'}/><rect x={x-5} y="0" width="10" height="158" fill="transparent" onClick={()=>setSelected(i)}/></g>})}
 <text x="10" y="169" fontSize="8" fill="currentColor">{bars[0].t}</text><text x="330" y="169" textAnchor="end" fontSize="8" fill="currentColor">{bars.at(-1)?.t}</text><text x="170" y="180" textAnchor="middle" fontSize="8" fill="currentColor">녹색선 활성 / 점선 상회 후보 · 실제 수박 원형 아님</text>
 </svg>
 <div className="g79-legend"><span style={{color:'#e99132'}}>┄ 기존 BLUE30 상단</span> <span style={{color:'#3265d8'}}>┄ 신규 점선</span> <span style={{color:'#26864b'}}>━ EMA112</span> <span style={{color:'#c79526'}}>◆ 도지·짧은 봉</span> <span style={{color:'#26864b'}}>● 압축·거래량 감소</span></div>
 <label>봉 선택 <input type="range" min="0" max={bars.length-1} value={Math.min(selected,bars.length-1)} onChange={e=>setSelected(Number(e.target.value))}/></label>
 <small>{b.t} · 종가 {fmt(b.c)} · {b.doji?'도지 · ':''}{b.short?'짧은 몸통 · ':''}{b.narrow?'좁은 변동폭 · ':''}{b.quiet?'압축 및 거래량 감소':'압축 결합 미충족'}</small>
 <small>공구리: 미확인 · 수동선/일목구름으로 대체하지 않음</small>
 </div>
}
export default function WatermelonResearch({api,day}:{api:string;day:string}){
 const [open,setOpen]=useState(false),[page,setPage]=useState(1),[state,setState]=useState<Snapshot|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0),[busy,setBusy]=useState(false);
 useEffect(()=>{setPage(1);setState(null)},[day]);
 useEffect(()=>{if(!open||!day)return;const ctl=new AbortController();setBusy(true);setError('');setState(null);
 fetch(api+'/api/research/watermelon?'+new URLSearchParams({day,page:String(page)}),{credentials:'include',signal:ctl.signal}).then(async r=>{if(!r.ok)throw Error('연구 조회 실패 ('+r.status+')');return await r.json() as Snapshot}).then(s=>{if(!ctl.signal.aborted){if(s.day!==day||s.page!==page||!Array.isArray(s.items))throw Error('연구 날짜 불일치');setState(s)}}).catch(e=>{if(!ctl.signal.aborted)setError(String(e.message||e))}).finally(()=>{if(!ctl.signal.aborted)setBusy(false)});return()=>ctl.abort();
 },[api,day,open,page,reload]);
 return <section className="panel g79-panel"><button type="button" className="filter-toggle" onClick={()=>setOpen(v=>!v)} aria-expanded={open}>수박·파란점선 연구 {open?'접기':'보기'}</button>
 {open&&<><p>G75 고정 조건 · 종가 확정 후 별도 관찰 · 기존 검색/랭킹과 독립</p><div><b>{day}</b> <button type="button" onClick={()=>setReload(v=>v+1)}>새로고침</button></div>
 {busy&&<p>연구 자료 조회 중</p>}{error&&<p role="alert">{error}</p>}
 {state?.status==='NOT_COLLECTED'&&<p>이 날짜는 연구 자료 미수집입니다. 0종목과 구분합니다.{state.latest?' 최근 저장일 '+state.latest:''}</p>}
 {state?.status==='READY'&&<><p>후보 {state.total}건 · 대상 {state.audit?.observed} / 연속 이력 충족 {state.audit?.eligible}종목</p>{state.total===0&&<p>확정 연구 조건에 맞는 후보 없음</p>}
 {state.items.map(x=><article key={x.code+'_'+x.day} className="g79-card"><strong>{x.name||x.code} ({x.code})</strong><p>발견가 {fmt(x.close)}원 · 최초 돌파 {x.anchor} · 거래량 비율 {x.volume_ratio.toFixed(2)}배</p><Mini item={x}/><p>다음 저장 거래일 시가 {x.tracking?.entry?fmt(x.tracking.entry)+'원':'미확인'}</p><div className="g79-horizons">{x.tracking?.horizons.map(h=><div key={h.n}><b>D+{h.n}</b><span>최고 {pct(h.mfe)}</span><span>최저 {pct(h.mae)}</span><small>{h.complete?'저장봉 충족':h.observed+'봉 부분 관측'}</small></div>)}</div><small>20봉 10% 상승: {x.tracking?.selection20==='TARGET_REACHED'?'도달':x.tracking?.selection20==='TARGET_MISSED'?'미달':'평가 대기'} · 손절과 무관한 관측{ x.tracking?.missing?' · 누락 또는 가격 단절 이후 제외':''}</small></article>)}
 <div><button disabled={page<=1} onClick={()=>setPage(v=>v-1)}>이전</button> <button disabled={page*(state.limit||20)>=(state.total||0)} onClick={()=>setPage(v=>v+1)}>다음</button></div></>}
 <small>저장된 감사 거래일 기준이며 거래소 달력 및 수정주가 독립 검증 전입니다. 실전 승률·매수 추천이 아닙니다.</small></>}
 </section>
}
