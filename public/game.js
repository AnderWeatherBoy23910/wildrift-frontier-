import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ANIMALS, RIFLE_MODEL } from './animals.js';

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb8c9c2);
scene.fog = new THREE.Fog(0xb8c9c2, 130, 470);
const camera = new THREE.PerspectiveCamera(76, innerWidth / innerHeight, 0.1, 800);
camera.rotation.order = 'YXZ';
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias:true, powerPreference:'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.insertBefore(renderer.domElement, document.body.firstChild);

const loader = new GLTFLoader();
const raycaster = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);
const clock = new THREE.Clock();
const templates = new Map();
const loading = new Map();
const animalsInWorld = [];
const animalMeshes = [];
const mixers = [];
const keys = new Set();
const bounds = 235;
let started = false, yaw = 0, pitch = 0, third = false, aiming = false;
let mouseAim = false, padAim = false, ammo = 5, nextIndex = 0;
let loadedCount = 0, failedCount = 0, busy = false, recoil = 0, shotAt = 0, noteTime = 0;
let padJump = false, padReload = false, padFire = false;
const player = { x:0, z:0, jump:0, vy:0, grounded:true };

function terrain(x,z) {
  return Math.sin(x*.012)*3.8 + Math.cos(z*.011)*3.4 + Math.sin((x+z)*.009)*4.5 +
    Math.max(0,1-Math.hypot(x-145,z+135)/125)*19 +
    Math.max(0,1-Math.hypot(x+165,z-145)/110)*14;
}
function note(text, seconds=2) {
  $('notice').textContent = text;
  $('notice').classList.add('show');
  noteTime = seconds;
}
function status(extra='') {
  $('status').textContent = 'BASIC BASE · ' + loadedCount + ' loaded · ' + failedCount + ' unavailable' + (extra ? ' · '+extra : '');
}
function buildRoster() {
  $('list').replaceChildren();
  for (const animal of ANIMALS) {
    const row = document.createElement('div'); row.className='entry';
    const name = document.createElement('span'); name.textContent=animal.name;
    const state = document.createElement('span'); state.id='state-'+animal.id; state.textContent='queued';
    row.append(name,state); $('list').append(row);
  }
}
function setState(animal, value) {
  const el=$('state-'+animal.id); if (!el) return;
  el.textContent=value; el.className=value==='loaded'?'ok':value==='unavailable'?'bad':'';
}
function addLights() {
  scene.add(new THREE.HemisphereLight(0xe7f1ed,0x47533a,1.45));
  const sun = new THREE.DirectionalLight(0xffe9c3,2.0); sun.position.set(-90,150,80); scene.add(sun);
}
function addTerrain() {
  const g=new THREE.PlaneGeometry(520,520,112,112); g.rotateX(-Math.PI/2);
  const p=g.attributes.position, colors=[];
  const low=new THREE.Color(0x536a45), high=new THREE.Color(0x909077), rock=new THREE.Color(0x777d75);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i), z=p.getZ(i), y=terrain(x,z); p.setY(i,y);
    const c=y>12?rock.clone().lerp(high,Math.min(1,(y-12)/24)):low.clone().lerp(high,Math.max(0,(y+8)/34));
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3)); g.computeVertexNormals();
  const ground=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1})); ground.receiveShadow=true; scene.add(ground);
  const roadG=new THREE.PlaneGeometry(10,520,1,100); roadG.rotateX(-Math.PI/2);
  const rp=roadG.attributes.position; for(let i=0;i<rp.count;i++){let x=rp.getX(i),z=rp.getZ(i);rp.setY(i,terrain(x,z)+.08);}
  roadG.computeVertexNormals(); scene.add(new THREE.Mesh(roadG,new THREE.MeshStandardMaterial({color:0x625b4c,roughness:1})));
  const lake=new THREE.Mesh(new THREE.CircleGeometry(31,48),new THREE.MeshStandardMaterial({color:0x477d88,roughness:.22,metalness:.05}));
  lake.rotation.x=-Math.PI/2; lake.position.set(100,terrain(100,-65)+.18,-65); lake.scale.set(1.35,.78,1); scene.add(lake);
}
function addTrees() {
  const count=310, trunkG=new THREE.CylinderGeometry(.2,.32,3.8,6), crownG=new THREE.ConeGeometry(2.45,8,7);
  const trunkM=new THREE.MeshStandardMaterial({color:0x594431}), leafM=new THREE.MeshStandardMaterial({color:0x2c4935});
  const trunks=new THREE.InstancedMesh(trunkG,trunkM,count), leaves=new THREE.InstancedMesh(crownG,leafM,count);
  const obj=new THREE.Object3D(); let n=0, tries=0;
  while(n<count && tries<count*5){
    tries++; const x=(Math.random()-.5)*480,z=(Math.random()-.5)*480;
    if(Math.abs(x)<12 || Math.hypot(x-100,z+65)<46 || Math.hypot(x,z)<18) continue;
    const h=terrain(x,z),s=.7+Math.random()*.75;
    obj.position.set(x,h+1.9*s,z); obj.rotation.y=Math.random()*6.28; obj.scale.setScalar(s); obj.updateMatrix(); trunks.setMatrixAt(n,obj.matrix);
    obj.position.y=h+5.5*s; obj.scale.set(s,s,s); obj.updateMatrix(); leaves.setMatrixAt(n,obj.matrix); n++;
  }
  trunks.count=leaves.count=n; scene.add(trunks,leaves);
}
function modelUrl(animal, sex='male') { return animal[sex] || animal.male || animal.female || null; }
function getTemplate(url) {
  if(templates.has(url)) return Promise.resolve(templates.get(url));
  if(loading.has(url)) return loading.get(url);
  const p=new Promise((resolve,reject)=>loader.load(url,resolve,undefined,reject))
    .then(gltf=>{templates.set(url,gltf);return gltf;})
    .finally(()=>loading.delete(url));
  loading.set(url,p); return p;
}
function animalPosition(i) {
  const a=i*2.399963 + .5, r=37+(i%6)*12;
  return {x:Math.cos(a)*r,z:Math.sin(a)*r};
}
async function addAnimal(animal,i) {
  const url=modelUrl(animal);
  if(!url){failedCount++;setState(animal,'unavailable');status();return;}
  try {
    const gltf=await getTemplate(url);
    const root=gltf.scene.clone(true);
    root.traverse(o=>{
      if(o.isMesh){o.castShadow=false;o.receiveShadow=false;o.userData.animalName=animal.name;animalMeshes.push(o);}
    });
    const box=new THREE.Box3().setFromObject(root), size=box.getSize(new THREE.Vector3());
    if(!Number.isFinite(size.y)||size.y<.001) throw new Error('Model has no measurable geometry');
    const scale=(animal.height||1)/size.y; root.scale.setScalar(scale);
    const scaled=new THREE.Box3().setFromObject(root);
    root.position.y-=scaled.min.y;
    const pos=animalPosition(i);
    const wrapper=new THREE.Group(); wrapper.position.set(pos.x,terrain(pos.x,pos.z),pos.z); wrapper.add(root); scene.add(wrapper);
    let mixer=null;
    if(gltf.animations?.length){mixer=new THREE.AnimationMixer(root);mixer.clipAction(gltf.animations[0]).play();mixers.push(mixer);}
    animalsInWorld.push({animal,wrapper,meshes:[],hit:false});
    loadedCount++;setState(animal,'loaded');status();
  } catch(err) {
    failedCount++;setState(animal,'unavailable');status();
    console.warn('Skipped model '+animal.name,err);
  }
}
async function addNext() {
  if(busy || nextIndex>=ANIMALS.length) return;
  busy=true; $('next').disabled=$('all').disabled=true;
  const animal=ANIMALS[nextIndex++];
  $('load').textContent='Loading '+animal.name+'…';
  await addAnimal(animal,nextIndex-1);
  $('load').textContent=nextIndex+' / '+ANIMALS.length+' species checked. Unavailable URLs are skipped.';
  busy=false; $('next').disabled=nextIndex>=ANIMALS.length; $('all').disabled=nextIndex>=ANIMALS.length;
}
async function firstBatch(){for(let i=0;i<Math.min(6,ANIMALS.length);i++) await addNext();}
async function loadAll(){if(busy)return;$('all').disabled=true;while(nextIndex<ANIMALS.length)await addNext();note('Finished checking all 23 species',3);}
function makeRifle(){
  const group=new THREE.Group(); group.position.set(.34,-.32,-.68); group.rotation.y=Math.PI; camera.add(group);
  loader.load(RIFLE_MODEL,g=>{
    const model=g.scene; model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
    const b=new THREE.Box3().setFromObject(model),s=b.getSize(new THREE.Vector3()),scale=.56/Math.max(s.x,s.y,s.z,.1);
    model.scale.setScalar(scale); const bb=new THREE.Box3().setFromObject(model); model.position.y-=bb.min.y+bb.getSize(new THREE.Vector3()).y*.45;
    group.add(model); $('info').dataset.rifle='ready';
  },undefined,err=>{console.warn('Rifle model unavailable',err);note('Rifle model unavailable; test controls still work',3);});
  return group;
}
const rifle=makeRifle();
function setAim(value){aiming=Boolean(value);$('aim').textContent=aiming?'SCOPED':'HIP FIRE';$('scope').style.display=aiming?'block':'none';rifle.visible=!aiming&&!third;}
function setThird(value){third=Boolean(value);$('view').textContent=third?'THIRD PERSON':'FIRST PERSON';rifle.visible=!aiming&&!third;}
function fire(){
  const padConnected=Array.from(navigator.getGamepads?.()||[]).some(p=>p?.connected);
  if(!started||(!document.pointerLockElement&&!padConnected))return;
  const now=performance.now(); if(now-shotAt<240)return; shotAt=now;
  if(ammo<=0){note('Empty — press R / X to reload',1.5);return;}
  ammo--; $('ammo').textContent=ammo; recoil=Math.min(.12,recoil+.07);
  camera.updateMatrixWorld(true); raycaster.setFromCamera(center,camera);
  const hits=raycaster.intersectObjects(animalMeshes,false);
  if(hits.length){const name=hits[0].object.userData.animalName||'Animal';note('HIT · '+name,2);}
  else note('Shot fired · no animal in sight',1.5);
}
function reload(){ammo=5;$('ammo').textContent=ammo;note('Reloaded · 5 rounds',1.3);}
function start(){if(started)return;started=true;$('start').style.display='none';renderer.domElement.requestPointerLock?.();firstBatch();note('Welcome to the valley. Test the rifle and wildlife roster.',3);}
$('enter').addEventListener('click',start);
$('next').addEventListener('click',addNext);
$('all').addEventListener('click',loadAll);
document.addEventListener('keydown',e=>{
  const k=e.key.toLowerCase(); if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();
  if(k===' '&&!keys.has(k)&&player.grounded){player.vy=7;player.grounded=false;}
  if(k==='r'&&!keys.has(k))reload(); if(k==='v'&&!keys.has(k))setThird(!third);
  if(k==='escape'){mouseAim=false;padAim=false;setAim(false);} keys.add(k);
});
document.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));
window.addEventListener('blur',()=>{keys.clear();mouseAim=false;padAim=false;setAim(false);});
document.addEventListener('mousemove',e=>{if(started&&document.pointerLockElement===renderer.domElement){yaw-=e.movementX*.0021;pitch=THREE.MathUtils.clamp(pitch-e.movementY*.0018,-1.3,1.3);}});
document.addEventListener('mousedown',e=>{if(!started)return;if(e.button===2){e.preventDefault();mouseAim=true;setAim(true);}if(e.button===0)fire();});
document.addEventListener('mouseup',e=>{if(e.button===2){mouseAim=false;setAim(padAim);}});
document.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('click',()=>{if(started&&document.pointerLockElement!==renderer.domElement)renderer.domElement.requestPointerLock?.();});
document.addEventListener('pointerlockchange',()=>{if(started&&!document.pointerLockElement){mouseAim=false;setAim(padAim);note('Click the world to capture mouse look again. ESC releases it.',2.5);}});
function updatePad(dt){
  const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);
  if(!pad)return{x:0,z:0,sprint:false};
  const dz=v=>Math.abs(v)<.16?0:v;
  const x=dz(pad.axes[0]||0),z=dz(pad.axes[1]||0),lx=dz(pad.axes[2]||0),ly=dz(pad.axes[3]||0);
  yaw-=lx*dt*2.4; pitch=THREE.MathUtils.clamp(pitch-ly*dt*1.8,-1.3,1.3);
  const jump=Boolean(pad.buttons[0]?.pressed);if(jump&&!padJump&&player.grounded){player.vy=7;player.grounded=false;}padJump=jump;
  const reloadPressed=Boolean(pad.buttons[2]?.pressed);if(reloadPressed&&!padReload)reload();padReload=reloadPressed;
  padAim=Boolean(pad.buttons[6]?.pressed)||(pad.buttons[6]?.value||0)>.2;setAim(mouseAim||padAim);
  const firePressed=Boolean(pad.buttons[7]?.pressed)||(pad.buttons[7]?.value||0)>.5;if(firePressed&&!padFire)fire();padFire=firePressed;
  return{x,z,sprint:Boolean(pad.buttons[10]?.pressed)};
}
function updatePlayer(dt){
  const pad=updatePad(dt);
  const forward=(keys.has('w')?1:0)-(keys.has('s')?1:0)-pad.z;
  const side=(keys.has('d')?1:0)-(keys.has('a')?1:0)+pad.x;
  const f=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw)),r=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
  const move=f.multiplyScalar(forward).add(r.multiplyScalar(side));if(move.lengthSq()>1)move.normalize();
  const speed=keys.has('shift')||pad.sprint?11:6;
  player.x=THREE.MathUtils.clamp(player.x+move.x*speed*dt,-bounds,bounds);
  player.z=THREE.MathUtils.clamp(player.z+move.z*speed*dt,-bounds,bounds);
  player.vy-=18*dt;player.jump+=player.vy*dt;if(player.jump<=0){player.jump=0;player.vy=0;player.grounded=true;}
  const gy=terrain(player.x,player.z);
  if(third){camera.position.set(player.x+Math.sin(yaw)*4.5,gy+2.7+player.jump,player.z+Math.cos(yaw)*4.5);camera.lookAt(player.x,gy+1.3+player.jump,player.z);}
  else{camera.position.set(player.x,gy+1.65+player.jump,player.z);camera.rotation.set(pitch,yaw,0,'YXZ');}
  const target=aiming?24:76;camera.fov+=(target-camera.fov)*Math.min(1,dt*10);camera.updateProjectionMatrix();
  recoil=Math.max(0,recoil-dt*.55);rifle.position.z=-.68+recoil;rifle.visible=!aiming&&!third;
}
function frame(){
  requestAnimationFrame(frame);const dt=Math.min(clock.getDelta(),.05);
  if(started)updatePlayer(dt);for(const m of mixers)m.update(dt);
  if(noteTime>0){noteTime-=dt;if(noteTime<=0)$('notice').classList.remove('show');}
  renderer.render(scene,camera);
}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.5));}
window.addEventListener('resize',resize);
buildRoster();addLights();addTerrain();addTrees();status('world ready');frame();