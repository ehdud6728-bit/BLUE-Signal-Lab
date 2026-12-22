"""Render all 45 newly source-selected P2 cases, actual bars only."""
from pathlib import Path
import pandas as pd,numpy as np,matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib import font_manager
from matplotlib.patches import Rectangle
P=Path(__file__).resolve().parent;fonts=[p for p in font_manager.findSystemFonts() if 'NotoSansCJK' in p or 'NanumGothic' in p]
if fonts:font_manager.fontManager.addfont(fonts[0]);plt.rcParams['font.family']=font_manager.FontProperties(fname=fonts[0]).get_name()
plt.rcParams['axes.unicode_minus']=False
b=pd.read_csv(P/'output/original-chart-bars.csv',dtype={'code':str});f=pd.read_csv(P/'output/features-v3.csv',dtype={'code':str});f=f[f.lane.str.startswith('ORIGINAL_')].sort_values(['lane','day','code']);assert len(f)==45
out=P/'output/all-charts';out.mkdir(exist_ok=True)
for st in range(0,len(f),9):
 fig,axes=plt.subplots(3,3,figsize=(14,12),layout='constrained')
 for ax,r in zip(axes.flat,f.iloc[st:st+9].itertuples()):
  z=b[(b.lane==r.lane)&(b.code==r.code)&(b.signal_day==r.day)].set_index('relative_day').sort_index().loc[-5:15]
  q=100*(z[['open','high','low','close']]/z.loc[0,'close']-1);l=int(r.landmark)
  for i,v in q.iterrows():
   c='#b94548' if v.close>=v.open else '#326bb1';ax.vlines(i,v.low,v.high,color=c,lw=1);ax.add_patch(Rectangle((i-.27,min(v.open,v.close)),.54,max(.08,abs(v.close-v.open)),color=c))
  ax.axvline(0,color='#555555',lw=.65);ax.axhline(q.loc[0,'low'],ls=':',color='#7c4a9d',lw=.8);ax.axhline(q.loc[r.peak,'close'],ls='--',color='#a87923',lw=.8);ax.axvspan(l-.5,l+.5,color='#efd16b',alpha=.25);ax.axvspan(l+.5,l+2.5,color='#84afcf',alpha=.2);ax.axvspan(l+2.5,l+5.5,color='#58a37b',alpha=.12)
  v=ax.twinx();v.bar(z.index,z.volume,color='#999999',alpha=.18,width=.58);v.set_ylim(0,z.volume.max()*5);v.set_yticks([])
  ax.set_xlim(-5.6,15.6);ax.set_xticks([-5,0,5,10,15]);ax.grid(axis='y',alpha=.15)
  ax.set_title(f'{r.code} | {r.day} · P2 {r.landmark_day}\n재돌파 {"O" if r.reclaim5 else "X"} · 2일 평가 다음 시가 → 종료 {r.ret2:+.2f}%',fontsize=9)
 fig.suptitle(f'원본 검색 신호 2차 눌림 {st+1}–{min(st+9,len(f))}/{len(f)} · D0 종가 대비 % · 음봉 파랑/양봉 빨강',fontsize=14)
 fig.savefig(out/f'{st//9+1:02}_original_P2.png',dpi=150);plt.close(fig)
print('Rendered',len(f),'source-selected cases in',len(list(out.glob('*.png'))),'sheets')
