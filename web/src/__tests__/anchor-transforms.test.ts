import {describe,it,expect} from 'vitest';
import {deskAnchors,counterApplianceAnchors,toFloor} from '@/three/characters/anchors';
import type {OfficeObject,FurnitureAsset} from '@/types/api';
const obj=(over:Partial<OfficeObject>={}):OfficeObject=>({id:'o',assetId:'a',floorId:'f',roomId:null,x:0,y:0,z:0,rotationY:0,scale:1,materials:{},meta:{},...over});
const asset=(width:number,height:number,depth:number)=>({width,height,depth} as FurnitureAsset);
describe('furniture anchor transforms',()=>{
 it('keeps a computer offset in local units on a translated, rotated, scaled desk',()=>{
  const desk=obj({x:8,z:-3,y:0.2,rotationY:Math.PI/2,scale:2});
  const [x,z]=toFloor(desk,0.3,0);
  const a=deskAnchors(desk,asset(2,0.75,1),{o:obj({x,z,scale:2}),a:asset(1,0.4,0.4)});
  const expected=toFloor(desk,0.3,0.7);
  expect(a.seat[0]).toBeCloseTo(expected[0]);expect(a.seat[1]).toBeCloseTo(expected[1]);
  expect(a.leftHand[1]).toBeCloseTo(1.725);
 });
 it('seats the receptionist on the staff side (work point at local -Z), at the inner desk height, towards the chair',()=>{
  const recAsset={width:2.86,height:1.08,depth:0.97,interactionPoints:[{x:0,y:0,z:-0.85,kind:'work',facing:0},{x:0,y:0,z:0.85,kind:'visitor',facing:Math.PI}]} as unknown as FurnitureAsset;
  const desk=obj({x:-1,z:-6.5});
  const a=deskAnchors(desk,recAsset,{o:obj({x:-0.65,y:0.76,z:-6.75,rotationY:Math.PI}),a:asset(1,0.4,0.4)},obj({x:-0.65,z:-7.7}));
  expect(a.seat[1]).toBeLessThan(-6.5-0.485);           // behind the counter, not on the visitor side
  expect(a.seat[1]).toBeGreaterThan(-7.7);              // between the counter and the chair centre
  expect(a.seat[0]).toBeCloseTo(-0.65);                 // in front of the computer
  expect(a.facing).toBeCloseTo(0);                      // facing +Z, towards the counter
  expect(a.leftHand[1]).toBeCloseTo(0.785);             // inner desk surface, not the 1.08 m transaction top
  expect(a.rightHand[0]).toBeLessThan(a.leftHand[0]);   // facing +Z, the right hand is towards -X
  // an ordinary desk is unchanged: chair side +Z, facing -Z
  const std=deskAnchors(obj(),{width:1.6,height:0.75,depth:0.8,interactionPoints:[{x:0,y:0,z:0.8,kind:'work',facing:Math.PI}]} as unknown as FurnitureAsset);
  expect(std.seat[1]).toBeCloseTo(0.6);expect(std.facing).toBeCloseTo(Math.PI);expect(std.rightHand[0]).toBeGreaterThan(std.leftHand[0]);
 });
 it('translates coffee targets with the appliance elevation',()=>{
  const a=counterApplianceAnchors(obj({y:1}),asset(0.4,0.6,0.4),null,null,null);
  const b=counterApplianceAnchors(obj({y:2}),asset(0.4,0.6,0.4),null,null,null);
  expect(b.button[1]-a.button[1]).toBeCloseTo(1);expect(b.look[1]-a.look[1]).toBeCloseTo(1);
 });
 it('uses a unit front vector and rotated counter extent',()=>{
  const a=counterApplianceAnchors(obj({scale:2}),asset(0.4,0.6,0.4),obj({rotationY:Math.PI/2,scale:2}),asset(2,1,0.6),null);
  expect(a.stand[1]).toBeCloseTo(2.3);
 });
});
