import pathlib,pandas as pd,numpy as np,matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Rectangle
from matplotlib.font_manager import FontProperties
P=pathlib.Path(__file__).resolve().parent
from matplotlib import font_manager
fonts=[f for f in font_manager.findSystemFonts() if 'NotoSansCJK' in f or 'NanumGothic' in f]
if fonts:
 font_manager.fontManager.addfont(fonts[0]);plt.rcParams['font.family']=font_manager.FontProperties(fname=fonts[0]).get_name()
plt.rcParams['axes.unicode_minus']=False
f=pd.read_csv(P/'output/features-v3.csv',dtype={'code':str});b=pd.read_csv(P.parent/'second-pullback-v2/chart_bars.csv',dtype={'code':str})
if (P/'output/original-chart-bars.csv').exists():
 extra=pd.read_csv(P/'output/original-chart-bars.csv',dtype={'code':str});b=pd.concat([b,extra],ignore_index=True)
# Predefined concrete cases from observed data, not representative statistical estimates.
sel=[]
for c,d in [('000990','2026-11-20'),('000990','2026-11-25'),('096770','2026-11-23'),('361610','2026-11-23')]:
 s=f[(f.lane=='FROZEN')&(f.code==c)&(f.day==d)]
 assert len(s)==1;sel.append(s.iloc[0])
e=f[(f.lane=='ORIGINAL_NEW_CODES')&(~f.early2)].sort_values(['landmark_day','code','day'])
pairs=[]
for i,a in e[e.remaining2].iterrows():
 for j,b_ in e[~e.remaining2].iterrows():
  if a.landmark_day==b_.landmark_day and a.market==b_.market:
   pairs.append((abs(a.wave_gain-b_.wave_gain),a.code,b_.code,i,j))
if pairs:
 _,_,_,i,j=min(pairs)
 sel.extend([e.loc[i],e.loc[j]])
fig,axes=plt.subplots((len(sel)+1)//2,2,figsize=(14,4.5*((len(sel)+1)//2)),squeeze=False,layout='constrained')
for a,r in zip(axes.flat,sel):
 x=b[(b.lane==r.lane)&(b.code==r.code)&(b.signal_day==r.day)].sort_values('relative_day').set_index('relative_day')
 x=x.loc[-5:15];base=x.loc[0,'close'];q=100*(x[['open','high','low','close']]/base-1)
 for i,t in q.iterrows():
  col='#bf4447' if t.close>=t.open else '#2d63ac';a.vlines(i,t.low,t.high,color=col,lw=1.15);a.add_patch(Rectangle((i-.29,min(t.open,t.close)),.58,max(.1,abs(t.close-t.open)),color=col,alpha=.9))
 a.axhline(q.loc[r.peak,'close'],ls='--',color='#a87923',lw=1.0,label='첫 파동 고점')
 a.axhline(q.loc[0,'low'],ls=':',color='#7c4a9d',lw=1,label='발견일 저가')
 a.axhline(0,color='#878787',lw=.7);a.axvline(0,color='#555',lw=.8)
 l=int(r.landmark); a.axvspan(l-.5,l+.5,color='#efd16b',alpha=.28);a.axvspan(l+.5,l+2.5,color='#84afcf',alpha=.22);a.axvspan(l+2.5,l+5.5,color='#58a37b',alpha=.13)
 a.scatter([l+2],[q.loc[l+2,'close']],s=55,color='#555',marker='D',zorder=6)
 a.scatter([l+3],[q.loc[l+3,'open']],s=55,color='#243d5d',marker='^',zorder=6)
 # use verified observed daily volumes, not chart width normalization across stocks
 v=a.twinx();v.bar(x.index,x.volume,color='#999999',alpha=.18,width=.58);v.set_ylim(0,x.volume.max()*5);v.set_yticks([])
 a.set_xlim(-5.7,15.7);a.set_xticks(sorted(set([-5,0,l,l+2,l+3,l+5,15])));a.set_xticklabels([f'D{i:+d}' for i in a.get_xticks()]);a.set_ylabel('발견일 종가 대비 %');a.grid(axis='y',alpha=.2)
 names={'000990':'DB하이텍','096770':'SK이노베이션','361610':'SK아이이테크놀로지','448900':'PIM Korea','368770':'파이버프로'}
 name=names.get(r.code,r.get('name',r.code));name=r.code if pd.isna(name) else name
 a.set_title(f'{name} ({r.code}) | {r.day} → P2 {r.landmark_day}',loc='left',fontsize=11,fontweight='bold')
 text=f"전일고가 회복 {'O' if r.above_high2 else 'X'} · 5일 내 재돌파 {'O' if r.reclaim5 else 'X'}\nP2+2 평가 다음 시가 {r.entry2:,.0f} → 관찰 종료 {r.ret2:+.2f}%"
 a.text(.015,.97,text,transform=a.transAxes,ha='left',va='top',fontsize=9,bbox=dict(facecolor='white',alpha=.9,edgecolor='none',pad=3))
for a in list(axes.flat)[len(sel):]:a.axis('off')
fig.suptitle('2차 눌림 V3: 실제 일봉과 2일 평가 뒤 가상 진입 성과\n황색=P2 · 청색=확인 2일 · 녹색=진입 이후 관찰 · ◆ 평가 종가 · ▲ 다음 시가',fontsize=15,fontweight='bold')
fig.savefig(P/'output'/'chart-comparisons.png',dpi=180,bbox_inches='tight');print(len(sel),'actual charts rendered')
