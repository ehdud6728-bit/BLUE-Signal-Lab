export type Capture='SAME_DAY_EOD'|'REPLAY';
export type Anchor='H'|'L';
export type Group='BOTH'|'BASE_ONLY'|'CLOUD_ONLY'|'NEITHER';
export type Coverage={day:string;capture:Capture;MISSING:number;WARMUP:number;LOW_LIQUIDITY:number;ANCHOR_UNKNOWN:number;ELIGIBLE:number};
export type GroupRow={capture:Capture;anchor:Anchor;group:Group;n:number;stocks:number;dates:number;mature:number;pending:number;censored:number;next_pivot:number;rate:number|null;wait_events:number;median_wait:number|null};
export type MatchRow={capture:Capture;anchor:Anchor;other:Exclude<Group,'BOTH'>;cells:number;diff_pp:number|null};
export type RhythmForwardReport={schema:'BLUE_RHYTHM_FORWARD_UI_V1';asof:string;issued_at:string;source_run:string;research_run:string;audit_sha256:string;core_sha256:string;cohort:550;coverage:Coverage[];groups:GroupRow[];matched:MatchRow[]};
export const CAPTURES:Capture[];export const ANCHORS:Anchor[];export const GROUPS:Group[];export const STATES:string[];
export function validRhythmReport(x:unknown):x is RhythmForwardReport;
