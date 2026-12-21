import {validatedContext,contextComparison} from './mini-chart-context';
import {g80MatchingBars,g80Prior,g80DisplayBars} from './g80-mini-overlay.ts';
import {BLUE_STATE_MODES,BLUE_STATE_LABELS,blueStateMatches} from './blue-state-filter';
import {useState} from 'react';
import {miniCloudPoints} from './mini-ichimoku';
import {miniEmaPoints} from './mini-ema224';
import {miniLineOverlays,type MiniLinePoint,type MiniLineOverlay} from './mini-line-role.mjs';
import {observedCandleWindow} from './observed-candles';
import type {PriceCompare} from './price-compare';
const label=(id:string)=>id.startsWith('MA')?id.slice(2)+'일선':id.replace(/^BB/,'B').replace('_LOW',' 하단').replace('_HIGH',' 상단').replace('_MID',' 중심').replace('_ALT',' (대체)');
const color=(phase:MiniLinePoint['phase'])=>({BEFORE:'#ad8044',AFTER:'#3c70bb',SUPPORT_FLIP:'#258568',SUPPORT_REACTION:'#258568',FAILED:'#9b5060'}[phase]);
const shape=(s:MiniLinePoint['shape'])=>({CLEAN_BULL:'깔끔한 양봉',DOJI:'십자캔들',OTHER:'기타 캔들'}[s]);
const openPosition=(s:NonNullable<MiniLineOverlay['firstOpen']>['position'])=>({FULL:'완전 안착',BODY_TOUCH:'몸통 안착·선 접촉',CLOSE_AT:'선 위 시가·종가 접촉',CLOSE_BELOW:'선 위 시가·종가 이탈'}[s]);
export default function ObservedPriceMiniChart({data,baseline,today,day,prior,lineSeed,cloudSeed,emaSeed,g80,g80Status,historical=false,historicalHorizon,provisionalContext,provisional=false}:{data?:PriceCompare;baseline?:number|null;today:string;day:string;prior?:unknown;lineSeed?:unknown;cloudSeed?:unknown;emaSeed?:unknown;g80?:unknown;g80Status?:unknown;historical?:boolean;historicalHorizon?:number;provisionalContext?:unknown;provisional?:boolean}){
 const [choice,setChoice]=useState<string|null>(null);
 const [showCloud,setShowCloud]=useState(true);
 const [showEma,setShowEma]=useState(false);
 const [showB20,setShowB20]=useState(true);
 const path=data?.day===day?data.mini_path:undefined,repeat=data?.day===day?data.repeat_mini_path:undefined;
 const verifiedPrior=g80Status==='READY'?g80Prior(g80,day,baseline,prior):prior;
 const context=provisional?validatedContext(provisionalContext,day,baseline??0,true):data?.day===day?validatedContext(data.chart_context_v1,day,baseline??0):null;
 const initial=observedCandleWindow(day,baseline,today,verifiedPrior,path,data,repeat,[],context,historical,provisional);
 const options=initial?miniLineOverlays(lineSeed,initial.candles,day,baseline):[];
 const active=options.find(x=>x.id===choice)||options[0];
 const g80Bars=initial?g80DisplayBars(g80Status==='READY'?g80:undefined,day,baseline,initial.candles,initial.extended?context?.g80_windows:undefined):[];
 const fullG80=(g80 as {bars?:unknown;candidate?:unknown}|undefined);
 const stateBars=g80Status==='READY'&&Array.isArray(fullG80?.bars)?g80MatchingBars(g80,day,baseline,fullG80.bars):[];
 const blueLabels=stateBars.length===11?BLUE_STATE_MODES.filter(m=>m!=='0'&&(m==='1'?fullG80?.candidate===true:blueStateMatches(stateBars,m))).map(m=>BLUE_STATE_LABELS[m]):[];
 const g80Lines=g80Bars.flatMap(b=>[{day:b.t,price:b.blue},{day:b.t,price:b.green},{day:b.t,price:b.legacy}]);
 const comparison=initial?.extended&&context?contextComparison(context,initial.candles):[];
 const b20=comparison.flatMap(p=>p.b20===null?[]:[{day:p.day,price:p.b20}]);
 const b30Valid=!g80Bars.some(b=>{const v=comparison.find(p=>p.day===b.t)?.b30;return v!=null&&Math.abs(v-b.legacy)>Math.max(1e-7,Math.abs(b.legacy)*1e-9)});
 const b30=b30Valid?comparison.flatMap(p=>p.b30===null||g80Bars.some(b=>b.t===p.day)?[]:[{day:p.day,price:p.b30}]):[];
 const archivedCloud=initial?miniCloudPoints(cloudSeed,initial.candles,day,baseline):[];
 const contextCloud=comparison.flatMap(p=>p.upper===null||p.lower===null?[]:[{day:p.day,offset:initial!.candles.find(b=>b.t===p.day)!.offset,upper:p.upper,lower:p.lower}]);
 const cloudAgrees=!archivedCloud.some(a=>{const b=contextCloud.find(p=>p.day===a.day);return b&&(['upper','lower'] as const).some(k=>Math.abs(a[k]-b[k])>Math.max(1e-7,Math.abs(a[k])*1e-9));});
 const cloud=cloudAgrees&&contextCloud.length>=archivedCloud.length?contextCloud:archivedCloud;
 const cloudPrices=showCloud?cloud.flatMap(p=>[{day:p.day,price:p.upper},{day:p.day,price:p.lower}]):[];
 const comparisonPrices=[...(showB20?b20:[]),...b30];
 const ema=initial?miniEmaPoints(emaSeed,initial.candles,day,baseline):[];
 const emaPrices=showEma?ema:[];
 const plot=active||g80Lines.length||cloudPrices.length||emaPrices.length||comparisonPrices.length?observedCandleWindow(day,baseline,today,verifiedPrior,path,data,repeat,[...(active?.points||[]),...g80Lines,...cloudPrices,...emaPrices,...comparisonPrices],context,historical,provisional):initial;
 if(!plot)return <small className="observed-candle-empty">{provisional?'장중 저장 차트 검증 자료 미확보':'발견 전후 확정 일봉 미확보'}</small>;
 const marker=plot.marker;
 const studyEnd=historical&&historicalHorizon!==undefined?plot.candles.find(b=>b.offset===historicalHorizon):undefined;
 const showStudyEnd=studyEnd&&plot.after>studyEnd.offset;
 const extra=plot.priceHeight-83;
 const lastLabel=plot.dateLabels.at(-1);
 const markerDateY=marker&&lastLabel&&marker.x-lastLabel.x<38&&lastLabel.row===1?126+extra:138+extra;
 const markerCaptionY=marker&&Math.abs(marker.x-plot.discoveryX)<25?105+extra:114+extra;
 const coords=new Map(plot.candles.map(b=>[b.t,b]));
 const linePoints=(active?.points||[]).flatMap(p=>{const b=coords.get(p.day);return b?[{...p,x:b.x,offset:b.offset,y:17+plot.priceHeight*(plot.scaleMax-p.price)/(plot.scaleMax-plot.scaleMin)}]:[]});
 const g80Points=g80Bars.flatMap(b=>{const c=coords.get(b.t);return c?[{...b,x:c.x,offset:c.offset,wickTop:c.wickTop,wickBottom:c.wickBottom}]:[]});
 const gy=(v:number)=>17+plot.priceHeight*(plot.scaleMax-v)/(plot.scaleMax-plot.scaleMin);
 const cloudCoords=showCloud?cloud.flatMap(p=>{const c=coords.get(p.day);return c?[{...p,x:c.x}]:[]}):[];
 const lineCoords=(points:{day:string;price:number}[])=>points.flatMap(p=>{const c=coords.get(p.day);return c?[{...p,x:c.x,offset:c.offset}]:[];});
 const b20Coords=showB20?lineCoords(b20):[];
 const b30Coords=lineCoords([...b30,...g80Bars.map(b=>({day:b.t,price:b.legacy}))].sort((a,b)=>a.day.localeCompare(b.day)));
 const emaCoords=emaPrices.flatMap(p=>{const c=coords.get(p.day);return c?[{...p,x:c.x}]:[];});
 const status=active?.lastState==='FAILED'?'종가 재이탈':active?.lastState==='SUPPORT_FLIP'?'저항 → 지지 반응':active?.lastState==='SUPPORT_REACTION'?'지지 반응':active?.fullStreak?'완전 안착 '+active.fullStreak+'봉':active?.lastPosition==='BODY_TOUCH'?'몸통 안착':'지지 확인 대기';
 const title=plot.candles.map(b=>b.t+' 시가 '+b.o+' 고가 '+b.h+' 저가 '+b.l+' 종가 '+b.c).join(' · ');
 return <figure className="observed-price-mini">
  <figcaption><span>{provisional?'전일까지 저장 일봉 + 당일 잠정봉':historical?(showStudyEnd?'연구 + 후속 일봉':'연구 종료일까지 일봉'):'발견 전후 일봉'} · {plot.candles.length}봉</span><small>이전 {plot.before} · {provisional?'잠정':'발견'} 1 · 이후 {plot.after}{plot.repeatHits.length>1?' · 구간 내 검색 '+plot.repeatHits.length+'회':''}</small></figcaption>
  {plot.candles.length<30&&!historical&&<small className="price-summary-same-day">30봉 목표 · 확인된 자료 {plot.candles.length}봉만 표시{!context?' · 확장 이력 미확보':''}</small>}
  {(cloud.length>0||ema.length>0||b20.length>0)&&<div className="observed-line-control" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   {cloud.length>0&&<label title="일목 9·26·52, +25 저장봉 이동 · 연구용 · 실제 거래일 연속성 및 수정주가 독립 검증 전"><input type="checkbox" checked={showCloud} onChange={e=>setShowCloud(e.target.checked)}/>구름대</label>}
   {b20.length>0&&<label title="종가 SMA20+2σ(모집단), +26봉 이동 · 표시 비교용"><input type="checkbox" checked={showB20} onChange={e=>setShowB20(e.target.checked)}/>B20 비교선</label>}
   {ema.length>0&&<label title={'EMA224 · 전체 저장 이력 첫 종가 시드 · '+ema.find(p=>p.offset===0)?.history+'봉 · HTS 장기 초기값·수정주가 미검증'}><input type="checkbox" checked={showEma} onChange={e=>setShowEma(e.target.checked)}/>EMA224</label>}
   <small>{cloud.length>0?'9·26·52 / +25 · ':''}연구용{showEma&&ema.length>0?' · 저장 이력 기준':''}</small>
  </div>}
  {active&&<div className="observed-line-control" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
   <label><span>기준선</span><select aria-label="미니차트 기준선 선택" value={active.id} onChange={e=>setChoice(e.target.value)}>{options.map(x=><option key={x.id} value={x.id}>{label(x.id)}{x.role==='RESISTANCE_BREAK'?' · 저항 돌파':''}</option>)}</select></label>
   <strong style={{color:color(active.lastState)}}>{status}</strong>
  </div>}
  <svg viewBox={`0 0 ${plot.viewWidth} ${(g80Points.length?172:144)+extra}`} role="img" aria-label={title+' · 발견일 '+day+(provisional?' · 마지막 봉 KIS 잠정':historical?(showStudyEnd?' · 연구 구간과 후속 저장 일봉':' · 연구 종료일까지 저장 일봉'):' · 저장 일봉과 별도 최신 관측')} className={'observed-price-plot'+(g80Points.length?' g81-overlay-plot':'')+(plot.extended?' g151-context-plot':'')}>
   <line x1="5" x2={plot.viewWidth-5} y1={plot.zeroY} y2={plot.zeroY} stroke="#a4b1c1" strokeDasharray="3 4"/>
   <rect x={plot.discoveryX-plot.bodyWidth} y="13" width={plot.bodyWidth*2} height={92+extra} rx="3" fill="#dce8ff" opacity=".65"/>
   {showStudyEnd&&<g><title>연구 종료 D+{historicalHorizon} · {studyEnd.t} · 이후는 별도 관찰</title><line x1={studyEnd.x} x2={studyEnd.x} y1="13" y2={105+extra} stroke="#a16b26" strokeDasharray="3 3"/><text x={studyEnd.x} y="11" textAnchor="middle" fontSize="9" fill="#a16b26">D+{historicalHorizon}</text></g>}
   {cloudCoords.map((p,i)=>{const q=cloudCoords[i-1];return q&&q.offset+1===p.offset?<path key={'cloud-'+p.day} d={`M${q.x} ${gy(q.upper)} L${p.x} ${gy(p.upper)} L${p.x} ${gy(p.lower)} L${q.x} ${gy(q.lower)} Z`} fill="#72c9e6" fillOpacity=".28"/>:null;})}
   {cloudCoords.map((p,i)=>{const q=cloudCoords[i-1];return q&&q.offset+1===p.offset?<g key={'cloud-edges-'+p.day}><line x1={q.x} x2={p.x} y1={gy(q.upper)} y2={gy(p.upper)} stroke="#58a7c1" strokeWidth=".9"/><line x1={q.x} x2={p.x} y1={gy(q.lower)} y2={gy(p.lower)} stroke="#58a7c1" strokeWidth=".9"/><line x1={q.x} x2={p.x} y1={gy((q.upper+q.lower)/2)} y2={gy((p.upper+p.lower)/2)} stroke="#458ca4" strokeDasharray="2 3" strokeWidth=".8"/></g>:null})}
   {cloudCoords.map(p=><g key={'cloud-bounds-'+p.day}><title>{p.day} · 일목 구름대 상단 {p.upper.toLocaleString('ko-KR',{maximumFractionDigits:2})}원 · 하단 {p.lower.toLocaleString('ko-KR',{maximumFractionDigits:2})}원</title><line x1={p.x} x2={p.x} y1={gy(p.upper)} y2={gy(p.lower)} stroke="#72c9e6" strokeOpacity=".6" strokeWidth="1.3"/></g>)}
   {plot.repeatHits.filter(h=>!h.selected).map(h=><g key={h.day}><title>{h.day} · 검색 {h.index}회차 · {h.price.toLocaleString('ko-KR')}원 · {h.signals.join(', ')}</title><line x1={h.x} x2={h.x} y1="13" y2={105+extra} stroke="#bb8619" strokeDasharray="2 3" opacity=".8"/><circle cx={h.x} cy="8" r="3" fill="#bb8619"/></g>)}
   {emaCoords.map((p,i)=>{const q=emaCoords[i-1];return q&&q.offset+1===p.offset?<line key={'ema224-'+p.day} x1={q.x} x2={p.x} y1={gy(q.price)} y2={gy(p.price)} stroke="#414955" strokeWidth="2.1"><title>{p.day} · EMA224 {p.price.toLocaleString('ko-KR',{maximumFractionDigits:2})}원 · {p.history} 저장봉</title></line>:<circle key={'ema224-'+p.day} cx={p.x} cy={gy(p.price)} r="1.7" fill="#414955"/>;})}
   {linePoints.map((p,i)=>{const prev=linePoints[i-1];return prev&&p.offset===prev.offset+1?<line key={'line-'+p.day} x1={prev.x} x2={p.x} y1={prev.y} y2={p.y} stroke={active?.id.startsWith('BB')?'#e99132':color(p.phase)} strokeWidth="2" strokeDasharray={active?.id.startsWith('BB')||p.phase==='AFTER'?'4 2':undefined}/>:null})}
   {([['B20',b20Coords,'#8757c5'],['B30',b30Coords,'#e99132']] as const).flatMap(([name,points,c])=>points.map((p,i)=>{const q=points[i-1];return q&&q.offset+1===p.offset?<line key={name+p.day} x1={q.x} x2={p.x} y1={gy(q.price)} y2={gy(p.price)} stroke={c} strokeWidth="1.4" strokeDasharray="3 3"><title>{p.day} · {name} {p.price.toFixed(2)}원</title></line>:<circle key={name+p.day} cx={p.x} cy={gy(p.price)} r="1.3" fill={c}/>;}))}
   {(['blue','green'] as const).flatMap((k,i)=>g80Points.map((p,j)=>{const q=g80Points[j-1];return q&&q.offset+1===p.offset?<line key={'g80-'+k+p.t} x1={q.x} x2={p.x} y1={gy(q[k])} y2={gy(p[k])} stroke={['#3265d8','#26864b'][i]} strokeWidth="1.8" strokeDasharray={i===1?undefined:'3 3'}/>:<circle key={'g80-point-'+k+p.t} cx={p.x} cy={gy(p[k])} r="1.7" fill={['#3265d8','#26864b'][i]}/> }))}
   {plot.candles.map(b=>{const color=b.c>=b.o?'#e34055':'#2671e8';return <g key={b.t}>
    <title>{b.t} · 시 {b.o.toLocaleString('ko-KR')} · 고 {b.h.toLocaleString('ko-KR')} · 저 {b.l.toLocaleString('ko-KR')} · {provisional&&b.t===day?'관측가':'종'} {b.c.toLocaleString('ko-KR')}</title>
    <line x1={b.x} x2={b.x} y1={b.wickTop} y2={b.wickBottom} stroke={color} strokeWidth="1.3" strokeDasharray={provisional&&b.t===day?'2 2':undefined}/>
    <rect x={b.x-plot.bodyWidth/2} y={b.top} width={plot.bodyWidth} height={Math.max(1.3,b.bottom-b.top)} fill={provisional&&b.t===day?'none':color} stroke={provisional&&b.t===day?color:undefined} strokeDasharray={provisional&&b.t===day?'2 2':undefined} rx=".5"/>
   </g>})}
   {g80Points.map(p=><g key={'g80-marker-'+p.t}><title>{p.t} · {p.doji?'도지 · ':''}{p.short?'짧은 몸통 · ':''}{p.narrow?'좁은 변동폭 · ':''}{p.quiet?'압축·거래량 감소':''}</title>{(p.short||p.narrow||p.doji)&&<path d={`M${p.x} ${Math.max(2,p.wickTop-7)} l3 3 -3 3 -3 -3 Z`} fill="#c79526"/>}{p.quiet&&<circle cx={p.x} cy={Math.min(108+extra,p.wickBottom+4)} r="2.7" fill="#26864b"/>}<rect x={p.x-3} y={146+extra} width="6" height="7" fill={p.active?'#35996b':'#cbd5e1'}/><rect x={p.x-3} y={156+extra} width="6" height="7" fill={p.ripe?'#dc4545':'#cbd5e1'}/></g>)}
   {linePoints.filter(p=>p.event||linePoints.length===1).map(p=><g key={'event-'+p.day}><title>{p.day} · {active?label(active.id):''} {p.price.toLocaleString('ko-KR',{maximumFractionDigits:2})}원 · {p.event==='SUPPORT'?'지지 반응':p.event==='FAIL'?'종가 재이탈':p.event==='OPEN'?'최초 시가 위':p.event==='RESISTANCE'?'과거 저항 반응':'발견일 기준선'}</title><circle cx={p.x} cy={p.y} r={p.event==='SUPPORT'||p.event==='FAIL'?4:3} fill={color(p.phase)} stroke="#fff" strokeWidth="1"/></g>)}
   {marker&&<g>
    <title>{marker.day} · {marker.quote?'KIS 저장 시세 (잠정)':'확정 종가'} · {marker.price.toLocaleString('ko-KR')}원{marker.at?' · '+marker.at:''}</title>
    {marker.detached&&<line x1={plot.boundary} x2={plot.boundary} y1="13" y2={104+extra} stroke="#a4b1c1" strokeDasharray="2 4"/>}
    {marker.provisional&&<g stroke={marker.provisional.c>=marker.provisional.o?'#e34055':'#2671e8'} strokeWidth="1.4" strokeDasharray="2 2">
     <line x1={marker.x} x2={marker.x} y1={marker.provisional.wickTop} y2={marker.provisional.wickBottom}/>
     <rect x={marker.x-4.5} y={marker.provisional.top} width="9" height={Math.max(1.3,marker.provisional.bottom-marker.provisional.top)} fill="none"/>
    </g>}
    <circle cx={marker.x} cy={marker.y} r="3.8" fill="#d97706" stroke="#fff" strokeWidth="1"/>
    {marker.detached&&<><text x={marker.x} y={markerCaptionY} fontSize="9" textAnchor="middle" fill="#b56b08">{marker.quote?'잠정':'최근'}</text><text x={marker.x} y={markerDateY} fontSize="9" textAnchor="middle" fill="#64748b">{marker.day.slice(5).replace('-','/')}</text></>}
   </g>}
   <path d={`M${plot.discoveryX-4} 6 L${plot.discoveryX+4} 6 L${plot.discoveryX} 12 Z`} fill="#245fe2"/>
   <text x={plot.discoveryX} y={114+extra} textAnchor="middle" fontSize="9" fill="#245fe2">{provisional?'잠정':'발견'}</text>
   {plot.dateLabels.map(label=><g key={label.day}>
    <title>{label.day}</title>
    <text x={label.x} y={label.row===0?126+extra:138+extra} textAnchor="middle" fontSize="10" fill={label.discovery?'#245fe2':'#64748b'} fontWeight={label.discovery?600:400}>{label.day.slice(5).replace('-','/')}</text>
   </g>)}
  </svg>
  <div className="observed-price-legend"><span>발견가 기준선</span><span><i className="observed-candle-up"/>양봉</span><span><i className="observed-candle-down"/>음봉</span><span>저장봉 기준</span>{showStudyEnd&&<span>┄ 연구 종료 D+{historicalHorizon} · 이후 참고</span>}{provisional&&<span>점선 빈 몸통: 당일 KIS 미확정</span>}{plot.repeatHits.length>0&&<span>● 골드: 다른 검색일 · 파랑: 선택일</span>}{marker&&<span>● 최근 확인가{marker.provisional?' · 점선 잠정봉':''}</span>}</div>
  {(b20Coords.length>0||b30Coords.length>0||cloudCoords.length>0)&&<div className="observed-price-legend">{b20Coords.length>0&&<span style={{color:'#8757c5'}}>┄ B20 비교 ({b20Coords.length}봉)</span>}{b30Coords.length>0&&<span style={{color:'#e99132'}}>┄ B30 ({b30Coords.length}봉)</span>}{cloudCoords.length>0&&<span style={{color:'#458ca4'}}>구름대 상·하단 / 중심 ({cloudCoords.length}봉)</span>}</div>}
  {g80Points.length>0&&<div className="observed-price-legend"><span style={{color:'#3265d8'}}>┄ 신규 파란점선</span><span style={{color:'#26864b'}}>━ EMA112</span><span style={{color:'#c79526'}}>◆ 도지·짧은 봉</span><span style={{color:'#26864b'}}>● 압축+거래량 감소</span><span>하단 녹색·빨강 수박 후보 · 저장 G80 일치 {g80Points.length}봉 · {provisional?'전일까지 확정 G80만 · 당일 미판정':'검색 판정은 발견일 고정'} · 공구리 미확인</span>{blueLabels.length>0&&<span title={'발견일 '+day+' · 연구용 관찰 · '+blueLabels.join(' · ')}>발견일: {blueLabels.join(' · ')}</span>}</div>}
  {!b30Valid&&<small className="price-summary-same-day">B30 재계산과 저장 연구선 불일치 · 보관선만 표시</small>}
  {!cloudAgrees&&<small className="price-summary-same-day">구름대 원본·확장 이력 불일치 · 기존 보관 구간만 표시</small>}
  {cloud.length===0&&(!historical||context)&&<small className="price-summary-same-day">구름대 계산 이력 미확보 (52+25 저장봉 필요 · 가격 불일치·단절 시 제외)</small>}
  {provisional?<small className="price-summary-same-day">수박·파란점선: {g80Points.length?'전일까지 검증된 구간만 표시':'전일 검증 자료 미확보'} · 당일 미판정</small>:!g80Points.length&&<small className="price-summary-same-day">수박·파란점선: {g80Status==='READY'?'차트 가격 기준 불일치':g80Status==='PRICE_BASIS_MISMATCH'?'가격 기준 불일치':g80Status==='HASH_MISMATCH'?'저장 해시 불일치':g80Status==='INVALID'?'저장 자료 형식 불일치':g80Status==='NOT_COLLECTED'?'해당 날짜·종목 자료 미수집':'검증 자료 미확보'}</small>}
  {active&&<div className="observed-line-status">
   <div><span>발견일 역할</span><b>{active.role==='RESISTANCE_BREAK'?'기존 저항 돌파':active.role==='SUPPORT_RECLAIM'?'지지선 회복':active.role==='SUPPORT_REACTION'?'지지 반응':'기준선 관찰'}</b></div>
   {active.firstOpen&&<div><span>{active.firstOpen.day.slice(5)} 최초 올라타기</span><b>{openPosition(active.firstOpen.position)} · {shape(active.firstOpen.shape)}</b></div>}
   {active.supportDay&&<div><span>{active.supportDay.slice(5)} 지지 반응</span><b>{active.role==='RESISTANCE_BREAK'?'저항 → 지지':'지지 반응 확인'}</b></div>}
   {active.failedDay&&<div><span>{active.failedDay.slice(5)} 재이탈</span><b>종가 기준 이탈 · 전환 관찰 종료</b></div>}
   <details className="g142-help" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>기준선 계산 및 표식 설명 ⓘ</summary><small>기준선 {active.asof} 확정 저장봉까지{active.partial?' · 이후 연속 자료 미확인':''}. 기존 BB 점선은 주황 고정 · 이벤트 표식은 주황 발견 전 / 파랑 돌파 후 / 녹색 지지 / 자주 재이탈. 안착과 지지는 별개이며 예측력 미검증.</small>
   <small>시가 위치는 당일 확정 기준선과 비교(이평·ENV는 당일 종가 포함). 거래일 연속성·기업행위 독립 검증 전.</small></details>
  </div>}
  {!active&&lineSeed!=null&&<small className="price-summary-same-day">기준선 계산 이력 또는 일치 근거 부족</small>}
  {marker&&<small className="price-summary-same-day">{marker.day} {marker.price.toLocaleString('ko-KR')}원 · {marker.quote?'KIS 저장 잠정 시세':'확정 종가'}{marker.at?' · 수신 '+new Date(marker.at).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',hour12:false}):''}{marker.detached?' · 별도 관측 (확정 연속봉 아님)':''}</small>}
  {plot.missing>0&&<small className="price-summary-same-day">{plot.extended||plot.repeatHits.length?'기간 내':'이후'} 미확보 {plot.missing}봉 · 빈 칸 유지</small>}
  {plot.repeatHistory.length>0&&<details className="repeat-mini-history" onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><summary>검색 이력 {plot.repeatHistory.length}회 · 차트 내 {plot.repeatHits.length}회 · {plot.repeatStart}~{plot.repeatEnd}</summary>
   {plot.repeatHistory.map(h=><div key={h.day} className={h.selected?'repeat-mini-selected':''}><span>{h.index}. {h.day}{h.selected?' · 선택일':''}</span><strong>{h.price.toLocaleString('ko-KR')}원</strong><small>{h.signals.join(' · ')}</small></div>)}
   <small>저장된 확정 패턴 일치 기록만 표시 · 현재 검색 필터와 같지 않을 수 있음 · 누락일의 검색 여부 미확인</small>
  </details>}
 </figure>;
}
