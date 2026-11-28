import { describe,it,expect } from 'vitest';
import { createDistrictRoute,createTraffic,routePose,stepTraffic } from '@/three/world/simulation';
describe('district traffic',()=>{
 it('closes routes continuously in both directions without leaving the road corridor',()=>{
  for(const reverse of [false,true]) {
   const route=createDistrictRoute(30,24,reverse);
   expect(routePose(route,0)).toEqual(routePose(route,route.length));
   for(let d=0;d<route.length;d+=0.2){const p=routePose(route,d);expect(Math.abs(p.x)).toBeLessThanOrEqual(30);expect(Math.abs(p.z)).toBeLessThanOrEqual(24);expect(Math.abs(p.x)>24||Math.abs(p.z)>18).toBe(true);}
   const a=routePose(route,route.length-0.01),b=routePose(route,0.01);expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeLessThan(0.021);
  }
 });
 it('maintains clearance with differing desired speeds over ten simulated minutes',()=>{
  const route=createDistrictRoute(32,25),vehicles=createTraffic(route,16);
  let minimumClearance=Infinity;
  for(let t=0;t<12000;t++){
   stepTraffic(vehicles,route,0.05);
   for(let i=0;i<vehicles.length;i++)for(let j=i+1;j<vehicles.length;j++){
    const d=Math.abs(vehicles[i].distance-vehicles[j].distance);
    minimumClearance=Math.min(minimumClearance,Math.min(d,route.length-d)-(vehicles[i].length+vehicles[j].length)/2);
   }
  }
  expect(minimumClearance).toBeGreaterThanOrEqual(2-1e-8);
 });
 it('is deterministic, bounded and starts vehicles with acceleration',()=>{
  const route=createDistrictRoute(32,25),a=createTraffic(route,8),b=createTraffic(route,8);
  stepTraffic(a,route,0.05);stepTraffic(b,route,0.05);expect(a).toEqual(b);expect(a[0].speed).toBeCloseTo(0.07);
  expect(createTraffic(route,100).length).toBeLessThanOrEqual(24);expect(()=>createDistrictRoute(NaN,25)).toThrow();
  const before=structuredClone(a);stepTraffic(a,route,3);expect(a).toEqual(before);
 });
});
