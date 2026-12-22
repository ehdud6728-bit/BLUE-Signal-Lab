import pathlib,pandas as pd,numpy as np,matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Rectangle
from matplotlib.ticker import FuncFormatter
P=pathlib.Path(__file__).resolve().parent
fp='/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc'
if pathlib.Path(fp).exists():font_manager.fontManager.addfont(fp);plt.rcParams['font.family']='Noto Sans CJK JP'
plt.rcParams['axes.unicode_minus']=False
f=pd.read_csv(P/'features.csv',dtype={'code':str});b=pd.read_csv(P/'chart_bars.csv',dtype={'code':str})
names={'010120':'LS ELECTRIC','003160':'디아이','062040':'산일전기','000150':'두산','077360':'덕산하이메탈','036810':'에프에스티','042000':'카페24','445680':'큐리옥스바이오시스템즈','000990':'DB하이텍'}
def draw(ax,r,large=False):
 z=b[(b.code==r.code)&(b.lane==r.lane)&(b.signal_day==r.day)&(b.relative_day>=-5)].sort_values('relative_day');x=z.relative_day.to_numpy();base=z[z.relative_day==0].close.iloc[0];p=int(r.peak);l=int(r.landmark)
 y=lambda v:(v/base-1)*100
 cols=['#c83e41' if c>=o else '#355ea9' for c,o in zip(z.close,z.open)]
 hi=y(z.high.max());lo=y(z.low.min());span=max(hi-lo,6);bottom=lo-.21*span;top=hi+.13*span
 for k,o,h,low,c,col in zip(x,z.open,z.high,z.low,z.close,cols):
  ax.vlines(k,y(low),y(h),color=col,lw=1.05)
  ax.add_patch(Rectangle((k-.28,y(min(o,c))),.56,max(abs(y(o)-y(c)),.1),fc=col,ec=col,lw=.6))
 for key,col,ls in [('ma5','#8c41b4','-'),('ma20','#167e78','-'),('env','#a49038','--'),('blue','#2866b2',':'),('green','#31a05d',':')]:
  if key in z and z[key].notna().any():
   vv=y(z[key]);vv=vv.where((vv>=bottom)&(vv<=top));ax.plot(x,vv,color=col,ls=ls,lw=.95,alpha=.8)
 if z.cloud_upper.notna().any():
  u=y(z.cloud_upper.to_numpy(float));v=y(z.cloud_lower.to_numpy(float));cond=(u<top)&(v>bottom);ax.fill_between(x,np.clip(v,bottom,top),np.clip(u,bottom,top),where=cond,color='#b694c3',alpha=.12)
 ax.axhline(0,color='#777',ls=':',lw=.8);ax.axvline(0,color='#444',lw=.8)
 ax.hlines(y(r.peak_close),p,max(x),linestyle='--',color='#a66508',lw=1.1)
 ax.hlines(y(r.p2_low),l,min(l+5,max(x)),linestyle='--',color='#744498',lw=.75)
 ax.axvspan(l-.42,l+.42,color='#f1bb36',alpha=.22)
 ax.axvspan(l+.5,l+2.5,color='#a6cadf',alpha=.18);ax.axvspan(l+2.5,l+5.5,color='#77b090',alpha=.12)
 for k,marker,c0 in [(p,'o','#a66508'),(l,'o','#744498'),(l+1,'s','#266391'),(l+2,'^','#266391')]:
  d=z[z.relative_day==k]
  if len(d):ax.scatter(k,y(d.close.iloc[0]),marker=marker,c=c0,s=24,zorder=5)
 if r.status=='RECLAIM':
  hit=z[(z.relative_day>l)&(z.relative_day<=l+5)&(z.close>r.peak_close)]
  if len(hit):ax.scatter(hit.relative_day.iloc[0],y(hit.close.iloc[0]),marker='*',c='#007f5c',s=90,zorder=8)
 vmax=z.volume.max()
 ax.bar(x,z.volume/vmax*.15*span,bottom=bottom,width=.56,color=cols,alpha=.32)
 ax.set_xlim(min(x)-.6,max(x)+.6);ax.set_ylim(bottom-.02*span,top);ax.yaxis.set_major_formatter(FuncFormatter(lambda v,_:f'{v:.0f}%'))
 ticks=sorted(set([min(x),0,p,l,l+2,l+5,max(x)]));xt=[f'D{t:+d}' for t in ticks];ax.set_xticks(ticks,xt,fontsize=8 if large else 7)
 ax.tick_params(axis='y',labelsize=8 if large else 7);ax.grid(axis='y',alpha=.15);ax.spines[['right','top']].set_visible(False)
 name=names.get(r.code,r.code)
 title=f'{name} {r.code if name!=r.code else ""}  {r.day[5:]} | {"재돌파" if r.status=="RECLAIM" else "미회복"}'
 ax.set_title(title,loc='left',fontsize=10 if large else 9,color='#087457' if r.status=='RECLAIM' else '#a33f39',fontweight='bold')
 # event labels show actual closing prices
 q=z[z.relative_day==l+2].iloc[0];pr=z[z.relative_day==l+1].iloc[0];pre=z[z.relative_day==l].iloc[0]
 a=f'P2 {pre.day[5:]} {pre.close:,.0f}원 | 몸통 {r.p2_body_pct:+.1f}%\nP2+1 저가 {"유지" if r.confirm1_higher_low else "하락"} | P2+2 종가 {q.close:,.0f} / 전일고가 {pr.high:,.0f}\nP2 이후 5일 종가 {r.future_close5:+.1f}%'
 ax.text(.015,.985,a,va='top',transform=ax.transAxes,fontsize=7.5 if large else 6.5,bbox=dict(fc='white',ec='none',alpha=.88,pad=2))
def render(rows,path,title,large):
 n=len(rows);cols=2 if large else 3;nr=(n+cols-1)//cols
 fig,axs=plt.subplots(nr,cols,figsize=(12,3.65*nr) if large else (12,3.12*nr),squeeze=False)
 for ax,(_,r) in zip(axs.flat,rows.iterrows()):draw(ax,r,large)
 for ax in list(axs.flat)[n:]:ax.axis('off')
 fig.suptitle(title,fontsize=16,fontweight='bold',y=.997)
 fig.text(.5,.008,'실제 일봉 OHLC (D0 종가=0%) · 아래 실제 거래량(패널별 상대크기) · 황색 P2 · 청색 확인 2일 · 녹색 관찰 · 금색 점선 전고점 · 보라 점선 P2 저가 · ♢ 이동평균/밴드/지표는 검증된 값만 표시',ha='center',fontsize=7.5)
 fig.tight_layout(rect=[.01,.035,.99,.978],h_pad=1.15,w_pad=1.2);fig.savefig(path,dpi=140,bbox_inches='tight',facecolor='white');plt.close(fig)
keys=[('HISTORICAL','010120','2026-07-13'),('HISTORICAL','003160','2026-07-14'),('HISTORICAL','036810','2026-05-29'),('HISTORICAL','077360','2026-07-14'),('HISTORICAL','062040','2026-07-13'),('HISTORICAL','000150','2026-07-14'),('FROZEN','042000','2026-11-23'),('FROZEN','445680','2026-11-25')]
sample=pd.concat([f[(f.lane==l)&(f.code==c)&(f.day==d)] for l,c,d in keys]);assert len(sample)==8
render(sample,P/'대표8건_2차눌림_캔들실제비교.png','실제 차트 비교 — 초기 저점과 두 번째 회복의 차이',True)
d=P/'chart_sheets';d.mkdir(exist_ok=True)
for lane,g in f.groupby('lane'):
 for outcome,q in g.groupby('status'):
  q=q.sort_values(['landmark_day','code'])
  for i in range(0,len(q),9):render(q.iloc[i:i+9],d/f'{lane}_{outcome}_{i//9+1:02d}.png',f'{lane} | {outcome} | {i+1}–{min(i+9,len(q))}/{len(q)}',False)
print('charts',len(list(d.glob('*.png'))),'sheets + representative 8')
