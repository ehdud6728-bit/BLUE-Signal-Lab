/** Display only. No filtering, ranking, scoring or recommendation.
 * Research matched 61-bar validated histories; stored scanner flag has the
 * same oscillator formula but its history coverage is not yet parity-proven.
 */
export const SEARCH_TIP_ASOF='2026-11-27';
export const SEARCH_TIP_EVIDENCE=Object.freeze({
 horizon:5,entry:'NEXT_OPEN',cohort:1676,observed:798,yes:68,no:675,unknown:55,
 yesPeak:7.0673,noPeak:5.9049,yesMedian:4.2468,noMedian:3.5185,
 yesHit15:9,noHit15:71,yesDown10:11,noDown10:270,mature10:0
});
// Frozen separate temporal replication, run 46237070823. No pooling of periods.
export const SEARCH_TIP_REPLICATION=Object.freeze({
 status:'NOT_REPRODUCED_OVERALL',start:'2026-11-02',end:'2026-11-13',cutoff:'2026-11-27',
 run:46237070823,cohort:2099,parityKnown:1988,parityMismatch:0,
 five:{observed:2093,yes:281,no:1703,unknown:109,yesPeak:8.6014,noPeak:9.4309,yesHit15:39,noHit15:352,yesDown10:91,noDown10:483},
 ten:{observed:2086,yes:279,no:1699,unknown:108,yesPeak:10.7231,noPeak:11.7142,yesHit15:58,noHit15:449,yesDown10:129,noDown10:786}
});
export function exploratorySearchTip(day:string,extras:Record<string,unknown>|undefined,provisional:boolean|undefined){
 if(provisional||!extras||!/^20\d{2}-\d{2}-\d{2}$/.test(day)||extras.slow_12_5_5_last_gc!==day)return null;
 const flag=extras.slow_12_5_5_gc;
 if(flag!==true&&flag!==1&&flag!=='1'&&flag!=='true'&&flag!=='True')return null;
 if(extras.diagnostic_status!=='R08_RESEARCH_EOD')return null;
 return {title:'연구 중 · Stoch 12·5·5 GC',retrospective:day<=SEARCH_TIP_ASOF,evidence:SEARCH_TIP_EVIDENCE};
}
