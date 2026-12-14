'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {handTarget,handPose,spritePose,fingerMasks}=require('../public/learning-guide.js');
const fs=require('node:fs'),path=require('node:path');
const zero={x:0,y:0},target={x:45,y:-68};
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
test('Whole hand translates to align the selected finger with a distant key',()=>{
 const hand=[120,150],key=[85,45],d=handTarget(hand,key);
 assert.deepEqual(d,{x:-35,y:-105});
 assert.deepEqual([hand[0]+d.x,hand[1]+d.y],key);
 // Other fingertips are translated by the same delta: their relative geometry is unchanged.
 const other=[170,145];assert.equal((other[0]+d.x)-(hand[0]+d.x),other[0]-hand[0]);
 assert.equal((other[1]+d.y)-(hand[1]+d.y),other[1]-hand[1]);
});
test('Lift and travel use a smooth arc and land exactly on the intended key',()=>{
 assert.deepEqual(handPose(zero,target,0),{...zero,lift:0});
 const mid=handPose(zero,target,.5);assert.equal(mid.lift,10);assert.equal(mid.x,22.5);assert.equal(mid.y,-44);
 const end=handPose(zero,target,1);near(end.x,target.x);near(end.y,target.y);near(end.lift,0);
});
test('Changing keys returns toward home before reaching the next key',()=>{
 const from={x:30,y:-52},waypoint=handPose(from,target,.3,true);
 near(waypoint.x,0);near(waypoint.y,0);
 const end=handPose(from,target,1,true);near(end.x,target.x);near(end.y,target.y);
});
test('Repeated key does a small lift and settles without changing finger shape',()=>{
 const tap=handPose(target,target,.5);near(tap.x,target.x);near(tap.y,target.y-10);
 const end=handPose(target,target,1);near(end.y,target.y);
});
test('Rapid retargeting starts from the last rendered pose, without jumping',()=>{
 const current=handPose(zero,target,.45);
 const next={x:-18,y:14};
 const begin=handPose(current,next,0,true);near(begin.x,current.x);near(begin.y,current.y);
 const end=handPose(current,next,1,true);near(end.x,next.x);near(end.y,next.y);
});
test('Animation respects reduced motion and only translates the SVG hand group',()=>{
 const js=fs.readFileSync(path.join(__dirname,'../public/learning-guide.js'),'utf8');
 assert.match(js,/prefers-reduced-motion: reduce/);
 assert.match(js,/group\.setAttribute\('transform',mirror\+'translate/);
 assert.doesNotMatch(js,/tips\[i\]\s*=\s*\[/);
 assert.match(js,/cancelAnimationFrame\(old.frame\)/);
 assert.match(js,/!group.isConnected/);
});

test('Realistic sprite fits the keyboard and uses stable measured fingertip contacts',()=>{
 const pose=spritePose([[130,145],[180,145],[230,145],[280,145]]);
 assert.ok(pose.width>0&&pose.height>0);
 near(pose.contacts.index[0]-pose.contacts.little[0],150);
 assert.ok(pose.y+pose.height<=337.000001);
 for(const name of ['little','ring','middle','index','thumb']){
  const target=[220,90],delta=handTarget(pose.contacts[name],target);
  near(pose.contacts[name][0]+delta.x,target[0]);near(pose.contacts[name][1]+delta.y,target[1]);
 }
 const asset=fs.readFileSync(path.join(__dirname,'../public/learning-hand.webp'));
 assert.equal(asset.subarray(0,4).toString(),'RIFF');assert.equal(asset.subarray(8,12).toString(),'WEBP');
});

test('All five fingers have distinct full-length masks and the keyboard remains visible',()=>{
 assert.deepEqual(Object.keys(fingerMasks),['little','ring','middle','index','thumb']);
 assert.equal(new Set(Object.values(fingerMasks)).size,5);
 for(const shape of Object.values(fingerMasks)){assert.match(shape,/^M /);assert.match(shape,/ Z$/)}
 const js=fs.readFileSync(path.join(__dirname,'../public/learning-guide.js'),'utf8');
 const css=fs.readFileSync(path.join(__dirname,'../public/learning-guide.css'),'utf8');
 assert.match(js,/mask-type:alpha/);
 assert.match(js,/tip.setAttribute\('d',fingerMasks\[name\]\)/);
 assert.match(css,/\.jp-hand-art\{opacity:\.48\}/);
 assert.match(css,/\.jp-active-finger\{fill-opacity:\.62/);
});
