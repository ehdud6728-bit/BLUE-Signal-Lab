"""Display-only recent five matured signal sessions, from existing audited source."""
import argparse,json,re
from pathlib import Path
from collections import defaultdict
from datetime import date
from statistics import mean,median
from pattern_performance_audited import analyze, recent_source
from pattern_performance_web_snapshot import recommendations

SHAPES={'FLAT','DOJI','LOWER_WICK','UPPER_WICK','LONG_BULL','LONG_BEAR','BULL','BEAR'}
DETAILS={'BODY_10_30','BODY_30_50','BODY_50_70','CLOSE_LOW','CLOSE_MID','CLOSE_HIGH'}
def supported(p):
    parts=p.split('|')
    return bool(re.fullmatch('[A-Z0-9_]+',parts[0])) and (len(parts)==1 or len(parts)==2 and parts[1] in SHAPES or len(parts)==3 and parts[1]=='BULL' and parts[2] in DETAILS)

def build(source,snapshot,baseline_report=None):
    days=[x['day'] for x in source['eod_days']]
    if source.get('format')!='BLUE_TURSO_EXIT_SOURCE_V1' or source.get('audits_readback_verified') is not True or not days or days!=sorted(set(days)) or any(date.fromisoformat(d).isoformat()!=d for d in days) or any(x['expected']!=x['actual'] for x in source['eod_days']) or snapshot['asof']!=source['asof_day'] or days[-1]!=snapshot['asof']:
        raise ValueError('WEEKLY_SOURCE_CONFLICT')
    selected=days[-8:-3] if len(days)>=8 else []
    covered=set(source['research_audited_dates'])
    result={'asof':days[-1],'signal_days':selected,'horizon':3,'status':'INSUFFICIENT_COVERAGE','rows':[]}
    if len(selected)!=5 or not set(selected)<=covered:return result
    # Reuse the established research definitions; retain full audited bar context.
    capture={}
    report=analyze({**source,'signals':[s for s in source['signals'] if s['day'] in selected],'research_window_sessions':5,'research_window_start':selected[0]},cohort_sink=capture.update)
    baseline_report=baseline_report if baseline_report is not None else analyze(recent_source(source,28))
    if baseline_report['asof']!=days[-1] or baseline_report['research_window_sessions']!=min(28,len(days)):
        raise ValueError('WEEKLY_BASELINE_CONFLICT')
    original={(g,r['pattern']):r for g in ('rankings','candle_rankings','detail_rankings') for r in baseline_report[g] if r['horizon_trading_days']==3 and supported(r['pattern'])}
    result['eligible_weekly_candidates']=sum(r['horizon_trading_days']==3 and supported(r['pattern']) for g in ('rankings','candle_rankings','detail_rankings') for r in report[g])
    rows=[]
    for row in recommendations(report):
        p=row['pattern'];key=(row['group'],p)
        if row['horizon_trading_days']!=3 or not supported(p) or row['group'] not in ('rankings','candle_rankings','detail_rankings'):continue
        prior=original.get(key);cases=defaultdict(list);seen=set();codes=set()
        for code,day,pattern,close,future in capture[row['group']]:
            if pattern!=p or future[3] is None:continue
            k=(code,day.isoformat())
            if k in seen or k[1] not in selected:raise ValueError('WEEKLY_DUPLICATE_OR_DATE')
            seen.add(k);codes.add(code)
            cases[k[1]].append(100*(future[3]/close-1))
        returns=[x for v in cases.values() for x in v]
        n=len(returns);wins=sum(x>0 for x in returns)
        if n!=row['sample_count'] or len(codes)!=row['distinct_stocks'] or len(cases)!=row['distinct_signal_dates'] or round(100*wins/n,2)!=row['positive_return_probability_pct'] or round(mean(returns),3)!=row['mean_return_pct'] or round(median(returns),3)!=row['median_return_pct']:
            raise ValueError('WEEKLY_RECOMPUTATION_MISMATCH')
        rows.append(dict(pattern=p,group=key[0],tier=row['tier'],n=n,wins=wins,stocks=len(codes),dates=len(cases),up_pct=row['positive_return_probability_pct'],median_pct=row['median_return_pct'],mean_pct=row['mean_return_pct'],baseline_n=prior['sample_count'] if prior else 0,baseline_up_pct=prior['positive_return_probability_pct'] if prior else None,daily=[dict(day=d,n=len(cases[d]),wins=sum(x>0 for x in cases[d])) for d in selected]))
    result.update(status='READY',rows=sorted(rows,key=lambda r:(r['tier']!='SHORT_RECOMMENDATION',-r['up_pct'],-r['n'],r['pattern'],r['group'])))
    return result

def main():
    p=argparse.ArgumentParser()
    for key in ('source','snapshot','output'):p.add_argument('--'+key,type=Path,required=True)
    p.add_argument('--baseline-report',type=Path)
    a=p.parse_args()
    data=build(json.loads(a.source.read_text()),json.loads(a.snapshot.read_text()),json.loads(a.baseline_report.read_text()) if a.baseline_report else None)
    a.output.write_text('// Generated research only; no validated probability.\nexport const WEEKLY_PATTERN_DATA='+json.dumps(data,ensure_ascii=False,allow_nan=False,separators=(',',':'))+';\n',encoding='utf-8')
    print('BLUE_WEEKLY_PATTERN',data['asof'],data['status'],'strong',sum(x['tier']=='SHORT_RECOMMENDATION' for x in data['rows']),'watch',sum(x['tier']=='WATCH' for x in data['rows']),'candidates',data.get('eligible_weekly_candidates',0))
if __name__=='__main__':main()
