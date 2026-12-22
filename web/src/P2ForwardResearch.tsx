import {useEffect,useMemo,useState} from 'react';
import {P2_GROUPS,P2_STAGES,P2_DECISIONS,type P2View,type P2Case,type P2Outcome,type P2Cohort} from './p2-forward-view';
import './p2-forward-research.css';

const ACTIONS='https://github.com/ehdud6728-bit/BLUE-Signal-Lab/actions/workflows/blue_env20_p2_forward.yml';
const fmt=(v:number|null|undefined)=>v==null||!Number.isFinite(v)?'—':(v>0?'+':'')+v.toFixed(2)+'%';
const money=(v:number)=>v.toLocaleString('ko-KR')+'원';
const tone=(v:number|null|undefined)=>v==null?'':v>0?'rc-up':v<0?'rc-down':'';
const dateShort=(d:string)=>d.slice(5).replace('-','/');
const HORIZONS={P2_PLUS5:'P2+5',D0_PLUS15:'D0+15'} as const;
const features=[
 ['vol_contract','눌림 거래량 수축'],
 ['large_bear','큰 음봉 (직전 20일 TR 대비)'],
 ['higher_low1','P2+1 저점 유지·상승'],
 ['above_high2','P2+2 종가 전일 고가 초과'],
 ['hold_p2_low2','P2 저가 유지 (P2+1·2)'],
 ['hold_d0_low2','발견일 저가 유지 (P2+1·2)'],
 ['p2_low_above_d0_low','P2 저가의 발견일 저가 유지'],
 ['no_close_below_d0_low2','발견일 저가 종가 이탈 없음'],
 ['vol_recovery','P2+2 거래량 회복'],
 ['recover_p2_open2','P2 음봉 시가 회복']
] as const;
function Metric({label,value,color}:{label:string;value:string|number;color?:string}){
 return <div><span>{label}</span><b className={color??''}>{value}</b></div>;
}
function P2Chart({row}:{row:P2Case}){
 const bars=row.bars;
 if(row.chart_status!=='VERIFIED_CAPTURE_PATH'||!bars.length)return <p className="p2-chart-empty" role="status">{row.chart_status==='SOURCE_MISMATCH'?'저장 당시 봉과 현재 원천이 불일치하여 차트를 표시하지 않습니다.':'검증된 관찰 봉 미확보 · 차트 대기'}</p>;
 const high=Math.max(...bars.map(b=>b.high),row.d0_low,row.peak_close??row.d0_low),low=Math.min(...bars.map(b=>b.low),row.d0_low,row.peak_close??row.d0_low),pad=Math.max((high-low)*.12,high*.005,1);
 const upper=high+pad,lower=Math.max(0,low-pad),w=340,left=8,right=54,top=18,bottom=112;
 const y=(v:number)=>top+(upper-v)/(upper-lower)*(bottom-top),step=(w-left-right)/Math.max(8,bars.length),x=(i:number)=>left+step*(i+.5);
 const p=bars.findIndex(b=>b.day===row.p2_day),follow=p>=0&&p+2<bars.length?p+2:-1;
 const vmax=Math.max(1,...bars.map(b=>b.volume??0));
 return <figure className="p2-chart">
 <svg viewBox="0 0 340 160" role="img" aria-label={row.code+' 발견일 D0부터 D+'+(bars.length-1)+'까지의 저장 당시 일봉'}>
  {[0,.5,1].map(k=>{const price=lower+(upper-lower)*k,yy=y(price);return <g key={k}><line x1={left} x2={w-right} y1={yy} y2={yy} className="p2-grid"/><text x={w-right+4} y={yy+3} className="p2-axis">{Math.round(price).toLocaleString('ko-KR')}</text></g>})}
  {p>=0&&<rect x={x(p)-step*.47} y={top} width={step*.94} height={bottom-top} className="p2-dip-band"/>}
  {follow>=0&&<rect x={x(follow)-step*.47} y={top} width={step*.94} height={bottom-top} className="p2-check-band"/>}
  <line x1={left} x2={w-right} y1={y(row.d0_low)} y2={y(row.d0_low)} className="p2-support"/>
  {row.peak_close!==null&&<line x1={left} x2={w-right} y1={y(row.peak_close)} y2={y(row.peak_close)} className="p2-peak"/>}
  {bars.map((b,i)=>{const c=b.close>=b.open?'p2-rise':'p2-fall',body=Math.max(1,Math.abs(y(b.open)-y(b.close)));return <g key={b.day} className={c}><line x1={x(i)} x2={x(i)} y1={y(b.high)} y2={y(b.low)}/><rect x={x(i)-step*.32} width={step*.64} y={Math.min(y(b.open),y(b.close))} height={body}/>{b.volume!==null&&<rect className="p2-volume" x={x(i)-step*.32} width={step*.64} y={141-23*Math.max(0,b.volume)/vmax} height={23*Math.max(0,b.volume)/vmax}/>}</g>})}
  <text x={x(0)} y={11} className="p2-marker">D0</text>
  {p>=0&&<text x={x(p)} y={11} className="p2-marker p2-dip-label">P2</text>}
  {follow>=0&&<text x={x(follow)} y={11} className="p2-marker p2-check-label">+2</text>}
  <text x={left} y={155} className="p2-axis">{dateShort(bars[0].day)}</text>
  {bars.length>1&&<text x={w-right} y={155} textAnchor="end" className="p2-axis">{dateShort(bars.at(-1)!.day)} · D+{bars.length-1}</text>}
 </svg>
 <figcaption>점선: 발견일 저가{row.peak_close!==null?' · 초록: 1차 고점 종가':''} · 아래: 거래량<br/>관찰 시점 봉 해시 일치 · 수정주가 독립검증 전</figcaption>
 </figure>
}
function Outcome({out}:{out:P2Outcome}){
 return <div className="p2-outcome"><strong>{HORIZONS[out.horizon]} 성과</strong><small>{out.end} 기준 · {out.status==='COMPLETE'?'확정 관측':'원천/경로 미확인'}</small>{out.status==='COMPLETE'&&<div className="p2-metrics"><Metric label="종가 수익률" value={fmt(out.ret)} color={tone(out.ret)}/><Metric label="최고 상승" value={fmt(out.mfe)} color={tone(out.mfe)}/><Metric label="최저 하락" value={fmt(out.mae)} color={tone(out.mae)}/></div>}</div>
}
function supportBreach(row:P2Case){const f=row.decision_features??row.features;return f.higher_low1===false||f.hold_p2_low2===false||f.hold_d0_low2===false||f.p2_low_above_d0_low===false;}
function CaseCard({row,asof}:{row:P2Case;asof:string}){
 const b=row.bars,verified=row.chart_status==='VERIFIED_CAPTURE_PATH'&&b.length>0,ret=(v:number)=>100*(v/row.d0_close-1);
 const post=b.slice(1),close=verified?ret(b.at(-1)!.close):null,high=verified&&post.length?ret(Math.max(...post.map(x=>x.high))):null,low=verified&&post.length?ret(Math.min(...post.map(x=>x.low))):null;
 const f=row.decision_features??row.features,available=features.filter(([k])=>Object.hasOwn(f,k));
 const breach=supportBreach(row);
 return <article className="p2-case">
 <header className="p2-case-head"><div><h3>{row.display_name||row.code}</h3><small>{row.code} · {row.market} · 발견 {row.day}</small>{row.name_asof_day&&row.name_asof_day!==row.day&&<small>종목명 기준 {row.name_asof_day}</small>}</div><span className={'p2-stage p2-stage-'+row.group}>{P2_GROUPS[row.group]??'미확인'}</span></header>
 <div className="p2-case-state"><strong>{P2_STAGES[row.stage]??'자료 미확인'}{row.offset!==null?' · D+'+row.offset:''}</strong><small>{row.asof?'관찰 '+row.asof:'관찰 미저장'}{row.asof&&row.asof!==asof&&row.offset!==15?' · 최신 원장과 시점 다름':''}</small></div>
 <P2Chart row={row}/>
 <div className="p2-metrics p2-price"><Metric label="발견가" value={money(row.d0_close)}/><Metric label="종가 변화" value={fmt(close)} color={tone(close)}/><Metric label="D+1 이후 최고 / 최저" value={fmt(high)+' / '+fmt(low)}/></div>
 <div className="p2-metrics"><Metric label="1차 상승" value={fmt(row.first_wave_pct)} color={tone(row.first_wave_pct)}/><Metric label="2차 눌림" value={fmt(row.dip_pct)} color={tone(row.dip_pct)}/><Metric label="거래대금 배율" value={row.amount_ratio.toFixed(2)+'배'}/></div>
 {row.p2_day&&<small>2차 눌림일 {row.p2_day}{row.decision_day?' · 판정일 '+row.decision_day:''}</small>}
 {row.decision&&<p className="p2-decision">{P2_DECISIONS[row.decision]??'판정 미확인'}</p>}
 {breach&&<p className="p2-support-warning">관찰된 저점 구조 훼손 · 자동 제외 기준 아님</p>}
 {available.length>0?<details className="p2-detail"><summary>연구 특징 {row.decision_features?'(고정 판정일)':'(관찰일)'}</summary><dl>{available.map(([k,l])=><div key={k}><dt>{l}</dt><dd className={f[k]===true?'p2-yes':f[k]===false?'p2-no':''}>{f[k]===true?'예':f[k]===false?'아니오':'미확인'}</dd></div>)}{typeof f.bear_tr20==='number'&&<div><dt>음봉 몸통 / 20일 TR 중앙값</dt><dd>{f.bear_tr20.toFixed(2)}배</dd></div>}{typeof f.p2_body_pct==='number'&&<div><dt>P2 몸통 등락 (전일 종가 대비)</dt><dd>{fmt(f.p2_body_pct)}</dd></div>}</dl></details>:<small>눌림 특징은 해당 시점 도달 후 표시됩니다.</small>}
 {row.outcomes.length>0&&<details className="p2-detail"><summary>고정 판정 후 성과 · 다음 거래일 시가 기준</summary>{row.outcomes.map(o=><Outcome key={o.horizon} out={o}/>)}<small>가상 시가 진입 관측 · 거래비용 및 실제 체결 미반영</small></details>}
 </article>
}
function Cohort({label,data}:{label:string;data:P2Cohort}){
 return <div className="p2-cohort"><strong>{label}</strong><small>판정 {data.decisions} · 확정 {data.complete} · 대기 {data.pending} · 미확인 {data.unknown}</small><div className="p2-metrics"><Metric label="평균 / 중앙" value={fmt(data.mean)+' / '+fmt(data.median)}/><Metric label="평균 최고 / 최저" value={fmt(data.mean_mfe)+' / '+fmt(data.mean_mae)}/><Metric label="종가 상승" value={data.complete?data.positive+'/'+data.complete:'—'}/></div></div>
}
export default function P2ForwardResearch({api}:{api:string}){
 const [view,setView]=useState<P2View|null>(null),[status,setStatus]=useState<'loading'|'error'|'access'|'ready'>('loading');
 const [target,setTarget]=useState<{page:number;asof?:string;rev:number}>({page:1,rev:0}),[filter,setFilter]=useState('ALL'),[limit,setLimit]=useState(8),[h,setH]=useState<keyof typeof HORIZONS>('D0_PLUS15');
 useEffect(()=>{
  const ctrl=new AbortController();setStatus('loading');setView(null);setFilter('ALL');setLimit(8);
  const query=new URLSearchParams({page:String(target.page)});if(target.asof)query.set('asof',target.asof);
  fetch(api+'/api/research/p2-forward?'+query,{credentials:'include',cache:'no-store',signal:ctrl.signal}).then(async r=>{
   if(r.status===401||r.status===403){if(!ctrl.signal.aborted)setStatus('access');return null;}
   if(!r.ok)throw Error('HTTP_'+r.status);
   return await r.json() as P2View;
  }).then(x=>{if(ctrl.signal.aborted||x===null)return;if(x.status!=='NOT_CAPTURED'&&(x.status!=='READY'||!Array.isArray(x.rows)||!Array.isArray(x.capture_days)||x.version!=='ENV20_P2_FORWARD_V1_20261222'))throw Error('P2_RESPONSE');setView(x);setStatus('ready');}).catch(()=>{if(!ctrl.signal.aborted)setStatus('error')});
  return ()=>ctrl.abort();
 },[api,target]);
 const ready=view?.status==='READY'?view:null;
 const counts=useMemo(()=>{const c:Record<string,number>={};for(const r of ready?.rows??[])c[r.group]=(c[r.group]??0)+1;return c},[ready]);
 const breachCount=useMemo(()=>ready?.rows.filter(supportBreach).length??0,[ready]);
 const filtered=useMemo(()=>ready?.rows.filter(r=>filter==='ALL'||(filter==='SUPPORT'?supportBreach(r):r.group===filter))??[],[ready,filter]);
 const reload=()=>setTarget(t=>({page:1,rev:t.rev+1}));
 return <section className="p2-research">
 <header className="p2-head"><div><h2>실전 검증</h2><small>엔벨20 하단 · 2차 눌림 신규 관찰</small></div><button type="button" onClick={reload} disabled={status==='loading'}>새로고침</button></header>
 <p className="p2-basis">발견일에 조건을 고정한 실제 관찰 원장만 표시합니다. 추천·검색 순위와 별개입니다.</p>
 {status==='loading'&&<p role="status" className="p2-empty">실전 관찰 원장 조회 중…</p>}
 {status==='access'&&<p role="alert" className="p2-empty">Cloudflare Access 로그인 후 다시 조회해 주세요.</p>}
 {status==='error'&&<p role="alert" className="p2-empty">실전 검증 데이터를 확인하지 못했습니다. 이전 값이나 추정값으로 대체하지 않습니다.</p>}
 {view?.status==='NOT_CAPTURED'&&status==='ready'&&<div className="p2-empty" role="status"><strong>아직 저장된 실전 관찰 기록이 없습니다.</strong><p>2026-12-22부터 평일 오후 10시 45분에 당일 감사 완료 자료를 기록합니다. 자료가 확보되지 않으면 기록하지 않습니다.</p><a href={ACTIONS} target="_blank" rel="noreferrer">자동 연구 실행 내역</a></div>}
 {ready&&status==='ready'&&<>
 <div className="p2-snapshot"><strong>{ready.asof} 기준</strong><small>{ready.from}~{ready.asof} · 최근 저장 {ready.capture_days.length}일 (최대 21일)</small><div className="p2-metrics"><Metric label="연구 대상" value={ready.total+'건'}/><Metric label="대상 조건 밖" value={(ready.discoveries.OUTSIDE_BAND??0)+'건'}/><Metric label="원천 미확인" value={((ready.discoveries.UNKNOWN_HISTORY??0)+(ready.discoveries.UNKNOWN_AMOUNT??0))+'건'}/></div></div>
 <details className="p2-cohorts"><summary>확인 충족·미충족 성과 비교</summary><div className="p2-filters" aria-label="성과 기간">{(Object.keys(HORIZONS) as (keyof typeof HORIZONS)[]).map(k=><button type="button" key={k} aria-pressed={h===k} onClick={()=>setH(k)}>{HORIZONS[k]}</button>)}</div><Cohort label="확인 충족" data={ready.cohorts.CONFIRM[h]}/><Cohort label="확인 미충족" data={ready.cohorts.NO_CONFIRM[h]}/><small>동결 판정의 다음 거래일 시가 대비 관측. 최대 최근 21개 저장일의 발견 사례만 집계 (전체 누적 아님). 표본이 작으면 결론을 내릴 수 없습니다.</small></details>
 {ready.total===0?<p className="p2-empty">실전 기록은 저장되었으나 연구 대상 조건을 충족한 발견 사례가 없습니다.</p>:<>
 <div className="p2-list-heading"><strong>종목별 관찰</strong><small>{ready.page} / {Math.ceil(ready.total/ready.page_size)} 페이지 · 현재 페이지 필터</small></div>
 <div className="p2-filters" role="group" aria-label="종목별 관찰 필터"><button type="button" aria-pressed={filter==='ALL'} onClick={()=>{setFilter('ALL');setLimit(8)}}>전체 {ready.rows.length}</button>{Object.entries(P2_GROUPS).filter(([k])=>!!counts[k]).map(([k,l])=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>{setFilter(k);setLimit(8)}}>{l} {counts[k]}</button>)}{breachCount>0&&<button type="button" aria-pressed={filter==='SUPPORT'} onClick={()=>{setFilter('SUPPORT');setLimit(8)}}>지지 이탈 관찰 {breachCount}</button>}</div>
 {filtered.slice(0,limit).map(row=><CaseCard key={row.day+'|'+row.code} row={row} asof={ready.asof}/>)}
 {filtered.length>limit&&<button type="button" className="p2-more" onClick={()=>setLimit(n=>n+8)}>8건 더 보기 ({filtered.length-limit}건 남음)</button>}
 {ready.total>ready.page_size&&<div className="p2-pagination"><button type="button" disabled={ready.page===1} onClick={()=>setTarget(t=>({page:ready.page-1,asof:ready.asof,rev:t.rev+1}))}>이전 페이지</button><button type="button" disabled={ready.page>=Math.ceil(ready.total/ready.page_size)} onClick={()=>setTarget(t=>({page:ready.page+1,asof:ready.asof,rev:t.rev+1}))}>다음 페이지</button></div>}
 </>}
 <small className="p2-foot">발견가 대비 변화와 판정 후 가상 수익률은 서로 다릅니다. 관찰 봉 최대 D+15, 데이터가 없으면 미표시합니다. 매매 추천·손절선 아님. <a href={ACTIONS} target="_blank" rel="noreferrer">원장 실행 기록</a></small>
 </>}
 </section>
}
