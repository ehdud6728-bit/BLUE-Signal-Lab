export type RhythmBar={t:string;o:number;h:number;l:number;c:number};
export type RhythmCapture='AT_ADD'|'RESTORED'|'DISPLAY';
export type RhythmBand={step:number;low:number;mid:number;high:number};
export type RhythmSample={day:string;highDay:string;high:number;close:number;endDay:string;relativeHigh:number;ret3:number;ret5:number;ret10:number;path:number[]};
export type RhythmRecord={version:1|2;asof:string;baseline:number;capturedAt:string;capture:RhythmCapture;bars:number;source:'STORED_EOD_UNADJUSTED';waveCount:number;up:number|null;down:number|null;highDay:string|null;high:number|null;priorLow:number|null;elapsed:number|null;sampleDays:string[];band:RhythmBand[];sampleDetails?:RhythmSample[];priorLowDay?:string|null};
export type RhythmComparison={actual:{step:number;day:string;ret:number}[];step:number;state:'UNAVAILABLE'|'START'|'BELOW'|'ABOVE'|'WITHIN'};
export function makeRhythmRecord(bars:unknown,day:string,baseline:number,capturedAt:string,capture:RhythmCapture):RhythmRecord|null;
export function validRhythmRecord(value:unknown,day:string,baseline:number):value is RhythmRecord;
export function compareRhythm(record:RhythmRecord,bars:unknown,day:string):RhythmComparison|null;
