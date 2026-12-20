import PostPeakWickObservation from './PostPeakWickObservation';
import {g80DisplayBars} from './g80-mini-overlay';
import {displayComparisonLines,validatedContext} from './mini-chart-context';
import {SearchRhythmPanel} from './RhythmObservationPanel';
import {useEffect,useMemo,useRef,useState} from 'react';
import {dailySupplyProfile} from './supply-profile';
import SupplyProfilePanel from './SupplyProfilePanel';
import {CandlestickSeries,HistogramSeries,LineSeries,createChart,createSeriesMarkers, type IChartApi, type Time} from 'lightweight-charts';
import ZoneReactionPanel, {type ZoneReactionStats} from './ZoneReactionPanel';
import {fillLegacyPriceLines,EXTRA_PRICE_LINES,type ExtraPriceLine} from './chart-price-lines';
import './stock-chart.css';

const API=(import.meta.env.VITE_API_BASE||'https://blue-signal-lab-api-v2.ehdud6728.workers.dev').replace(/\/+$/,'');
type Bar=Partial<Record<ExtraPriceLine,number|null>> & {t:string;o:number;h:number;l:number;c:number;v:number;r:number|null;rs:number|null;sk:number|null;sd:number|null;m:number|null;ms:number|null;env20:number|null;env40:number|null;bb40:number|null;ma112?:number|null;ma224?:number|null};
type CaseRow={signal_day:string;entry_day:string;exit_day:string;return_pct:number};
type Horizon={n:number;up_pct:number|null;down_pct:number|null;mean_return_pct:number|null;median_return_pct:number|null;mean_mae_pct:number|null;mean_mfe_pct:number|null;small_sample:boolean;holdout?:{n:number;up_pct:number;mean_return_pct:number}|null;cases?:CaseRow[]};
type Setup={code:string;label:string;factors:string[];factor_count:number;total_signals_seen:number;horizons:Record<string,Horizon>;quality:'EXPLORATORY'|'INSUFFICIENT_SAMPLE';up_lift_vs_baseline_10d_pp:number|null};
type Stats={zone_reaction?:ZoneReactionStats;version:string;asof:string;status:string;history_start:string|null;history_end:string;method?:string;limitations?:string[];active_factors?:{code:string;label:string}[];candidate_count?:number;eligible_candidate_count?:number;baseline?:Record<string,Horizon>;sector_lag?:{status:string;reason?:string};setups:Setup[]};
type Payload={status:string;storage?:string;basis?:string;code?:string;day?:string;baseline?:number;chart?:{bars:Bar[];asof:string;corporate_action_status?:string;price_adjusted?:boolean};stats?:Stats;message?:string};
type LineCandidate={signal:string;price:number};
type Props={provisionalSnapshot?:string;code:string;day:string;name:string;supplyPrice?:number|null;supplyGrade?:string;lineCandidates?:LineCandidate[];highlightThreshold?:number|null;highlightSamplesMin?:number;analysisMode?:boolean;researchBackend?:'turso'|'d1';discoveryClose?:number|null;g80?:unknown;chartContext?:unknown};

function useChartResize(container:React.RefObject<HTMLDivElement|null>, fn:(element:HTMLDivElement)=>IChartApi, deps:unknown[]){
  useEffect(()=>{
    const el=container.current;if(!el)return;
    const chart=fn(el);
    const obs=new ResizeObserver(entries=>{for(const e of entries){
      if(e.contentRect.width>0)chart.applyOptions({width:Math.max(280,Math.floor(e.contentRect.width))});
    }});
    obs.observe(el);
    return ()=>{obs.disconnect();chart.remove();};
  // Only rerender on new immutable bar snapshot or chart selection.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },deps);
}
const time=(d:string):Time=>d as Time;
function mk(el:HTMLDivElement,height:number){return createChart(el,{width:Math.max(280,el.clientWidth),height,
  layout:{background:{color:'#ffffff'},textColor:'#74829a',fontSize:10},
  grid:{vertLines:{color:'#f2f5fa'},horzLines:{color:'#f2f5fa'}},
  timeScale:{borderColor:'#dde6f2',timeVisible:false,fixLeftEdge:true,fixRightEdge:true},
  rightPriceScale:{borderColor:'#e2e9f3'},
  crosshair:{vertLine:{color:'#b1c8ed'},horzLine:{color:'#b1c8ed'}}});}

function PriceChart({bars:rawBars,day,lineCandidates,allowLegacy,displayOnly=false,g80,chartContext}:{bars:Bar[];day:string;lineCandidates?:LineCandidate[];allowLegacy:boolean;displayOnly?:boolean;g80?:unknown;chartContext?:unknown}){
  const {bars,reconstructed}=useMemo(()=>fillLegacyPriceLines(rawBars,allowLegacy),[rawBars,allowLegacy]);
  const ref=useRef<HTMLDivElement>(null);
  // Keep the important moving averages visible, but hide the far-away BLUE40
  // band and multiple static price levels until selected. This protects the
  // candle scale on a narrow phone screen.
  const [layers,setLayers]=useState({env20:true,env20Lower:true,env40:false,ma112:true,ma224:true,bb40:false,bb20:false,bb20Lower:false,bb30:true,bb30Lower:true,bb40Lower:false,ma50:false,ma60:false,supply:false,candidates:false});
  const toggle=(k:keyof typeof layers)=>setLayers(v=>({...v,[k]:!v[k]}));
  const last=bars[bars.length-1];
  const volumeProfile=useMemo(()=>displayOnly?null:dailySupplyProfile(bars),[bars,displayOnly]);
  const researchBars=useMemo(()=>{const base=bars.find(b=>b.t===day)?.c;const context=validatedContext(chartContext,day,base??0);return g80DisplayBars(g80,day,base,bars,context?.g80_windows)},[g80,day,bars,chartContext]);
  const [viewBars,setViewBars]=useState<60|90|'all'>(90);
  const [showB20,setShowB20]=useState(true),[showB30,setShowB30]=useState(true),[showCloud,setShowCloud]=useState(true);
  const comparisons=useMemo(()=>displayComparisonLines(bars,bars.map(b=>b.t)),[bars]);
  const compareByDay=useMemo(()=>new Map(comparisons.map(b=>[b.day,b])),[comparisons]);
  const b30Agrees=!researchBars.some(b=>{const v=compareByDay.get(b.t)?.b30;return v!=null&&Math.abs(v-b.legacy)>Math.max(1e-7,Math.abs(b.legacy)*1e-9)});
  const oldByDay=useMemo(()=>new Map(researchBars.map(b=>[b.t,b.legacy])),[researchBars]);
  const [showResearchBlue,setShowResearchBlue]=useState(true),[showResearchEma,setShowResearchEma]=useState(true);
  const hasLegacyB20=!displayOnly&&bars.some(b=>typeof b.bb20==='number'&&b.bb20>0),hasLegacyB30=!displayOnly&&bars.some(b=>typeof b.bb30==='number'&&b.bb30>0);
  const hasMA112=bars.some(b=>typeof b.ma112==='number'&&Number.isFinite(b.ma112)&&b.ma112>0);
  const hasMA224=bars.some(b=>typeof b.ma224==='number'&&Number.isFinite(b.ma224)&&b.ma224>0);
  const hasEnv20=bars.some(b=>typeof b.env20==='number'&&Number.isFinite(b.env20)&&b.env20>0);
  const fmt=(n:number|null|undefined)=>n==null||!Number.isFinite(n)?'—':Math.round(n).toLocaleString('ko-KR')+'원';
  const candidates=(lineCandidates||[]).filter(x=>Number.isFinite(x.price)&&x.price>0).slice(0,3);
  useChartResize(ref,el=>{
    const chart=mk(el,300);
    const candles=chart.addSeries(CandlestickSeries,{upColor:'#e34055',downColor:'#2671e8',borderVisible:false,
      wickUpColor:'#e34055',wickDownColor:'#2671e8',priceLineVisible:false});
    candles.setData(bars.map(b=>({time:time(b.t),open:b.o,high:b.h,low:b.l,close:b.c})));
    if(bars.some(b=>b.t===day))createSeriesMarkers(candles,[{time:time(day),position:'belowBar',shape:'arrowUp',color:'#245fe2',text:''}]);
    const addLevel=(p:number,color:string)=>{
      if(p>0) candles.createPriceLine({price:p,color,title:'',axisLabelVisible:false,
        lineWidth:1,lineStyle:2});
    };
    if(layers.supply&&volumeProfile?.reference)addLevel(volumeProfile.reference.price,'#e5a13c');
    if(layers.candidates)candidates.forEach((x,i)=>addLevel(x.price,['#2262df','#5f87e3','#90b1f5'][i]));
    for(const [field,color,enabled] of [
      ['env20','#21a786',layers.env20],['env40','#845bd6',layers.env40],
      ['ma112','#d65d64',layers.ma112],['ma224','#af5da3',layers.ma224],
      ...EXTRA_PRICE_LINES.map(line=>[line.field,line.color,layers[line.field]] as const),['bb40','#f28d2f',layers.bb40]
    ] as const){
      if(!enabled)continue;
      const points=bars.filter(b=>typeof b[field]==='number'&&Number.isFinite(b[field])&&(b[field] as number)>0)
        .map(b=>({time:time(b.t),value:b[field] as number}));
      if(!points.length)continue;
      const line=chart.addSeries(LineSeries,{color,lineWidth:2,lineStyle:field.endsWith('Lower')?2:0,priceLineVisible:false,lastValueVisible:false});
      line.setData(points);
    }
    for(const [field,color,enabled] of [['blue','#285cc8',showResearchBlue],['green','#218c65',showResearchEma]] as const){
      if(!enabled||!researchBars.length)continue;
      const line=chart.addSeries(LineSeries,{color,lineWidth:2,lineStyle:field==='blue'?2:0,priceLineVisible:false,lastValueVisible:false});
      line.setData(researchBars.map(b=>({time:time(b.t),value:b[field]})));
    }
    const compareLine=(field:'b20'|'b30'|'upper'|'lower'|'mid',color:string,enabled:boolean)=>{
      if(!enabled)return;
      const points=bars.map(b=>{const p=field==='b30'?(oldByDay.get(b.t)??(b30Agrees?compareByDay.get(b.t)?.b30:null)):compareByDay.get(b.t)?.[field];return p!=null?{time:time(b.t),value:p}:{time:time(b.t)}});
      if(!points.some(p=>'value'in p))return;
      chart.addSeries(LineSeries,{color,lineWidth:1,lineStyle:field==='upper'||field==='lower'?0:2,priceLineVisible:false,lastValueVisible:false}).setData(points);
    };
    compareLine('b20','#8757c5',showB20&&!(layers.bb20&&hasLegacyB20));
    compareLine('b30','#e99132',showB30&&(!hasLegacyB30||!layers.bb30));
    compareLine('upper','#58a7c1',showCloud);compareLine('lower','#58a7c1',showCloud);compareLine('mid','#458ca4',showCloud);
    if(layers.env20Lower){
      const lower=bars.filter(b=>typeof b.env20==='number'&&Number.isFinite(b.env20)&&b.env20>0)
        .map(b=>({time:time(b.t),value:b.env20!*0.8}));
      if(lower.length){
        const line=chart.addSeries(LineSeries,{color:'#0f93b3',lineWidth:2,priceLineVisible:false,lastValueVisible:false});
        line.setData(lower);
      }
    }
    if(viewBars==='all'||bars.length<=viewBars)chart.timeScale().fitContent();else chart.timeScale().setVisibleLogicalRange({from:bars.length-viewBars,to:bars.length-1});
    return chart;
  },[bars,day,volumeProfile,lineCandidates,layers.env20,layers.env20Lower,layers.env40,layers.ma112,layers.ma224,layers.bb40,layers.bb20,layers.bb20Lower,layers.bb30,layers.bb30Lower,layers.bb40Lower,layers.ma50,layers.ma60,layers.supply,layers.candidates,researchBars,showResearchBlue,showResearchEma,viewBars,showB20,showB30,showCloud,compareByDay,oldByDay,b30Agrees,displayOnly]);
  return <>
    <div className="blue-chart-label">일봉 캔들 · {viewBars==='all'?'전체':Math.min(viewBars,bars.length)+'봉'} 표시</div>
    <div className="blue-layer-tools" role="group" aria-label="표시 봉 수">{([60,90,'all'] as const).map(n=><button type="button" key={n} className={viewBars===n?'on':''} aria-pressed={viewBars===n} onClick={()=>setViewBars(n)}>{n==='all'?'전체':n+'봉'}</button>)}</div>
    <div className="blue-layer-tools" role="group" aria-label="캔들 차트 선 표시 설정">
      <button type="button" aria-pressed={showB20&&!(layers.bb20&&hasLegacyB20)} disabled={!comparisons.some(p=>p.b20!==null)||layers.bb20&&hasLegacyB20} className={showB20&&!(layers.bb20&&hasLegacyB20)?'on':''} onClick={()=>setShowB20(x=>!x)}><i style={{background:'#8757c5'}}/>B20 비교</button>
      {(!hasLegacyB30||!layers.bb30)&&<button type="button" aria-pressed={showB30} disabled={!comparisons.some(p=>p.b30!==null)&&!oldByDay.size} className={showB30?'on':''} onClick={()=>setShowB30(x=>!x)}><i style={{background:'#e99132'}}/>B30 비교</button>}
      <button type="button" aria-pressed={showCloud} disabled={!comparisons.some(p=>p.upper!==null)} className={showCloud?'on':''} onClick={()=>setShowCloud(x=>!x)}><i style={{background:'#58a7c1'}}/>구름대 상·하단/중심</button>
      {researchBars.length>0&&<><button type="button" aria-pressed={showResearchBlue} className={showResearchBlue?'on':''} onClick={()=>setShowResearchBlue(x=>!x)}><i style={{background:'#285cc8'}}/>연구 파란점선</button><button type="button" aria-pressed={showResearchEma} className={showResearchEma?'on':''} onClick={()=>setShowResearchEma(x=>!x)}><i style={{background:'#218c65'}}/>EMA112</button></>}
      {!displayOnly&&<><button type="button" aria-pressed={layers.env20} className={layers.env20?'on':''} onClick={()=>toggle('env20')}><i style={{background:'#21a786'}}/>ENV20</button>
      <button type="button" aria-pressed={layers.env20Lower&&hasEnv20} disabled={!hasEnv20}
        className={layers.env20Lower&&hasEnv20?'on':''} onClick={()=>toggle('env20Lower')}><i style={{background:'#0f93b3'}}/>엔벨하단 -20%</button>
      <button type="button" aria-pressed={layers.env40} className={layers.env40?'on':''} onClick={()=>toggle('env40')}><i style={{background:'#845bd6'}}/>ENV40</button>
      <button type="button" aria-pressed={layers.ma112&&hasMA112} disabled={!hasMA112} title={hasMA112?'112일선 표시 전환':'저장된 일봉에 112일선 자료 없음'} className={layers.ma112&&hasMA112?'on':''} onClick={()=>toggle('ma112')}><i style={{background:'#d65d64'}}/>112일선</button>
      <button type="button" aria-pressed={layers.ma224&&hasMA224} disabled={!hasMA224} title={hasMA224?'224일선 표시 전환':'저장된 일봉에 224일선 자료 없음'} className={layers.ma224&&hasMA224?'on':''} onClick={()=>toggle('ma224')}><i style={{background:'#af5da3'}}/>224일선</button>
      {EXTRA_PRICE_LINES.map(line=>{const has=bars.some(b=>typeof b[line.field]==='number'&&Number.isFinite(b[line.field])&&b[line.field]!>0);return <button key={line.field} type="button" disabled={!has} title={has?line.label:'저장된 이력 부족 또는 미확인'} aria-pressed={layers[line.field]&&has} className={layers[line.field]&&has?'on':''} onClick={()=>toggle(line.field)}><i style={{background:line.color}}/>{line.label}</button>})}
      <button type="button" aria-pressed={layers.bb40} className={layers.bb40?'on':''} onClick={()=>toggle('bb40')}><i style={{background:'#f28d2f'}}/>BLUE40 상단</button>
      {volumeProfile?.reference&&<button type="button" aria-pressed={layers.supply} className={layers.supply?'on':''} onClick={()=>toggle('supply')}><i style={{background:'#e5a13c'}}/>추정 거래량 구간</button>}
      {candidates.length>0&&<button type="button" aria-pressed={layers.candidates} className={layers.candidates?'on':''} onClick={()=>toggle('candidates')}><i style={{background:'#2262df'}}/>돌파선 후보</button>}</>}
    </div>
    <div ref={ref} className="blue-chart-canvas" aria-label="선택한 가격선이 표시된 실제 과거 캔들 차트"/>
    <p className="blue-chart-note">B20 비교: 종가 SMA20+2σ · +26 저장봉 이동. 구름대: 9·26·52 / +25 · 저장봉 기준. 연구용 표시이며 원래 HTS 및 거래일·기업행위 독립 검증 전입니다.{!b30Agrees?' B30 비교 불일치: 검증 보관선 우선.':''}</p>
    {researchBars.length>0&&<p className="blue-chart-note">G80 연구 파란점선·EMA112: 실제 OHLC와 일치한 {researchBars.length}개 보관 봉만 표시합니다. 원형 지표 공식은 미확정입니다.</p>}
    {!displayOnly&&<><div className="blue-chart-legend" aria-label="가격선 범례 및 설명">
      <div><i style={{background:'#21a786'}}/><span><b>ENV20</b> · 최근 20거래일 종가 평균</span><strong>{fmt(last?.env20)}</strong></div>
      <div><i style={{background:'#0f93b3'}}/><span><b>엔벨하단 -20%</b> · ENV20 중심선 × 0.8, 일중 첫 터치 신호와 비교</span><strong>{fmt(last?.env20==null?null:last.env20*.8)}</strong></div>
      <div><i style={{background:'#845bd6'}}/><span><b>ENV40</b> · 최근 40거래일 종가 평균</span><strong>{fmt(last?.env40)}</strong></div>
      <div><i style={{background:'#d65d64'}}/><span><b>112일선</b> · 112거래일 종가 평균</span><strong>{fmt(last?.ma112)}</strong></div>
      <div><i style={{background:'#af5da3'}}/><span><b>224일선</b> · 224거래일 종가 평균</span><strong>{fmt(last?.ma224)}</strong></div>
      {EXTRA_PRICE_LINES.map(line=><div key={line.field}><i style={{background:line.color}}/><span><b>{line.label}</b> · {line.description}{reconstructed.includes(line.field)?' · 일부 보관 봉 재계산':''}</span><strong>{fmt(last?.[line.field])}</strong></div>)}
      <div><i style={{background:'#f28d2f'}}/><span><b>BLUE40 상단</b> · 40일 평균+2σ, 26거래일 이전 값 기준의 이동 밴드</span><strong>{fmt(last?.bb40)}</strong></div>
      {volumeProfile?.reference&&<div><i style={{background:'#e5a13c'}}/><span><b>상단 거래량 구간</b> · 이전 120일 일봉의 가격대별 균등 배분 추정</span><strong>{fmt(volumeProfile.reference.price)}</strong></div>}
      {candidates.length>0&&<div className="blue-chart-candidate-legend"><i style={{background:'#2262df'}}/><span><b>돌파 기준선 후보</b> · 당일 관측값, 추세선 유효성 미검증</span><strong>{candidates.map(x=>`${x.signal}: ${fmt(x.price)}`).join(' / ')}</strong></div>}
    </div>
    <SupplyProfilePanel profile={volumeProfile}/>
    <p className="blue-chart-hint">BLUE30 상·하단 및 112·224일선은 자료가 있으면 기본 표시합니다. BLUE 기본선은 2σ·26봉 이동이며 ALT(1.8σ·20봉 이동)가 아닙니다. 과거 보관 봉 재계산은 저장된 가격만 사용하며 독립 거래일 연속성은 미검증입니다. 이력이 부족하면 선을 표시하지 않습니다. 상단 거래량 구간은 이전 120일 일봉으로 재계산하며, 과거 스캔에 저장된 구형 매물대 기준가와 다를 수 있습니다. 실제 호가·돌파확률은 아닙니다.</p></>}
  </>;
}
function IndicatorChart({bars,type}:{bars:Bar[];type:'volume'|'rsi'|'slow'|'macd'}){
  const ref=useRef<HTMLDivElement>(null);
  useChartResize(ref,el=>{
    const chart=mk(el,type==='volume'?90:125);
    if(type==='volume'){
      const s=chart.addSeries(HistogramSeries,{priceFormat:{type:'volume'},priceLineVisible:false,lastValueVisible:false});
      s.setData(bars.map(b=>({time:time(b.t),value:b.v,color:b.c>=b.o?'#e8959e':'#a2bbee'})));
    } else {
      const fields=type==='rsi'?(['r','rs'] as const):type==='slow'?(['sk','sd'] as const):(['m','ms'] as const);
      fields.forEach((field,i)=>{
        const line=chart.addSeries(LineSeries,{color:i===0?'#3369dd':'#ee9a2b',lineWidth:2,priceLineVisible:false,lastValueVisible:false});
        line.setData(bars.filter(b=>b[field]!=null).map(b=>({time:time(b.t),value:b[field]!})));
      });
      if(type==='rsi'||type==='slow'){
        const guide=chart.addSeries(LineSeries,{color:'#cbd4e2',lineWidth:1,lineStyle:2,lastValueVisible:false,priceLineVisible:false});
        guide.setData(bars.map(b=>({time:time(b.t),value:50})));
      }
    }
    chart.timeScale().fitContent();return chart;
  },[bars,type]);
  const meta=({volume:['거래량',''],rsi:['RSI(14) · 시그널(9)','파랑: RSI / 주황: 시그널'],slow:['Slow Stochastic(14,3,3)','파랑: %K / 주황: %D'],macd:['MACD(12,26,9)','파랑: MACD / 주황: 시그널']} as const)[type];
  return <><div className="blue-chart-label blue-indicator-caption"><span>{meta[0]}</span><small>{meta[1]}</small></div><div ref={ref} className="blue-chart-canvas"/></>;
}
function Evidence({stats,highlightThreshold,highlightSamplesMin}:{stats:Stats;highlightThreshold:number|null;highlightSamplesMin:number}){
  const [days,setDays]=useState<'5'|'10'|'20'>('10');
  const base=stats.baseline?.[days];
  return <div className="blue-evidence">
    <div className="blue-evidence-head"><h4>다중 조건 과거 패턴 검증</h4>
      <div className="blue-horizons">{(['5','10','20'] as const).map(x=><button type="button" key={x} className={days===x?'selected':''} onClick={()=>setDays(x)}>{x}거래일</button>)}</div>
    </div>
    <p className="blue-chart-info">{stats.history_start}~{stats.history_end} · 당일 관측된 돌파/교차 신호 + 거래량·추세·모멘텀·매물대 조건을 자동 조합합니다. 다음 거래일 시가부터 {days}거래일째 종가까지 비교합니다.</p>
    {(stats.active_factors||[]).length>0&&<div className="blue-active-factors">{stats.active_factors!.map(a=><span key={a.code}>{a.label}</span>)}</div>}
    {base&&<p className="blue-chart-info">같은 종목의 단순 거래일 기준선 ({days}거래일): 표본 {base.n}건 · 상승 {base.up_pct==null?'—':base.up_pct+'%'} · 평균 수익률 {base.mean_return_pct==null?'—':base.mean_return_pct+'%'}. 시장·업종 벤치마크는 아닙니다.</p>}
    <p className="r159-order-note">상승 비율 → 중앙 수익률 → 평균 수익률 순 · 선택한 최소 표본 수 우선 · 3~7건은 소표본 주의 · 과거 사례를 눌러 날짜 확인</p>
    {stats.setups.length?<div className="r159-pattern-list">{[...stats.setups].sort((a,b)=>{
      const x=a.horizons[days],y=b.horizons[days];
      const validX=x.n>=highlightSamplesMin&&x.up_pct!==null,validY=y.n>=highlightSamplesMin&&y.up_pct!==null;
      return Number(validY)-Number(validX)||(y.up_pct??-1)-(x.up_pct??-1)||
        (y.median_return_pct??-10000)-(x.median_return_pct??-10000)||
        (y.mean_return_pct??-10000)-(x.mean_return_pct??-10000)||y.n-x.n;
    }).map(s=>{const x=s.horizons[days];const hot=highlightThreshold!==null&&x.n>=highlightSamplesMin&&x.up_pct!==null&&x.up_pct>=highlightThreshold;
      return <details className={'r159-pattern-card'+(hot?' r159-tomato':'')} key={s.code}>
        <summary>
          <span className="r159-pattern-left"><strong>{s.label}</strong>
            <small>{x.n}건 · {x.n<8?'표본 부족':'탐색적 과거 관측'} · 눌러서 날짜 보기</small></span>
          <span className="r159-pattern-score"><small>상승 비율</small>
            <b>{x.up_pct===null?'—':x.up_pct.toFixed(1)+'%'}</b></span>
        </summary>
        <div className="r159-pattern-detail">
          <div className="r159-returns"><span>평균 수익률 <b>{x.mean_return_pct==null?'—':x.mean_return_pct.toFixed(2)+'%'}</b></span>
            <span>중앙 수익률 <b>{x.median_return_pct==null?'—':x.median_return_pct.toFixed(2)+'%'}</b></span>
            <span>하락 비율 <b>{x.down_pct==null?'—':x.down_pct.toFixed(1)+'%'}</b></span></div>
          {x.holdout&&<p className="r159-data-note">최근 분리표본 {x.holdout.n}건 · 상승 {x.holdout.up_pct}% (독립 검증 아님)</p>}
          {x.cases?.length?<><p className="r159-data-note">과거 {x.n}건 중 최근 {x.cases.length}건 · 진입: 신호 다음 거래일 시가 / 평가: {days}거래일째 종가</p>
            <div className="r159-case-table"><table><thead><tr><th>신호 발생일</th><th>진입일</th><th>평가 종료일</th><th>수익률</th></tr></thead>
              <tbody>{x.cases.map(c=><tr key={c.signal_day}><td>{c.signal_day}</td><td>{c.entry_day}</td><td>{c.exit_day}</td>
                <td className={c.return_pct>0?'r159-positive':'r159-negative'}>{c.return_pct>0?'+':''}{c.return_pct.toFixed(2)}%</td></tr>)}</tbody></table></div></>:
            <p className="r159-data-note">이전에 저장된 분석에는 날짜별 사례가 없습니다. 해당 거래일을 재검색하고 D1에 등록해야 합니다.</p>}
        </div>
      </details>})}</div>:<p className="blue-chart-info">현재 종목의 과거 이력에서 비교 가능한 조합이 충분하지 않습니다. 신호가 유리하다고 단정할 수 없습니다.</p>}
    <p className="blue-caution">이 결과는 당일 조건을 보고 과거 사례를 찾아본 탐색적 비교입니다. 여러 조합을 시험한 선택 편향, 짧은 표본, 20거래일 결과 중첩, 수정주가·거래비용 미반영으로 인해 미래 성과를 보장하지 않습니다. 업종 대장주 선행/후발 여부는 별도 업종과 과거 시계열이 확보되기 전에는 판정하지 않습니다.</p>
  </div>;
}
export default function StockChart({code,day,name,lineCandidates,highlightThreshold=70,highlightSamplesMin=8,analysisMode=false,researchBackend='d1',provisionalSnapshot,discoveryClose,g80,chartContext}:Props){
  const [data,setData]=useState<Payload|null>(null);const [error,setError]=useState('');const [loading,setLoading]=useState(true);
  const [reloadKey,setReloadKey]=useState(0);
  useEffect(()=>{
    const ctrl=new AbortController();setLoading(true);setData(null);setError('');
    const url=new URL(API+(provisionalSnapshot?'/api/research/provisional-detail':analysisMode?'/api/analysis/symbol':researchBackend==='turso'?'/api/research/chart':'/api/chart'));
    url.searchParams.set('code',code);url.searchParams.set(analysisMode?'asof':'date',day);
    if(provisionalSnapshot)url.searchParams.set('snapshot_id',provisionalSnapshot);
    const read=async(u:URL)=>{const r=await fetch(u.toString(),{credentials:'include',cache:'no-store',signal:ctrl.signal});const x=await r.json() as Payload;if(!r.ok)throw new Error(x.message||`차트 API ${r.status}`);return x;};
    void (async()=>{
      const x=await read(url);
      if(ctrl.signal.aborted)return;
      // Missing diagnostic history is not missing OHLC. Do not hide corruption
      // or authorization errors, or borrow another discovery date.
      if(!provisionalSnapshot&&analysisMode&&researchBackend==='turso'&&x.status==='NOT_STORED'&&typeof discoveryClose==='number'&&Number.isSafeInteger(discoveryClose)&&discoveryClose>0){
        const fallback=new URL(API+'/api/eod/discovery-chart');
        fallback.searchParams.set('code',code);fallback.searchParams.set('day',day);fallback.searchParams.set('close',String(discoveryClose));
        const y=await read(fallback);
        if(y.status==='READY'&&(y.storage!=='TURSO'||y.basis!=='AUDITED_STORED_EOD_DISPLAY_ONLY'||y.code!==code||y.day!==day||y.baseline!==discoveryClose||y.chart?.asof!==day||y.chart?.bars?.at(-1)?.t!==day||y.chart?.bars?.at(-1)?.c!==discoveryClose))throw Error('확정 일봉 차트 기준일·종가 검증 실패');
        if(!ctrl.signal.aborted)setData(y);
      }else if(!ctrl.signal.aborted)setData(x);
    })().catch(e=>{if(!ctrl.signal.aborted)setError(String(e));}).finally(()=>{if(!ctrl.signal.aborted)setLoading(false);});
    return ()=>ctrl.abort();
  },[code,day,reloadKey,analysisMode,researchBackend,provisionalSnapshot,discoveryClose]);
  const hasR159Highlight=!!data?.stats?.setups?.some(s=>{
    const x=s.horizons?.['10'];return highlightThreshold!==null&&!!x&&x.n>=highlightSamplesMin&&x.up_pct!==null&&x.up_pct>=highlightThreshold;
  });
  const displayOnly=data?.basis==='AUDITED_STORED_EOD_DISPLAY_ONLY';
  const bars=data?.chart?.bars;
  const validChartBars=Array.isArray(bars)&&bars.length>0&&(!displayOnly||data?.chart?.asof===day&&bars.at(-1)?.t===day&&bars.at(-1)?.c===discoveryClose)&&bars.every((b,i)=>
    b&&/^20\d{2}-\d{2}-\d{2}$/.test(b.t)&&b.t<=day&&
    (i===0||bars[i-1].t<b.t)&&
    [b.o,b.h,b.l,b.c].every(v=>typeof v==='number'&&Number.isFinite(v)&&v>0)&&
    b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c,b.h));
  return <section className={'blue-chart-panel'+(hasR159Highlight?' r159-tomato-stock':'')}>
    <div className="blue-chart-header"><h3>{name} · 실제 과거 일봉 차트</h3><span>{provisionalSnapshot?'KIS 잠정 일봉':'종가(EOD)'} · {day}까지</span></div>
    {provisionalSnapshot&&<p className="blue-chart-info">마지막 캔들은 미확정입니다. 과거 성과는 직전 거래일까지 종료된 사례만 사용합니다. 표시 구간은 저장 용량에 따라 축소될 수 있습니다.</p>}
    {!provisionalSnapshot&&researchBackend==='turso'&&typeof discoveryClose==='number'&&Number.isSafeInteger(discoveryClose)&&discoveryClose>0&&<PostPeakWickObservation key={code+':'+day+':'+discoveryClose} api={API} code={code} day={day} close={discoveryClose}/>}
    {loading&&<p className="blue-chart-info">실제 일봉을 불러오고 있습니다…</p>}
    {error&&<div className="r15108-chart-error" role="status"><p className="blue-chart-error">{error}</p>
      <small>{name} ({code}) · {day}의 {researchBackend==='turso'?'Turso 연구 차트':'D1 차트'} 저장 여부를 확인해 주세요. 날짜가 다른 차트나 이후 가격으로 대체하지 않습니다.</small>
      <button type="button" onClick={()=>setReloadKey(k=>k+1)}>차트 다시 확인</button></div>}
    {!error&&data?.status!=='READY'&&data&&<div className="r15108-chart-error" role="status">
      <p className="blue-chart-error">{data.message||'저장된 확정 일봉 차트를 확인하지 못했습니다.'}</p>
      <small>차트 표시 불가 · 종목코드 {code} · 기준일 {day}</small>
      <button type="button" onClick={()=>setReloadKey(k=>k+1)}>차트 다시 확인</button>
    </div>}
    {!error&&data?.status==='READY'&&!validChartBars&&<div className="r15108-chart-error" role="status">
      <p className="blue-chart-error">저장된 차트의 일봉 값이 누락되었거나 날짜·가격 순서가 올바르지 않습니다.</p>
      <small>{name} ({code}) · {day}의 확정 일봉 저장본을 다시 생성해 주세요. 검증되지 않은 캔들은 그리지 않습니다.</small>
      <button type="button" onClick={()=>setReloadKey(k=>k+1)}>차트 다시 확인</button>
    </div>}
    {data?.status==='READY'&&data.chart&&validChartBars&&<>
      {data.message&&<p className="r15108-recovered-chart-note">{data.message}</p>}
      <PriceChart bars={data.chart.bars} day={day} lineCandidates={displayOnly?undefined:lineCandidates} displayOnly={displayOnly} g80={g80} chartContext={chartContext} allowLegacy={!displayOnly&&data.chart.corporate_action_status!=='CORPORATE_ACTION_REVIEW_REQUIRED'}/>
      {displayOnly?<p className="blue-chart-note">정밀분석 전에는 원본 일봉·거래량과 일치한 연구선만 표시합니다.</p>:provisionalSnapshot?<p className="blue-chart-note">리듬 분석은 확정 일봉만 사용합니다. 장중 잠정 캔들은 최초 리듬 기록으로 저장하지 않습니다.</p>:<SearchRhythmPanel code={code} day={day} asof={data.chart.asof} bars={data.chart.bars} allowStructure={data.chart.price_adjusted!==true&&data.chart.corporate_action_status!=='CORPORATE_ACTION_REVIEW_REQUIRED'}/>} 
      <IndicatorChart bars={data.chart.bars} type="volume"/>
      {!displayOnly&&<><IndicatorChart bars={data.chart.bars} type="rsi"/>
      <IndicatorChart bars={data.chart.bars} type="slow"/>
      <IndicatorChart bars={data.chart.bars} type="macd"/>
      <div className="blue-chart-note">가격대별 누적 거래량은 {provisionalSnapshot?'과거 일봉 및 KIS 잠정 일봉':'저장된 확정 일봉'}으로 재계산한 추정치입니다. 기존 구형 매물대 수치와 다를 수 있습니다. 수정주가가 아닌 원본 가격이며 미래 일봉은 포함하지 않습니다.</div>
      <ZoneReactionPanel data={data.stats?.zone_reaction??null}/>
      {data.stats&&<Evidence stats={data.stats} highlightThreshold={highlightThreshold} highlightSamplesMin={highlightSamplesMin}/>}</>}
      <p className="blue-attribution">차트 제공: <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">TradingView Lightweight Charts™</a></p>
    </>}
  </section>;
}

