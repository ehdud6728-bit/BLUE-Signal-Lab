/** G111 candidate states, not Dante's verified formula. No change to G79. */
export const WATERMELON_COLORS=['upper_green','upper_red','lower_red'] as const;
export const WATERMELON_STATES=['on','maintain','off','reappear','active'] as const;
export type WatermelonColor=typeof WATERMELON_COLORS[number];
export type WatermelonState=typeof WATERMELON_STATES[number];
export const WATERMELON_LABELS:Record<WatermelonColor,string>={upper_green:'상단 녹색',upper_red:'상단 빨간색',lower_red:'하단 빨간색 후보'};
export const WATERMELON_STATE_LABELS:Record<WatermelonState,string>={on:'신규 발생 (재발생 포함)',maintain:'유지',off:'소멸',reappear:'최근 10봉 재발생',active:'현재 활성'};
export type WatermelonPoint=[number,number,number]; // close, blue, EMA112
export function watermelonFlags(p:WatermelonPoint):Record<WatermelonColor,boolean>{
 const [c,b,g]=p;
 return {upper_green:b>g&&c>g,upper_red:b>g&&c>b,lower_red:c>b};
}
export function watermelonObservation(points:WatermelonPoint[],color:WatermelonColor){
 if(!WATERMELON_COLORS.includes(color)||points.length!==11||!points.every(p=>Array.isArray(p)&&p.length===3&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>0)))throw Error('G138_INVALID_POINTS');
 const flags=points.map(p=>watermelonFlags(p)[color]),now=flags[10],prev=flags[9];
 return {on:now&&!prev,maintain:now&&prev,off:!now&&prev,reappear:now&&!prev&&flags.slice(0,9).some(Boolean),active:now};
}
