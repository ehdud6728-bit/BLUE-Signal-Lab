import sqlite3,json,hashlib
from pathlib import Path
from collections import Counter
def sha(b):return hashlib.sha256(b).hexdigest()
def canonical(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(',',':'),allow_nan=False).encode()

def export(sector_path,range_path,run_id,expected_sector_sha,expected_range_sha,baseline_path=None):
    # Validation runs with normal Python, not -O, because assertions are the audit gate.
    if not __debug__:raise RuntimeError("AUDIT_REQUIRES_ASSERTIONS")
    sb=Path(sector_path).read_bytes();rb=Path(range_path).read_bytes()
    assert sha(sb)==expected_sector_sha and sha(rb)==expected_range_sha
    s=json.loads(sb);r=json.loads(rb)
    assert s['schema']=='BLUE_FLOW_SECTOR_RESEARCH_V1' and r['schema']=='BLUE_FLOW_RANK_RANGE_V1'
    assert s['source']==r['source']=='KRX_VIA_PYKRX_1_2_9' and s['range_sha256']==sha(rb)
    if baseline_path:
        old=json.loads(Path(baseline_path).read_bytes())
        assert {k:v for k,v in r.items() if k!='observed_at_utc'}=={k:v for k,v in old.items() if k!='observed_at_utc'}
    from datetime import date,datetime,timedelta,timezone
    assert len(s['days'])==5 and sorted(set(s['days']))==s['days'] and all(date.fromisoformat(d).isoformat()==d for d in s['days'])
    assert r['days']==s['days'] and r['target_day']==s['target_day']==s['days'][-1]
    assert s['observed_at_utc']==r['observed_at_utc'] and datetime.fromisoformat(s['observed_at_utc'])>=datetime.combine(date.fromisoformat(s['target_day']),datetime.min.time(),timezone(timedelta(hours=9)))+timedelta(hours=18)
    assert type(run_id) is int and run_id>0
    assert {m['market'] for m in s['markets']}=={m['market'] for m in r['markets']}=={'KOSPI','KOSDAQ'} and len(s['markets'])==len(r['markets'])==2
    counts=Counter()
    db=sqlite3.connect(':memory:')
    db.execute('create table flows (market text,horizon int, code text, industry text, institution int, foreign_total int, primary key(market,horizon,code))')
    for m in s['markets']:
        assert m['status']=='OBSERVED_RESEARCH_ONLY'
        c=m['classification']; rec=c['records']; assert c['members']==c['matched']==len(rec) and c['mismatches']==0
        assert c['status']=='SAMPLE_DATE_AND_MATCHED_CLOSE_PARITY' and 400<=len(rec)<=5000
        assert c['classified']==sum(v['industry'] is not None for v in rec.values())
        assert all(isinstance(v['name'],str) and 0<len(v['name'])<=100 and (v['industry'] is None or isinstance(v['industry'],str) and 0<len(v['industry'])<=100) for v in rec.values())
        assert all(v['industry_close']==v['eod_close'] and (v['industry'] is None or v['eod_close']>0 and v['eod_volume']>0) for v in rec.values())
        counts['classification_rows']+=len(rec)
        prior=next(x for x in r['markets'] if x['market']==m['market'])
        assert prior['mismatches']==0 and not prior['sample_failed'] and prior['sample_count']==prior['sample_complete']>0 and prior['overlap_checks']==m['flow_overlap_checks']>0
        assert sorted(w['horizon'] for w in m['windows'])==[1,3,5]
        for w in m['windows']:
            h=w['horizon']; rows=w['rows']; assert w['days']==s['days'][-h:] and w['rows_sha256']==sha(canonical(rows))
            assert len(rows)==w['eligible'] and len({x['code'] for x in rows})==len(rows)
            assert all(x['industry']==rec.get(x['code'],{}).get('industry') and x['code'] in rec for x in rows)
            for x in rows:
                assert all(x[a] is None or type(x[a]) is int for a in ('institution','foreign_total'))
            db.executemany('insert into flows values (?,?,?,?,?,?)',[(m['market'],h,x['code'],x['industry'],x['institution'],x['foreign_total']) for x in rows]);counts['window_rows']+=len(rows)
            assert len(w['groups'])==len({x['industry'] for x in rows})
            for g in w['groups']:
                args=(m['market'],h,g['industry'])
                n,common,both=db.execute('select count(*),count(case when institution is not null and foreign_total is not null then 1 end),count(case when institution>0 and foreign_total>0 then 1 end) from flows where market=? and horizon=? and industry is ?',args).fetchone()
                assert (n,common,both)==(g['eligible'],g['both_known'],g['both_positive'])
                counts['group_common']+=1
                for actor in ('institution','foreign_total'):
                    k,pos,neg,z,net,pn,nn,mx=db.execute(f'select count({actor}), count(case when {actor}>0 then 1 end),count(case when {actor}<0 then 1 end),count(case when {actor}=0 then 1 end),sum({actor}),sum(case when {actor}>0 then {actor} else 0 end),sum(case when {actor}<0 then {actor} else 0 end),max(case when {actor}>0 then {actor} end) from flows where market=? and horizon=? and industry is ?',args).fetchone()
                    tot=db.execute(f'select sum(case when {actor}>0 then {actor} else 0 end) from flows where market=? and horizon=?',args[:2]).fetchone()[0]
                    expected=dict(known=k,missing=n-k,positive_count=pos,negative_count=neg,zero_count=z,observed_net_krw=net,observed_positive_krw=pn if k else None,observed_negative_krw=nn if k else None,top1_positive_krw=mx,top1_positive_share=mx/pn if pn else None,market_observed_positive_share=pn/tot if k and tot else None,scope='COMPLETE_GROUP_STABLE_COHORT' if k==n else 'OBSERVED_SUBSET_ONLY' if k else 'UNAVAILABLE')
                    actual=g[actor]
                    assert expected==actual,(m['market'],h,g['industry'],actor,expected,actual)
                    counts['actor_groups']+=1;counts['actor_fields']+=len(expected)
            for actor in ('institution','foreign_total'):
                orig=next(g for g in prior['groups'] if g['horizon']==h and g['actor']==actor)
                eligible,known,positive=db.execute(f'select count(*),count({actor}),count(case when {actor}>0 then 1 end) from flows where market=? and horizon=?',(m['market'],h)).fetchone()
                assert (eligible,known,positive)==(orig['eligible'],orig['known'],orig['positive'])
                actual=db.execute(f'select code,{actor},rank() over(order by {actor} desc) from flows where market=? and horizon=? and {actor}>0 order by {actor} desc,code limit 11',(m['market'],h)).fetchall()
                assert actual[:10]==[(x['code'],x['net_krw'],x['observed_rank']) for x in orig['rows']]
                assert orig['boundary_tie']==(len(actual)>10 and actual[9][1]==actual[10][1])
                counts['rank_rows']+=min(10,len(actual))
                for x in next(g for g in prior['exact_candidate_groups'] if g['horizon']==h and g['actor']==actor)['rows']:
                    v=db.execute(f'select {actor} from flows where market=? and horizon=? and code=?',(m['market'],h,x['code'])).fetchone()
                    assert v is not None
                    if v[0] is not None:
                        assert v[0]==x['net_krw'];counts['exact_candidate_overlap']+=1
                    else:counts['exact_candidate_missing_bulk']+=1
    print('AUDIT PASS',dict(counts))
    markets=[]
    for m in s['markets']:
        market=m['market'];c=m['classification'];names=c['records'];windows=[]
        for w in m['windows']:
            h=w['horizon'];groups=[]
            for g in w['groups']:
                sector=g['industry'];actors={}
                for actor in ('institution','foreign_total'):
                    v=g[actor]
                    top=db.execute(f'select code,{actor} from flows where market=? and horizon=? and industry is ? and {actor}>0 order by {actor} desc,code limit 1',(market,h,sector)).fetchone()
                    paired=None
                    if h==5:
                        items=db.execute(f'select count(*),sum(a.{actor}),sum(b.{actor}-a.{actor}) from flows a join flows b on a.market=b.market and a.code=b.code where a.market=? and a.horizon=1 and b.horizon=5 and b.industry is ? and a.{actor} is not null and b.{actor} is not null',(market,sector)).fetchone()
                        paired=dict(known=items[0],d0=items[1],prior4=items[2])
                    actors[actor]=dict(known=v['known'],net=v['observed_net_krw'],buy=v['positive_count'],sell=v['negative_count'],zero=v['zero_count'],topShare=v['top1_positive_share'],marketShare=v['market_observed_positive_share'],top=None if top is None else dict(code=top[0],name=names[top[0]]['name'],net=top[1]),paired=paired)
                groups.append(dict(industry=sector,eligible=g['eligible'],bothKnown=g['both_known'],bothBuy=g['both_positive'],**actors))
            windows.append(dict(horizon=h,eligible=w['eligible'],groups=groups))
        markets.append(dict(market=market,members=c['members'],classified=c['classified'],windows=windows))
    db.close()
    return dict(schema='BLUE_SECTOR_FLOW_WEB_V1',sourceRun=run_id,day=s['target_day'],days=s['days'],observedAt=s['observed_at_utc'],sourceSha256=expected_sector_sha,rangeSha256=expected_range_sha,audit=dict(counts),markets=markets)

if __name__=='__main__':
    import argparse
    p=argparse.ArgumentParser()
    p.add_argument('--sector',required=True);p.add_argument('--range',required=True);p.add_argument('--run-id',required=True,type=int)
    p.add_argument('--sector-sha',required=True);p.add_argument('--range-sha',required=True);p.add_argument('--baseline');p.add_argument('--output',required=True)
    a=p.parse_args()
    v=export(a.sector,a.range,a.run_id,a.sector_sha,a.range_sha,a.baseline)
    target=Path(a.output);target.parent.mkdir(parents=True,exist_ok=True)
    target.write_text('// Generated from independently recomputed KRX observed subsets; research only.\nexport const SECTOR_FLOW_REFERENCE: unknown = '+json.dumps(v,ensure_ascii=False,separators=(',',':'),allow_nan=False)+';\n',encoding='utf-8')
