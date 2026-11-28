"use client";
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useUI } from '@/stores/ui';
import { createDistrictRoute, createTraffic, routePose, stepTraffic } from './simulation';

function Box({position,size,color}:{position:[number,number,number];size:[number,number,number];color:string}) {
  return <mesh position={position} receiveShadow castShadow><boxGeometry args={size}/><meshStandardMaterial color={color} roughness={0.8}/></mesh>;
}
function Building({x,z,width,depth,height,color}:{x:number;z:number;width:number;depth:number;height:number;color:string}) {
  const night=useUI(s=>s.night);
  return <group position={[x,0,z]}>
    <Box position={[0,height/2,0]} size={[width,height,depth]} color={color}/>
    <Box position={[0,height+0.2,0]} size={[width+0.7,0.4,depth+0.7]} color="#d4d9de"/>
    {Array.from({length:Math.max(1,Math.floor(height/3))},(_,i)=><mesh key={i} position={[0,1.6+i*3,depth/2+0.025]}><boxGeometry args={[width-1.2,1.4,0.05]}/><meshStandardMaterial color="#8ab7c3" metalness={0.4} roughness={0.25} emissive={night?'#e7bf72':'#000000'} emissiveIntensity={night?0.45:0}/></mesh>)}
    <Box position={[0,1.2,depth/2+0.05]} size={[1.6,2.4,0.1]} color="#34434e"/>
  </group>;
}
function Trees({width,depth}:{width:number;depth:number}) {
  const trunks=useRef<THREE.InstancedMesh>(null), crowns=useRef<THREE.InstancedMesh>(null);
  const points=useMemo(()=>Array.from({length:32},(_,i)=>{const a=i*Math.PI*2/32;return [Math.cos(a)*(width+25),Math.sin(a)*(depth+25)] as const;}),[width,depth]);
  const matrix=useMemo(()=>new THREE.Matrix4(),[]);
  useFrame(()=>{
    if(!trunks.current||!crowns.current||trunks.current.userData.ready) return;
    points.forEach(([x,z],i)=>{trunks.current!.setMatrixAt(i,matrix.makeTranslation(x,1,z));crowns.current!.setMatrixAt(i,matrix.makeTranslation(x,3.2,z));});
    trunks.current.instanceMatrix.needsUpdate=true;crowns.current.instanceMatrix.needsUpdate=true;
    trunks.current.computeBoundingSphere();crowns.current.computeBoundingSphere();trunks.current.userData.ready=true;
  });
  return <group key={`${width}-${depth}`}><instancedMesh ref={trunks} args={[undefined,undefined,points.length]}><cylinderGeometry args={[0.18,0.28,2,6]}/><meshStandardMaterial color="#695240"/></instancedMesh><instancedMesh ref={crowns} args={[undefined,undefined,points.length]} castShadow><icosahedronGeometry args={[2.1,1]}/><meshStandardMaterial color="#497c51"/></instancedMesh></group>;
}
function Traffic({width,depth}:{width:number;depth:number}) {
  const quality=useUI(s=>s.graphics), night=useUI(s=>s.night);
  const groups=useRef<(THREE.Group|null)[]>([]), elapsed=useRef(0);
  const lanes=useMemo(()=>[createDistrictRoute(width-1.8,depth-1.8),createDistrictRoute(width+1.8,depth+1.8,true)].map(route=>({route,vehicles:createTraffic(route,quality==='low'?4:8)})),[width,depth,quality]);
  const vehicles=lanes.flatMap(l=>l.vehicles);
  useFrame((_,dt)=>{
    elapsed.current+=Math.min(dt,0.2);
    while(elapsed.current>=0.05){for(const lane of lanes)stepTraffic(lane.vehicles,lane.route,0.05);elapsed.current-=0.05;}
    let index=0;
    for(const lane of lanes)for(const vehicle of lane.vehicles){const g=groups.current[index++];if(!g)continue;const p=routePose(lane.route,vehicle.distance);g.position.set(p.x,0,p.z);g.rotation.y=p.yaw;}
  });
  return <group>{vehicles.map((v,i)=><group key={`${quality}-${i}`} ref={g=>{groups.current[i]=g;}}>
    <Box position={[0,0.65,0]} size={[1.7,0.85,v.length]} color={['#b86d59','#648ca9','#d3b65f','#d8dce0'][i%4]}/>
    <Box position={[0,1.25,-0.2]} size={[1.5,0.6,v.length*0.58]} color="#426072"/>
    {[-0.86,0.86].flatMap(x=>[-v.length*0.3,v.length*0.3].map(z=><mesh key={`${x}-${z}`} position={[x,0.35,z]} rotation={[0,0,Math.PI/2]}><cylinderGeometry args={[0.34,0.34,0.18,8]}/><meshStandardMaterial color="#23262d"/></mesh>))}
    {[-0.55,0.55].map(x=><mesh key={x} position={[x,0.75,v.length/2+0.02]}><boxGeometry args={[0.3,0.2,0.04]}/><meshStandardMaterial color="#fff1cb" emissive="#fff1cb" emissiveIntensity={night?2:0}/></mesh>)}
  </group>)}</group>;
}
/** First district foundation. Decorative buildings are not yet employee destinations. */
export function District({officeWidth,officeDepth}:{officeWidth:number;officeDepth:number}) {
  const w=officeWidth/2+12,d=officeDepth/2+12;
  return <group>
    <Box position={[0,-0.45,0]} size={[w*2+110,0.4,d*2+110]} color="#58735b"/>
    <Box position={[0,-0.2,0]} size={[officeWidth+8,0.1,officeDepth+8]} color="#b3b8b4"/>
    {[-1,1].map(s=><group key={s}>
      <Box position={[0,-0.16,s*d]} size={[2*w+8,0.08,8]} color="#424b55"/>
      <Box position={[s*w,-0.16,0]} size={[8,0.08,2*d]} color="#424b55"/>
      <Box position={[0,-0.15,s*(d+5.5)]} size={[2*w+14,0.2,3]} color="#bec4c1"/>
      <Box position={[s*(w+5.5),-0.15,0]} size={[3,0.2,2*d+8]} color="#bec4c1"/>
      {Array.from({length:Math.floor(w/3)},(_,i)=><Box key={`h${i}`} position={[-w+5+i*6,-0.11,s*d]} size={[2.5,0.02,0.12]} color="#e2dcc0"/>)}
      {Array.from({length:Math.floor(d/3)},(_,i)=><Box key={`v${i}`} position={[s*w,-0.11,-d+5+i*6]} size={[0.12,0.02,2.5]} color="#e2dcc0"/>)}
    </group>)}
    <Building x={-w-19} z={-d+5} width={16} depth={12} height={5} color="#bd9d79"/>
    <Building x={w+22} z={0} width={22} depth={18} height={8} color="#9a91b0"/>
    <Building x={0} z={-d-22} width={15} depth={12} height={19} color="#829ba9"/>
    {[-1,1].map(s=><Building key={s} x={s*22} z={-d-20} width={10} depth={11} height={s===1?6:9} color={s===1?'#cfad86':'#9baca0'}/>)}
    <Building x={w+20} z={d+19} width={12} depth={10} height={5} color="#b28778"/>
    <Building x={-w-20} z={d+15} width={14} depth={8} height={4} color="#8c9ca4"/>
    <Trees width={w} depth={d}/>
    <Traffic width={w} depth={d}/>
  </group>;
}
