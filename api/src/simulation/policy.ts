import type { RoutineSlot, SimActivity } from './routine.js';
export type SimulationPolicy = { enabled?:boolean; prayerEmployeeIds?:string[]; maxBreaks?:number; maxCoffee?:number; maxDining?:number; maxBilliards?:number };
export const DESK_SLOT:RoutineSlot={from:'',to:'',activity:'desk',label:'At workstation',status:'IDLE'};
const breaks:SimActivity[]=['coffee','rest','billiards'];
/** Pure admission policy. Names, appearance and role never imply prayer participation. */
export function admitActivity(slot:RoutineSlot,employeeId:string,policy:SimulationPolicy,counts:Partial<Record<SimActivity,number>>):RoutineSlot {
 if(slot.activity==='pray'&&!policy.prayerEmployeeIds?.includes(employeeId))return DESK_SLOT;
 const caps:Partial<Record<SimActivity,number>>={coffee:policy.maxCoffee??2,lunch:policy.maxDining??3,billiards:policy.maxBilliards??2};
 const limit=caps[slot.activity];
 if(limit!==undefined&&(counts[slot.activity]??0)>=limit)return DESK_SLOT;
 if(breaks.includes(slot.activity)&&breaks.reduce((n,a)=>n+(counts[a]??0),0)>=(policy.maxBreaks??2))return DESK_SLOT;
 return slot;
}
/** Stable per-employee offset staggers schedule boundaries without model calls. */
export function scheduleOffset(employeeId:string) {
 let hash=2166136261;
 for(const c of employeeId) hash=Math.imul(hash^c.charCodeAt(0),16777619);
 return (hash>>>0)%13-6;
}
