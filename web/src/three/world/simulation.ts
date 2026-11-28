/** Local decorative simulation; never issues AI jobs or writes employee state. Metres and seconds. */
export type Point = [number, number];
export type Route = { points: Point[]; lengths: number[]; length: number };
export function createDistrictRoute(halfWidth: number, halfDepth: number, reverse = false): Route {
  if (!Number.isFinite(halfWidth) || !Number.isFinite(halfDepth) || halfWidth < 12 || halfDepth < 12) throw new Error("Invalid district bounds");
  const radius = 5, points: Point[] = [];
  for (const [cx, cz, start] of [[halfWidth-radius,halfDepth-radius,0],[-halfWidth+radius,halfDepth-radius,90],[-halfWidth+radius,-halfDepth+radius,180],[halfWidth-radius,-halfDepth+radius,270]]) {
    for (let i=0;i<=12;i++) {
      const angle=(start+i*90/12)*Math.PI/180;
      points.push([cx+radius*Math.cos(angle),cz+radius*Math.sin(angle)]);
    }
  }
  if (reverse) points.reverse();
  const lengths=points.map((p,i)=>Math.hypot(p[0]-points[(i+1)%points.length][0],p[1]-points[(i+1)%points.length][1]));
  return {points,lengths,length:lengths.reduce((a,b)=>a+b,0)};
}
export function routePose(route: Route, distance: number) {
  let d=((distance%route.length)+route.length)%route.length;
  for (let i=0;i<route.points.length;i++) {
    if(d<=route.lengths[i] || i===route.points.length-1) {
      const a=route.points[i],b=route.points[(i+1)%route.points.length], t=d/route.lengths[i];
      return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,yaw:Math.atan2(b[0]-a[0],b[1]-a[1])};
    }
    d-=route.lengths[i];
  }
  throw new Error('Empty route');
}
export type Vehicle = {distance:number; speed:number; desiredSpeed:number; length:number};
export function createTraffic(route:Route,count:number):Vehicle[] {
  const n=Math.max(0,Math.min(24,Math.floor(count),Math.floor(route.length/14)));
  return Array.from({length:n},(_,i)=>({distance:i*route.length/n,speed:0,desiredSpeed:4.5+(i*7%11)*0.25,length:i%6===0?7:3.6}));
}
/** Fixed-step caller, simultaneous updates, circular car following with a hard clearance bound. */
export function stepTraffic(vehicles:Vehicle[],route:Route,dt:number) {
  if(!Number.isFinite(dt)||dt<=0||dt>0.1) return;
  const next=vehicles.map((v,i)=>{
    let gap=Infinity;
    for(let j=0;j<vehicles.length;j++) if(i!==j) {
      const other=vehicles[j];
      const ahead=(other.distance-v.distance+route.length)%route.length;
      gap=Math.min(gap,ahead-(v.length+other.length)/2-2);
    }
    const safe=Math.sqrt(Math.max(0,2*3*gap));
    const target=Math.min(v.desiredSpeed,safe);
    const speed=Math.max(0,Math.min(target,v.speed+1.4*dt));
    const travel=Math.min(speed*dt,Math.max(0,gap));
    return {distance:(v.distance+travel)%route.length,speed:travel/dt};
  });
  next.forEach((n,i)=>Object.assign(vehicles[i],n));
}
