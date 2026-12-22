/** Read-only display contract for the prospective ENV20 ledger; never a search filter. */
export type P2Bar={day:string;open:number;high:number;low:number;close:number;volume:number|null};
export type P2Feature=Record<string,boolean|number|null>;
export type P2Outcome={horizon:'P2_PLUS5'|'D0_PLUS15';status:'COMPLETE'|'UNKNOWN_SOURCE_OR_PATH';end:string;observed:string;entry_day?:string;ret?:number;mfe?:number;mae?:number;reclaim_by_p2_5?:boolean};
export type P2Case={
 day:string;code:string;market:string;display_name:string|null;name_asof_day:string|null;
 d0_close:number;d0_low:number;amount_ratio:number;asof:string|null;offset:number|null;stage:string;group:string;
 first_wave_pct:number|null;dip_pct:number|null;p2_day:string|null;peak_close:number|null;
 decision:string|null;decision_day:string|null;features:P2Feature;decision_features:P2Feature|null;
 outcomes:P2Outcome[];history_quality?:'COMPLETE_TO_CUTOFF'|'HISTORY_MISSING'|'PATH_INCOMPLETE';chart_status:'VERIFIED_CAPTURE_PATH'|'NOT_AVAILABLE'|'SOURCE_MISMATCH';bars:P2Bar[];
};
export type P2Cohort={decisions:number;complete:number;unknown:number;pending:number;positive:number;mean:number|null;median:number|null;mean_mfe:number|null;mean_mae:number|null};
export type P2View={status:'NOT_CAPTURED'}|{status:'READY';version:string;asof:string;from:string;capture_days:string[];total:number;page:number;page_size:number;discoveries:Record<string,number>;groups:Record<string,number>;cohorts:Record<'CONFIRM'|'NO_CONFIRM',Record<'P2_PLUS5'|'D0_PLUS15',P2Cohort>>;rows:P2Case[]};
export const P2_GROUPS:Record<string,string>={WAIT:'파동 대기',PULLBACK:'2차 눌림 관찰',CONFIRM:'확인 충족',NO_CONFIRM:'확인 미충족',EARLY:'이미 전고점 회복',NO_PATTERN:'파동·눌림 미발생',DUPLICATE:'중복 기회',UNKNOWN:'자료 미확인'};
export const P2_STAGES:Record<string,string>={WAIT_FIRST_WAVE:'1차 상승 대기',NO_FIRST_WAVE:'D+5 내 상승 미발생',WAIT_P2:'2차 눌림 대기',NO_P2:'D+10 내 눌림 미발생',P2:'2차 눌림 발생',P2_1:'눌림 다음 거래일',P2_2:'눌림 후 2거래일',POST_P2:'후속 관찰',FOLLOWUP:'후속 관찰',SOURCE_CHANGED_OR_MISSING:'발견 원천 변경·누락',PATH_UNKNOWN:'후속 일봉 미확인',NOT_OBSERVED:'관찰 미저장'};
export const P2_DECISIONS:Record<string,string>={CONFIRM:'P2+2 종가 전일 고가 초과',NO_CONFIRM:'P2+2 종가 전일 고가 미초과',ALREADY_RECLAIMED:'P2+2 이내 전고점 종가 회복 (비교군 제외)',DUPLICATE_OPPORTUNITY:'동일 종목·P2일 중복 (비교군 제외)'};
export type P2HistoryLane=Omit<Extract<P2View,{status:'READY'}>,'rows'> & {lane:'recent'|'v3';member_sha256:string;source_path_sha256:string;reference:string;rows:P2Case[]};
export type P2HistoryView={status:'HISTORY_NOT_READY';lanes:[]}|{status:'HISTORY_READY';lanes:P2HistoryLane[];unavailable:string[]};
