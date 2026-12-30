import type {Observation} from './closebet-observation';
const fmt=(v:number)=>v.toLocaleString('ko-KR',{maximumFractionDigits:2});
export default function ClosebetMiniChart({r,postClose}:{r:Observation;postClose:boolean}){
 const bars=r.chartBars;
 if(!bars?.length)return <p className="rc-note">미니차트 표시 보류 · 검증된 OHLC 이력이 부족하거나 가격 연속성을 확인할 수 없습니다.</p>;
 const lo=Math.min(...bars.map(b=>b.l),...(r.ma20?[r.ma20]:[]),...(r.prior20High?[r.prior20High]:[]));
 const hi=Math.max(...bars.map(b=>b.h),...(r.ma20?[r.ma20]:[]),...(r.prior20High?[r.prior20High]:[]));
 const pad=Math.max((hi-lo)*.09,hi*.005),y=(v:number)=>10+100*(hi+pad-v)/(hi-lo+2*pad);
 const step=280/bars.length,x=(i:number)=>10+step*(i+.5),w=Math.min(8,step*.64);
 const hasAmount=bars.every(b=>b.a!==null),maxAmount=hasAmount?Math.max(...bars.map(b=>b.a!)):0;
 return <figure style={{margin:'8px 0'}}>
  <figcaption><strong>저장 일봉 {bars.length}개</strong> · 마지막 봉 {postClose?'마감 후 잠정':'장중 잠정'}</figcaption>
  <svg viewBox="0 0 300 157" role="img" aria-label="저장 일봉 가격 캔들과 거래대금. 마지막 봉은 당일 관측." style={{display:'block',width:'100%',height:'auto'}}>
   <rect x={x(bars.length-1)-step/2} y={5} width={step} height={145} fill="#94a3b8" opacity=".19"/>
   {[lo,hi].map((v,i)=><line key={i} x1="10" x2="290" y1={y(v)} y2={y(v)} stroke="#94a3b8" opacity=".3"/>)}
   {r.prior20High!==null&&<line x1="10" x2="290" y1={y(r.prior20High)} y2={y(r.prior20High)} stroke="#b45309" strokeDasharray="4 2"/>}
   {r.ma20!==null&&<line x1="10" x2="290" y1={y(r.ma20)} y2={y(r.ma20)} stroke="#0d9488" strokeDasharray="2 2"/>}
   {bars.map((b,i)=>{const color=b.c>=b.o?'#c24140':'#2563eb';return <g key={b.t}><line x1={x(i)} x2={x(i)} y1={y(b.h)} y2={y(b.l)} stroke={color}/><rect x={x(i)-w/2} y={Math.min(y(b.o),y(b.c))} width={w} height={Math.max(1,Math.abs(y(b.o)-y(b.c)))} fill={color}/>{hasAmount&&maxAmount>0&&<rect x={x(i)-w/2} y={149-28*b.a!/maxAmount} width={w} height={28*b.a!/maxAmount} fill={color} opacity=".75"/>}</g>})}
   {hasAmount&&<line x1="10" x2="290" y1="116" y2="116" stroke="#94a3b8" opacity=".55"/>}
  </svg>
  <div style={{display:'flex',justifyContent:'space-between',fontSize:11}}><span>{bars[0].t}</span><span>{bars.at(-1)!.t}</span></div>
  <small>가격 범위 {fmt(Math.min(...bars.map(b=>b.l)))}~{fmt(Math.max(...bars.map(b=>b.h)))}원 · {hasAmount?'하단: 일별 거래대금':'거래대금 이력 미제공'}<br/><span style={{color:'#b45309'}}>┄ 직전 20봉 고가</span> {r.prior20High===null?'미확인':fmt(r.prior20High)+'원'} · <span style={{color:'#0d9488'}}>┄ 관측 20일선 값</span> {r.ma20===null?'미확인':fmt(r.ma20)+'원'}<br/>수평 비교선이며 과거 이평선 궤적·실제 매물대가 아닙니다. 거래일 연속성과 수정주가는 별도 검증 대상입니다.</small>
 </figure>;
}
