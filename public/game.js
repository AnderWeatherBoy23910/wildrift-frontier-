import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { ANIMALS, RIFLE_MODEL } from './animals.js';

const $=id=>document.getElementById(id);
const scene=new THREE.Scene();scene.background=new THREE.Color(0x9db2b1);scene.fog=new THREE.Fog(0x9db2b1,900,6500);
const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.1,14000);camera.rotation.order='YXZ';scene.add(camera);
const renderer=new THREE.WebGLRenderer({canvas:$('game'),antialias:true,powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.55));renderer.setSize(innerWidth,innerHeight);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.08;
const loader=new GLTFLoader(),raycaster=new THREE.Raycaster(),center=new THREE.Vector2(0,0),clock=new THREE.Clock();
const keys=new Set(),touchKeys=new Set(),regions=[
 {name:'North America',country:'United States · Canada',cx:0,cz:0,r:1160,kind:'forest',color:0x526d47,tree:0x284a35,base:4},
 {name:'Africa',country:'Tanzania · Kenya',cx:2750,cz:0,r:1040,kind:'savanna',color:0x9a8e58,tree:0x637143,base:1},
 {name:'European Alps',country:'Switzerland · Austria',cx:-2750,cz:-120,r:1080,kind:'alpine',color:0x777d78,tree:0x355344,base:8},
 {name:'South America',country:'Brazil · Peru',cx:-2650,cz:2750,r:1030,kind:'rainforest',color:0x3e6744,tree:0x174b36,base:3},
 {name:'Australia',country:'Northern Territory',cx:150,cz:2850,r:1010,kind:'outback',color:0x9a6745,tree:0x657343,base:0},
 {name:'Arctic Circle',country:'Alaska · Northern Canada',cx:2850,cz:2850,r:980,kind:'arctic',color:0x9baba7,tree:0x536d6d,base:4}
];
const state={started:false,mode:'solo',room:'',playerId:'',ws:null,pendingAction:null,third:false,aim:false,mouseAim:false,padAim:false,boatMode:false,selectedBuild:null,buildPreview:null,ammo:5,reserve:25,cash:2500,health:100,hunger:100,stamina:100,day:8,weather:'CLEAR',loaded:0,failed:0,loadIndex:0,loading:false,harvests:0,regionsVisited:new Set(['North America']),built:0,purchases:0,chats:0,shotCooldown:0,lastState:0,pin:null,climbing:false,climbHeight:0};
const player={x:0,z:0,yaw:0,pitch:0,jump:0,vy:0,ground:true,speed:0};
let playerAvatar=null;
const climbables=[],animalRecords=[],animalMeshes=[],mixers=[],templateCache=new Map(),templatePromises=new Map(),npcs=[],remotePlayers=new Map(),placed=[];
let toastTimer=0,rifleGroup=null,boat=null,boatSpeed=0,landVehicles=[],frameCount=0,lastNpcHunt=0,nightLamp=null;
const missions=[
 {name:'Report to the ranger camp',desc:'Find the ranger board at your starting outpost.',done:()=>state.campVisit},
 {name:'Make your first harvest',desc:'Track and harvest a wild animal.',done:()=>state.harvests>=1},
 {name:'Build an outpost structure',desc:'Place a tent, campfire, hunting blind or trail camera.',done:()=>state.built>=1},
 {name:'Visit the African savanna',desc:'Take the speedboat to Africa and explore the plains.',done:()=>state.regionsVisited.has('Africa')},
 {name:'Visit the European Alps',desc:'Reach the high mountain country.',done:()=>state.regionsVisited.has('European Alps')},
 {name:'Purchase field equipment',desc:'Buy something from the outfitter shop.',done:()=>state.purchases>=1},
 {name:'Talk with a camp hunter',desc:'Send a message to one of the hunters at camp.',done:()=>state.chats>=1},
 {name:'Explore three regions',desc:'Discover three different regions of the frontier.',done:()=>state.regionsVisited.size>=3}
];
state.campVisit=false;

function clamp(v,a,b){return Math.max(a,Math.min(b,v));}
function smooth(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);}
function regionAt(x,z){let best=null,bd=Infinity;for(const r of regions){const d=Math.hypot(x-r.cx,z-r.cz);if(d<r.r&&d<bd){best=r;bd=d;}}return best;}
function heightAt(x,z){
 const r=regionAt(x,z);if(!r)return -5;
 const dx=x-r.cx,dz=z-r.cz,d=Math.hypot(dx,dz),shore=smooth(r.r,r.r-125,d);
 const rolling=Math.sin(x*.0037)*7+Math.cos(z*.0042)*6+Math.sin((x+z)*.006)*3.2;
 let hills=0;
 if(r.kind==='alpine')hills=110*Math.exp(-Math.pow((dx+120)/430,2)-Math.pow((dz-60)/420,2))+78*Math.exp(-Math.pow((dx-330)/380,2)-Math.pow((dz+220)/340,2))+32*Math.sin(dx*.009)*Math.sin(dz*.01);
 if(r.kind==='forest')hills=34*Math.exp(-Math.pow((dx-360)/500,2)-Math.pow((dz+260)/470,2))+18*Math.sin(dx*.007)*Math.cos(dz*.006);
 if(r.kind==='savanna')hills=17*Math.sin(dx*.003)*Math.cos(dz*.004)+20*Math.exp(-Math.pow((dx+180)/500,2)-Math.pow((dz+180)/500,2));
 if(r.kind==='rainforest')hills=30*Math.sin(dx*.006)*Math.sin(dz*.004)+25*Math.exp(-Math.pow((dx-220)/450,2)-Math.pow((dz+210)/470,2));
 if(r.kind==='outback')hills=24*Math.sin(dx*.004)*Math.cos(dz*.005)+22*Math.exp(-Math.pow((dx+200)/420,2)-Math.pow((dz-260)/350,2));
 if(r.kind==='arctic')hills=38*Math.sin(dx*.006)*Math.cos(dz*.004)+70*Math.exp(-Math.pow((dx-120)/380,2)-Math.pow((dz+100)/390,2));
 return -5+shore*(r.base+rolling+hills+6);
}
function notify(text,seconds=2.4){$('toast').textContent=text;$('toast').classList.add('show');toastTimer=seconds;}
function refreshHUD(){
 $('cash').textContent='$'+Math.floor(state.cash).toLocaleString();$('ammoN').textContent=state.ammo;$('reserveN').textContent=state.reserve;
 $('healthFill').style.width=state.health+'%';$('hungerFill').style.width=state.hunger+'%';$('staminaFill').style.width=state.stamina+'%';
 $('healthN').textContent=Math.round(state.health);$('hungerN').textContent=Math.round(state.hunger);$('staminaN').textContent=Math.round(state.stamina);
 $('region').textContent=(regionAt(player.x,player.z)?.name||'OPEN WATER').toUpperCase();
 $('clock').textContent=String(Math.floor(state.day)).padStart(2,'0')+':'+String(Math.floor((state.day%1)*60)).padStart(2,'0')+' · '+state.weather;
 const current=missions.find(m=>!m.done());$('missionText').textContent=current?current.name:'Frontier expedition complete — keep exploring.';$('missionCount').textContent=current?current.desc:missions.filter(m=>m.done()).length+' / '+missions.length+' objectives complete';
 $('roomLabel').textContent=state.room?'ROOM '+state.room:state.mode.toUpperCase()+' EXPEDITION';
}
function buildTerrain(){
 const ocean=new THREE.Mesh(new THREE.PlaneGeometry(18000,18000),new THREE.MeshStandardMaterial({color:0x294e5b,roughness:.27,metalness:.12}));ocean.rotation.x=-Math.PI/2;ocean.position.y=-4.5;scene.add(ocean);
 for(const r of regions){
  const n=100,g=new THREE.PlaneGeometry(r.r*2.12,r.r*2.12,n,n);g.rotateX(-Math.PI/2);
  const p=g.attributes.position,cols=[];
  const base=new THREE.Color(r.color),dark=new THREE.Color(0x354139),snow=new THREE.Color(0xd5ddd9),red=new THREE.Color(0x985d3d);
  for(let i=0;i<p.count;i++){
   const lx=p.getX(i),lz=p.getZ(i),x=lx+r.cx,z=lz+r.cz,d=Math.hypot(lx,lz);
   const y=heightAt(x,z);p.setY(i,y);
   let c=base.clone().lerp(dark,clamp((Math.sin(x*.018+z*.014)+1)*.12,0,.28));
   if(r.kind==='alpine'&&y>45)c.lerp(snow,clamp((y-45)/100,0,.9));
   if(r.kind==='arctic')c.lerp(snow,.65);
   if(r.kind==='outback')c.lerp(red,.48);
   if(d>r.r-150)c.lerp(new THREE.Color(0x8e947e),smooth(r.r-150,r.r,d)*.6);
   cols.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new THREE.Float32BufferAttribute(cols,3));g.computeVertexNormals();
  const mesh=new THREE.Mesh(g,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));mesh.position.set(r.cx,0,r.cz);scene.add(mesh);
 }
}
function addMainRoad(){
 const positions=[],indices=[],steps=110,z0=-180,z1=210;
 for(let i=0;i<=steps;i++){const z=z0+(z1-z0)*i/steps;for(const x of [-5,5])positions.push(x,heightAt(x,z)+.16,z);if(i<steps){const a=i*2;indices.push(a,a+1,a+2,a+1,a+3,a+2);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
 const road=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x5e5748,roughness:1}));scene.add(road);
}
function addInstancedVegetation(){
 for(const r of regions){
  const count=r.kind==='outback'?75:r.kind==='savanna'?125:r.kind==='alpine'?130:230;
  const trunkGeo=new THREE.CylinderGeometry(.18,.32,4.3,6),crownGeo=r.kind==='savanna'?new THREE.SphereGeometry(2.8,7,5):new THREE.ConeGeometry(2.5,8,7);
  const trunkMat=new THREE.MeshStandardMaterial({color:r.kind==='outback'?0x72503a:0x584634});
  const crownMat=new THREE.MeshStandardMaterial({color:r.tree});
  const trunks=new THREE.InstancedMesh(trunkGeo,trunkMat,count),crowns=new THREE.InstancedMesh(crownGeo,crownMat,count);
  const obj=new THREE.Object3D();let n=0,tries=0;
  while(n<count&&tries<count*12){tries++;const a=Math.random()*Math.PI*2,d=180+Math.random()*(r.r-260),x=r.cx+Math.cos(a)*d,z=r.cz+Math.sin(a)*d;
   if(r.kind==='savanna'&&Math.random()<.35)continue;if(Math.hypot(x-r.cx,z-r.cz)<120)continue;
   const y=heightAt(x,z),s=.65+Math.random()*.95;
   obj.position.set(x,y+2*s,z);obj.scale.setScalar(s);obj.rotation.y=Math.random()*6.28;obj.updateMatrix();trunks.setMatrixAt(n,obj.matrix);
   obj.position.y=y+6*s;obj.scale.set(s,s*.7,s);obj.updateMatrix();crowns.setMatrixAt(n,obj.matrix);n++;
  }
  trunks.count=crowns.count=n;scene.add(trunks,crowns);
 }
}
function mat(color,rough=.8,metal=0){return new THREE.MeshStandardMaterial({color,roughness:rough,metalness:metal});}
function box(parent,w,h,d,color,x,y,z,material=null){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material||mat(color));m.position.set(x,y,z);parent.add(m);return m;}
function cylinder(parent,rt,rb,h,color,x,y,z,segments=10){const m=new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,segments),mat(color));m.position.set(x,y,z);parent.add(m);return m;}
function addCabin(){
 const g=new THREE.Group(),x=16,z=5,y=heightAt(x,z);
 box(g,15,5,12,0x5b4a38,0,2.5,0);box(g,16,1,13,0x45382d,0,5.2,0);
 const roof1=box(g,9,.45,14,0x40372e,-4,7.3,0),roof2=box(g,9,.45,14,0x40372e,4,7.3,0);roof1.rotation.z=-.45;roof2.rotation.z=.45;
 box(g,3.6,3.3,.25,0x273d36,0,1.9,-6.1);box(g,2.4,2.7,.25,0x3f594b,0,1.5,6.1);
 for(const xx of [-5.5,5.5]){box(g,2,1.8,.18,0x94a8a0,xx,3.3,-6.18);box(g,2,1.8,.18,0x94a8a0,xx,3.3,6.18);}
 g.position.set(x,y,z);scene.add(g);
 // trophy gallery plaque wall outside as a visible collection point
 const wall=new THREE.Group();box(wall,11,5,.7,0x392c22,0,2.5,0);box(wall,11,.3,1.1,0xc09c5b,0,5.1,0);
 wall.position.set(34,heightAt(34,5),5);scene.add(wall);state.trophyWall=wall;
}
function createHuman(color=0x425b48){
 const g=new THREE.Group();cylinder(g,.22,.28,.8,color,0,1.35,0,8);cylinder(g,.17,.18,.48,0x29332d,0,.68,0,8);const head=new THREE.Mesh(new THREE.SphereGeometry(.22,10,8),mat(0xc29d7a));head.position.y=1.95;g.add(head);
 for(const side of [-1,1]){cylinder(g,.075,.09,.74,0x374139,side*.17,.22,0,6);cylinder(g,.065,.08,.62,color,side*.32,1.35,0,6).rotation.z=side*.3;}
 const pack=box(g,.28,.48,.2,0x28382d,0,1.42,.22);return g;
}
function labelSprite(text){
 const c=document.createElement('canvas');c.width=256;c.height=64;const ctx=c.getContext('2d');ctx.fillStyle='#101a16cc';ctx.fillRect(5,5,246,54);ctx.fillStyle='#eadbb5';ctx.font='bold 24px Arial';ctx.textAlign='center';ctx.fillText(text,128,40);
 const tex=new THREE.CanvasTexture(c),m=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,depthWrite:false}));m.scale.set(5,1.25,1);m.position.y=2.7;return m;
}
function makeNPC(name,role,x,z,color){
 const g=createHuman(color);g.position.set(x,heightAt(x,z),z);g.add(labelSprite(name));scene.add(g);
 const n={name,role,group:g,x,z,targetX:x,targetZ:z,timer:1.5+Math.random()*4,phase:Math.random()*8,alive:true};npcs.push(n);return n;
}
function buildCamp(){
 addCabin();
 const base=new THREE.Group(),x=0,z=28,y=heightAt(x,z);
 // camp tents
 for(let i=0;i<3;i++){const t=new THREE.Group();const cone=new THREE.Mesh(new THREE.ConeGeometry(3.5,4,4),mat(i===0?0x8a7048:0x58684c));cone.position.y=2;cone.rotation.y=Math.PI/4;t.add(cone);t.position.set(-22+i*13,0,-2);base.add(t);}
 // mission board
 box(base,4,.25,.35,0x5c452d,18,2.2,-4);box(base,3.5,2,.18,0x8c774e,18,3.2,-4.15);
 box(base,.3,3,.3,0x4a3929,16.3,1.5,-4);box(base,.3,3,.3,0x4a3929,19.7,1.5,-4);
 // fire pit, benches
 cylinder(base,2.5,.6,.35,0x55534d,0,.2,11,14);
 for(let i=0;i<4;i++)box(base,4,.35,.5,0x63482e,Math.cos(i*Math.PI/2)*5,.5,11+Math.sin(i*Math.PI/2)*5);
 base.position.set(x,y,z);scene.add(base);
 nightLamp=new THREE.PointLight(0xffa34b,1.5,65);nightLamp.position.set(x,y+5,z+11);scene.add(nightLamp);
 makeNPC('Ranger Mae','ranger',12,17,0x47634b);
 makeNPC('Outfitter Cole','shop',25,12,0x70543d);
 makeNPC('Hunter Finn','hunter',-16,16,0x3f5261);
 makeNPC('Hunter Rowan','hunter',-25,4,0x65513f);
 makeNPC('Camper June','camper',-8,33,0x8a614d);
}
function createBoat(){
 const g=new THREE.Group();const shape=new THREE.Shape();shape.moveTo(-2.7,-5);shape.lineTo(2.7,-5);shape.lineTo(3.5,1.8);shape.lineTo(2.2,5.2);shape.lineTo(0,6.4);shape.lineTo(-2.2,5.2);shape.lineTo(-3.5,1.8);shape.closePath();
 const hull=new THREE.Mesh(new THREE.ExtrudeGeometry(shape,{depth:.75,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.18,bevelThickness:.18}),mat(0x253d42,.35,.28));hull.rotation.x=-Math.PI/2;hull.position.y=.25;g.add(hull);
 box(g,3.7,.35,4,0xb8b5a4,0,1,0);box(g,2.2,1.45,2,0xddd8c1,0,1.75,-1.3);
 const glass=new THREE.Mesh(new THREE.BoxGeometry(2.1,.7,.12),new THREE.MeshStandardMaterial({color:0x80b3bb,transparent:true,opacity:.65,metalness:.25}));glass.position.set(0,2.1,-2.3);glass.rotation.x=-.25;g.add(glass);
 box(g,2.4,.22,1,0x263c3b,0,2.55,-1.2);cylinder(g,.28,.28,.9,0x25292a,0,.5,-5.8,8).rotation.x=Math.PI/2;
 g.scale.set(1.3,1.3,1.3);g.position.set(70,heightAt(70,34)+.5,34);scene.add(g);return g;
}
function createLandVehicle(kind,x,z){
 const g=new THREE.Group();
 if(kind==='ATV'){
  for(const [wx,wz] of [[-1.05,-1.25],[1.05,-1.25],[-1.05,1.25],[1.05,1.25]]){const w=cylinder(g,.55,.55,.32,0x171b1b,wx,.58,wz,12);w.rotation.z=Math.PI/2;const hub=cylinder(g,.2,.2,.34,0x858b83,wx,.58,wz,10);hub.rotation.z=Math.PI/2;}
  box(g,1.65,.42,2.5,0x9d3d25,0,.98,0);box(g,.82,.3,.95,0x282d2a,0,1.3,.45);box(g,.12,.12,1.7,0x858b83,0,1.55,-.9);box(g,1.2,.1,.15,0x242927,0,1.63,-1.6);
  for(const s of [-1,1]){cylinder(g,.06,.06,.72,0x8a8e88,s*.5,1.52,-1.1,8).rotation.z=s*.25;}
 }else{
  box(g,2.4,.8,4.4,0x586b58,0,1.15,0);box(g,2.25,1.05,1.9,0x33433c,0,2,1.05);box(g,2.1,.75,1.55,0x7a8f89,0,2.15,.15);
  for(const [wx,wz] of [[-1.2,-1.4],[1.2,-1.4],[-1.2,1.4],[1.2,1.4]]){const w=cylinder(g,.52,.52,.34,0x15191a,wx,.58,wz,12);w.rotation.z=Math.PI/2;const hub=cylinder(g,.2,.2,.36,0xa2a39b,wx,.58,wz,10);hub.rotation.z=Math.PI/2;}
  box(g,2.25,.14,1.8,0x252e2b,0,.9,-1.45);
 }
 g.position.set(x,heightAt(x,z),z);scene.add(g);landVehicles.push({kind,group:g,speed:0});return g;
}
function addDock(){
 for(let i=0;i<7;i++)box(scene,5,.55,4,0x594732,66,heightAt(66,30)+.1,12+i*4);
 for(const x of [63,69])for(const z of [12,38])cylinder(scene,.25,.3,3,0x4b3826,x,heightAt(x,z)+1.4,z,8);
 boat=createBoat();
 createLandVehicle('ATV',-22,22);
 createLandVehicle('Pickup',-38,25);
}
function createRifle(){
 const g=new THREE.Group();const black=mat(0x202725,.36,.72),steel=mat(0x606965,.28,.82),wood=mat(0x58402c,.72),rubber=mat(0x171b1a,.8);
 box(g,.16,.16,.66,wood,0,0,0);
 box(g,.18,.2,.48,steel,0,.13,-.35);
 const barrel=cylinder(g,.055,.065,.95,0x262d2a,0,.15,-.98,12);barrel.rotation.x=Math.PI/2;
 box(g,.055,.15,.24,black,0,-.12,-.33);
 const grip=box(g,.12,.35,.18,rubber,0,-.23,-.25);grip.rotation.x=-.2;
 const scope=cylinder(g,.105,.105,.42,0x151b1a,0,.32,-.32,16);scope.rotation.x=Math.PI/2;
 cylinder(g,.15,.15,.08,0x232a27,0,.32,-.53,16).rotation.x=Math.PI/2;
 box(g,.08,.11,.38,steel,0,.24,-1.2);
 g.position.set(.34,-.29,-.66);g.rotation.y=Math.PI;camera.add(g);return g;
}
function setAim(value){state.aim=!!value;$('scope').style.display=state.aim?'block':'none';$('crosshair').style.display=state.aim?'none':'block';camera.fov=state.aim?22:(state.third?68:74);camera.updateProjectionMatrix();if(rifleGroup)rifleGroup.visible=!state.aim&&!state.third;}
function setThird(v){state.third=!!v;$('ammo').style.opacity=state.third?.55:1;if(rifleGroup)rifleGroup.visible=!state.third&&!state.aim;camera.fov=state.aim?22:(state.third?68:74);camera.updateProjectionMatrix();}
function getTemplate(url){if(templateCache.has(url))return Promise.resolve(templateCache.get(url));if(templatePromises.has(url))return templatePromises.get(url);const p=new Promise((res,rej)=>loader.load(url,res,undefined,rej)).then(g=>{templateCache.set(url,g);return g;}).finally(()=>templatePromises.delete(url));templatePromises.set(url,p);return p;}
function animalRegion(a){const n=a.region.toLowerCase();if(n.includes('africa'))return 'Africa';if(n.includes('north america'))return 'North America';if(n.includes('south america'))return 'South America';if(n.includes('australia'))return 'Australia';if(n.includes('arctic'))return 'Arctic Circle';if(n.includes('europe'))return 'European Alps';return 'European Alps';}
function spawnPos(region,index){const a=index*2.4+Math.random()*.4,d=150+Math.random()*(region.r*.53);return{x:region.cx+Math.cos(a)*d,z:region.cz+Math.sin(a)*d};}
async function loadAnimal(a,i){
 const url=a.male||a.female;if(!url){state.failed++;return;}
 try{
  const gltf=await getTemplate(url);const root=cloneSkeleton(gltf.scene);
  const size=new THREE.Box3().setFromObject(root).getSize(new THREE.Vector3());if(!Number.isFinite(size.y)||size.y<.001)throw Error('Empty animal model');
  root.scale.setScalar((a.height||1)/size.y);const scaled=new THREE.Box3().setFromObject(root);root.position.y-=scaled.min.y;
  const r=regions.find(v=>v.name===animalRegion(a))||regions[0];
  const count=(i%4===0)?3:2;
  for(let h=0;h<count;h++){
   const p=spawnPos(r,i*count+h),wrapper=new THREE.Group();wrapper.position.set(p.x,heightAt(p.x,p.z),p.z);
   const model=cloneSkeleton(gltf.scene);model.scale.copy(root.scale);model.position.copy(root.position);
   const meshes=[],bones=[];model.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;meshes.push(o);}if(o.isBone)bones.push(o);});
   wrapper.add(model);scene.add(wrapper);
   const mixer=gltf.animations?.length?new THREE.AnimationMixer(model):null;if(mixer){mixer.clipAction(gltf.animations[0]).play();mixers.push(mixer);}
   const legs=bones.filter(b=>/(leg|foot|ankle|knee|paw)/i.test(b.name));
   animalRecords.push({species:a.name,region:r.name,wrapper,model,meshes,mixer,bones,legs,health:1,down:false,targetX:p.x+(Math.random()-.5)*75,targetZ:p.z+(Math.random()-.5)*75,think:Math.random()*4,phase:Math.random()*6,speed:.8+Math.random()*1.1});
   animalMeshes.push(...meshes);
  }
  state.loaded++;
 }catch(err){state.failed++;console.warn('Animal model skipped: '+a.name,err);}
}
async function loadWildlife(){
 if(state.loading)return;state.loading=true;notify('Loading the frontier wildlife…',3);
 let idx=0;const workers=Array.from({length:3},async()=>{while(idx<ANIMALS.length){const n=idx++;await loadAnimal(ANIMALS[n],n);$('sub').textContent='FRONTIER EXPEDITION · '+state.loaded+' SPECIES READY';}});
 await Promise.all(workers);state.loading=false;notify('Wildlife loaded: '+state.loaded+' species · '+animalRecords.length+' animals',4);
}
function makeStructure(type,x,z){
 const g=new THREE.Group();
 if(type==='Tent'){
  const tent=new THREE.Mesh(new THREE.ConeGeometry(3.7,4.1,4),mat(0x8b7851));tent.position.y=2.05;tent.rotation.y=Math.PI/4;g.add(tent);box(g,1.2,1.4,.2,0x2b3229,0,.8,3.45);
 }else if(type==='Campfire'){
  cylinder(g,1.5,1.8,.35,0x554e43,0,.17,0,14);for(let i=0;i<5;i++){const l=box(g,.22,.3,2.4,0x62442b,0,.45,0);l.rotation.y=i*Math.PI/5;}const flame=new THREE.Mesh(new THREE.ConeGeometry(.65,2.2,8),new THREE.MeshBasicMaterial({color:0xff8c31}));flame.position.y=1.7;g.add(flame);const light=new THREE.PointLight(0xff8e39,1.8,20);light.position.y=2;g.add(light);
 }else if(type==='Hunting blind'){
  box(g,4,3,4,0x536447,0,1.5,0);box(g,4.3,.25,4.3,0x3b4035,0,3.15,0);box(g,1.8,.7,.15,0x18231d,0,2,2.05);
  for(const side of [-1,1])cylinder(g,.09,.09,4.3,0x654a30,side*.72,2.05,2.25,8);
  for(let rung=0;rung<7;rung++)box(g,1.45,.1,.13,0x9a7547,0,.35+rung*.58,2.25);
  climbables.push({x,z:z+2.3,top:4.1});
 }else if(type==='Trail camera'){
  box(g,.7,1.2,.45,0x344834,0,1,0);box(g,.3,.25,.1,0x141b18,0,1.1,.27);cylinder(g,.12,.12,.08,0x90acb0,0,1.1,.35,12);
 }else if(type==='Trophy pedestal'){
  box(g,1.7,1.6,1.7,0x56412e,0,.8,0);box(g,2,.18,2,0xc39b59,0,1.7,0);
 }
 g.position.set(x,heightAt(x,z),z);scene.add(g);placed.push({type,x,z});state.built++;savePlaced();updateMissions();return g;
}
function savePlaced(){try{localStorage.setItem('wildrift_placed',JSON.stringify(placed));}catch{}}
function restorePlaced(){try{const arr=JSON.parse(localStorage.getItem('wildrift_placed')||'[]');for(const v of arr.slice(0,30)){const before=state.built;makeStructure(v.type,v.x,v.z);state.built=before;}state.built=arr.length;updateMissions();}catch{}}
function placementMode(type){state.selectedBuild=type;closeModal();notify('PLACEMENT MODE: click the ground to place '+type+'. Press ESC to cancel.',4);}
function createTrophy(a){
 const record=animalRecords.find(v=>v.species===a.species);if(!record)return;
 const plaque=new THREE.Group();box(plaque,2.6,2,.35,0x503a29,0,1,0);box(plaque,2.8,.16,.45,0xc29b5a,0,2.1,0);
 const clone=cloneSkeleton(record.model);clone.scale.multiplyScalar(.34);const bb=new THREE.Box3().setFromObject(clone);clone.position.y-=bb.min.y;clone.position.set(0,.4,-.34);plaque.add(clone);plaque.position.set(34+((state.harvests-1)%4)*3.3,heightAt(34,5),5);
 scene.add(plaque);notify(a.species+' added to your trophy gallery.',3);
}
function harvestNearest(){
 const a=animalRecords.filter(v=>v.down&&!v.harvested).sort((u,v)=>Math.hypot(u.wrapper.position.x-player.x,u.wrapper.position.z-player.z)-Math.hypot(v.wrapper.position.x-player.x,v.wrapper.position.z-player.z))[0];
 if(!a||Math.hypot(a.wrapper.position.x-player.x,a.wrapper.position.z-player.z)>11)return false;
 a.harvested=true;state.harvests++;state.cash+=450;refreshHUD();createTrophy(a);notify('Harvested '+a.species+' · +$450',3);updateMissions();return true;
}
const weaponFamilies=['Trail .22','Ranger Bolt','Frontier .308','Highland Magnum','Savanna Express','Longshot 7mm','Expedition .338','Outpost Semi-Auto'];
const weaponCatalog=weaponFamilies.flatMap((family,f)=>Array.from({length:5},(_,tier)=>({id:f*5+tier,name:family+' Mk '+(tier+1),price:f*350+tier*550+(f===0?0:300),damage:1+f*.16+tier*.07,zoom:22-tier*.55,ammo:5+tier,desc:'Progressive field weapon · power '+(1+f*.16+tier*.07).toFixed(1)})));
function openModal(title,html){$('modalTitle').textContent=title;$('modalBody').innerHTML=html;$('modal').classList.add('show');}
function closeModal(){$('modal').classList.remove('show');}
function openShop(){
 const weapons=weaponCatalog.map(w=>'<div class="item"><b>'+w.name+'</b><small>'+w.desc+'<br>Damage '+w.damage.toFixed(1)+' · Optic '+Math.round(w.zoom)+'°</small><div class="row"><small>$'+w.price.toLocaleString()+'</small><button data-buy="'+w.id+'">BUY / EQUIP</button></div></div>').join('');
 const gear=[['First aid kit',300,'Restore health'],['Trail camera',500,'Deploy an animal monitoring camera'],['Field rations',180,'Restore hunger'],['Rangefinder',650,'Measure range to visible targets'],['Trophy plaque',450,'Expand the trophy gallery']];
 const extra=gear.map((v,i)=>'<div class="item"><b>'+v[0]+'</b><small>'+v[2]+'</small><div class="row"><small>$'+v[1]+'</small><button data-gear="'+i+'">BUY</button></div></div>').join('');
 openModal('OUTFITTER SHOP · 40 WEAPON VARIANTS','<p>Earn credits from harvests and unlock better field gear. Weapon variants share a customizable base rifle model in this foundation.</p><h3>WEAPONS</h3><div class="items">'+weapons+'</div><h3>FIELD EQUIPMENT</h3><div class="items">'+extra+'</div>');
}
function buyWeapon(id){const w=weaponCatalog.find(v=>v.id===Number(id));if(!w)return;if(state.cash<w.price){notify('Not enough credits. Harvest wildlife to earn more.',2);return;}state.cash-=w.price;state.purchases++;state.currentWeapon=w;state.ammo=w.ammo;state.reserve=25+w.ammo*2;$('weaponName').textContent=w.name;$('ammoN').textContent=state.ammo;$('reserveN').textContent=state.reserve;refreshHUD();notify('Equipped '+w.name,2);updateMissions();}
function buyGear(i){const items=[['First aid kit',300],['Trail camera',500],['Field rations',180],['Rangefinder',650],['Trophy plaque',450]],it=items[i];if(!it)return;if(state.cash<it[1]){notify('Not enough credits.',2);return;}state.cash-=it[1];state.purchases++;if(i===0)state.health=100;if(i===1)makeStructure('Trail camera',player.x+5,player.z+4);if(i===2)state.hunger=100;if(i===3)state.hasRangefinder=true;refreshHUD();updateMissions();notify('Purchased '+it[0],2);}
function openBuild(){
 const types=[['Tent','Shelter · quick field camp'],['Campfire','Light and warmth'],['Hunting blind','Raised concealment platform'],['Trail camera','Monitor nearby wildlife'],['Trophy pedestal','Display a harvested animal model']];
 openModal('OUTPOST BUILDER','<p>Select a structure, then click on the terrain to place it. Structures are saved in this browser.</p><div class="items">'+types.map(t=>'<div class="item"><b>'+t[0]+'</b><small>'+t[1]+'</small><button data-build="'+t[0]+'">PLACE '+t[0].toUpperCase()+'</button></div>').join('')+'</div>');
}
function openChat(npc=null){
 const name=npc?.name||'Camp radio';openModal('CAMP CHAT · '+name,'<div id="chatlog"></div><form id="chatForm" class="row"><input id="chatInput" maxlength="220" placeholder="Type a message…"><button>SEND</button></form><p class="tiny">Hunters answer questions about the frontier, wildlife and gear. Online party chat is also shared with connected teammates.</p>');
 const form=$('chatForm');form.addEventListener('submit',e=>{e.preventDefault();const text=$('chatInput').value.trim();if(!text)return;appendChat('You',text);$('chatInput').value='';state.chats++;updateMissions();if(state.ws?.readyState===1&&state.room)state.ws.send(JSON.stringify({type:'chat',text}));if(npc){setTimeout(()=>appendChat(npc.name,npcReply(text,npc)),400);}else if(!state.room){setTimeout(()=>appendChat('Ranger Mae',npcReply(text,{role:'ranger'})),400);}});
}
function appendChat(name,text){const log=$('chatlog');if(!log)return;const line=document.createElement('div');line.className='chatLine';const b=document.createElement('b');b.textContent=name+': ';line.append(b,document.createTextNode(text));log.append(line);log.scrollTop=log.scrollHeight;}
function npcReply(text,npc){const t=text.toLowerCase();if(t.includes('animal')||t.includes('hunt'))return 'Watch the wind and glass the tree line. Animals spook when you rush them.';if(t.includes('shop')||t.includes('gun')||t.includes('weapon'))return 'Cole handles the outfitter. Better rifles cost more, but a steady shot matters most.';if(t.includes('boat')||t.includes('africa')||t.includes('travel'))return 'The speedboat is at the east dock. Keep the bow pointed toward the next coastline.';if(t.includes('mountain')||t.includes('alps'))return 'The Alps are across the northern channel. Look for the high ridge above the snow line.';if(t.includes('camp'))return 'This is the main ranger camp. Check the board for your next objective.';return npc.role==='hunter'?'Good to have another hunter out here. Keep your eyes open and stay downwind.':'Welcome to the frontier. Check the board, stock up, and explore beyond the bay.';}
function openMissions(){openModal('EXPEDITION OBJECTIVES','<div class="items">'+missions.map((m,i)=>'<div class="item"><b>'+(m.done()?'✓ ':'□ ')+(i+1)+'. '+m.name+'</b><small>'+m.desc+'</small><small>'+(m.done()?'COMPLETED':'IN PROGRESS')+'</small></div>').join('')+'</div>');}
function openMap(){const html=regions.map(r=>'<div class="item"><b>'+r.name+'</b><small>'+r.country+' · '+r.kind+'</small><small>Coordinates '+Math.round(r.cx)+', '+Math.round(r.cz)+'</small></div>').join('');openModal('FRONTIER ATLAS','<p>Drop a compass marker with M. Use the speedboat at the east dock to travel between regions.</p><div class="items">'+html+'</div><p id="mapMark">'+(state.pin?'PIN MARKED AT '+Math.round(state.pin.x)+', '+Math.round(state.pin.z):'NO FIELD PIN DROPPED')+'</p>');}
function updateMissions(){refreshHUD();if(missions.every(m=>m.done()))notify('All current expedition objectives completed!',4);}
function distance(x,z,a,b){return Math.hypot(x-a,z-b);}
function nearestNPC(){return npcs.filter(n=>n.alive).sort((a,b)=>distance(player.x,player.z,a.x,a.z)-distance(player.x,player.z,b.x,b.z))[0];}
function interact(){
 if(state.selectedBuild){return;}
 if(state.climbing){state.climbing=false;state.climbHeight=0;notify('Stepped off the hunting blind ladder.',1.5);return;}
 if(state.landVehicle&&!state.boatMode){state.landVehicle=null;notify('Vehicle parked.',1.5);return;}
 if(state.boatMode){const r=regionAt(boat.position.x,boat.position.z);if(r&&distance(boat.position.x,boat.position.z,r.cx,r.cz)<r.r-80){state.boatMode=false;player.x=boat.position.x+6;player.z=boat.position.z;player.yaw=boat.rotation.y;notify('Disembarked at '+r.name,2);refreshHUD();}else notify('Find a shoreline before leaving the boat.',2);return;}
 const landRide=landVehicles.find(v=>distance(player.x,player.z,v.group.position.x,v.group.position.z)<10);if(landRide&&!state.boatMode){state.landVehicle=landRide;notify('Mounted '+landRide.kind+' · WASD to drive · E to park.',2.5);return;}
 if(distance(player.x,player.z,boat.position.x,boat.position.z)<16){state.boatMode=true;notify('Speedboat boarded · WASD steer · E disembark at shore.',3);return;}
 const ladder=climbables.find(v=>distance(player.x,player.z,v.x,v.z)<5);if(ladder){state.climbing=true;state.climbHeight=0;player.x=ladder.x;player.z=ladder.z;notify('Climbing ladder · W up, S down, E to exit.',2.5);return;}
 if(harvestNearest())return;
 const npc=nearestNPC();if(npc&&distance(player.x,player.z,npc.x,npc.z)<13){if(npc.role==='shop')openShop();else openChat(npc);return;}
 if(distance(player.x,player.z,18,24)<20){state.campVisit=true;updateMissions();openMissions();return;}
 notify('Nothing nearby to interact with.',1.5);
}
function placeSelected(){
 if(!state.selectedBuild)return false;
 const dir=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw));const x=player.x+dir.x*8,z=player.z+dir.z*8;
 if(!regionAt(x,z)){notify('You need solid ground to place that.',2);return true;}
 makeStructure(state.selectedBuild,x,z);notify(state.selectedBuild+' placed.',2);state.selectedBuild=null;return true;
}
function fire(){
 if(!state.started||state.boatMode)return;
 const now=performance.now();if(now-state.shotCooldown<260)return;state.shotCooldown=now;
 if(state.ammo<=0){notify('Empty · press R to reload.',1.4);return;}
 state.ammo--;refreshHUD();camera.updateMatrixWorld(true);raycaster.setFromCamera(center,camera);
 const available=animalRecords.filter(a=>!a.down&&!a.harvested);let hit=null,dist=Infinity;
 for(const a of available){const intersections=raycaster.intersectObjects(a.meshes,false);if(intersections.length&&intersections[0].distance<dist){dist=intersections[0].distance;hit=a;}}
 if(hit){hit.health-=state.currentWeapon?.damage||1;if(hit.health<=0){hit.down=true;hit.wrapper.rotation.z=.08;notify('HARVEST AVAILABLE · press E near '+hit.species,2.5);}else notify('Hit '+hit.species,1.5);}else notify('Shot fired · no target in the sight picture.',1.2);
}
function reload(){if(state.reserve<=0){notify('No reserve ammunition. Visit the shop.',1.7);return;}const n=Math.min((state.currentWeapon?.ammo||5)-state.ammo,state.reserve);if(n<=0)return;state.ammo+=n;state.reserve-=n;refreshHUD();notify('Reloaded · '+state.ammo+' in magazine',1.2);}
function regionUpdate(){const r=regionAt(player.x,player.z);if(r&&!state.regionsVisited.has(r.name)){state.regionsVisited.add(r.name);notify('NEW REGION DISCOVERED · '+r.name,3);updateMissions();}}
function updateAnimals(dt){
 for(const a of animalRecords){if(a.down||a.harvested)continue;const p=a.wrapper.position,dx=player.x-p.x,dz=player.z-p.z,d=Math.hypot(dx,dz),near=regionAt(player.x,player.z)?.name===a.region;
  a.think-=dt;if(d<48&&near){a.targetX=p.x+(dx/(d||1))*55;a.targetZ=p.z+(dz/(d||1))*55;a.speed=4.8;a.think=1.5;}
  else if(a.think<=0){a.targetX=p.x+(Math.random()-.5)*95;a.targetZ=p.z+(Math.random()-.5)*95;a.speed=.65+Math.random()*1.25;a.think=3+Math.random()*6;}
  const vx=a.targetX-p.x,vz=a.targetZ-p.z,len=Math.hypot(vx,vz);
  if(len>1.2){const step=Math.min(len,a.speed*dt);p.x+=vx/len*step;p.z+=vz/len*step;a.wrapper.rotation.y=THREE.MathUtils.damp(a.wrapper.rotation.y,Math.atan2(vx,vz),5,dt);a.model.position.y=.035+Math.sin(clock.elapsedTime*8+a.phase)*.035;a.model.rotation.z=Math.sin(clock.elapsedTime*3+a.phase)*.018;
   if(a.legs?.length){for(let i=0;i<a.legs.length;i++){const b=a.legs[i];b.rotation.x=Math.sin(clock.elapsedTime*9+a.phase+(i%2)*Math.PI)*.28;}}
  }else if(a.legs?.length){for(const b of a.legs)b.rotation.x*=.85;}
  p.y=heightAt(p.x,p.z);
 }
}
function updateNPCs(dt){
 const daylight=state.day>=6&&state.day<18;
 for(const n of npcs){if(n.role==='hunter'&&!daylight)continue;n.timer-=dt;if(n.timer<=0){const range=n.role==='hunter'?60:10;n.targetX=n.x+(Math.random()-.5)*range;n.targetZ=n.z+(Math.random()-.5)*range;n.timer=4+Math.random()*8;}
  const dx=n.targetX-n.x,dz=n.targetZ-n.z,d=Math.hypot(dx,dz);if(d>.5){const s=(n.role==='hunter'?2.5:0.6)*dt;n.x+=dx/d*s;n.z+=dz/d*s;n.group.position.set(n.x,heightAt(n.x,n.z),n.z);n.group.rotation.y=Math.atan2(dx,dz);}
 }
 // Hunters actively patrol and track nearby wildlife during daylight only.
 if(daylight&&clock.elapsedTime-lastNpcHunt>9){lastNpcHunt=clock.elapsedTime;const hunter=npcs.find(n=>n.role==='hunter');const prey=animalRecords.find(a=>!a.down&&!a.harvested&&a.region==='North America'&&distance(a.wrapper.position.x,a.wrapper.position.z,hunter.x,hunter.z)<35);if(prey)notify(hunter.name+' is tracking a '+prey.species+'.',2);}
}
function createRemote(p){if(remotePlayers.has(p.id))return;const g=createHuman(0x597a72);g.add(labelSprite(p.name||'Hunter'));scene.add(g);remotePlayers.set(p.id,{group:g,targetX:p.x,targetZ:p.z,yaw:p.yaw,name:p.name});}
function netSend(o){if(state.ws?.readyState===1)state.ws.send(JSON.stringify(o));}
function updateRemote(m){if(!m)return;if(!remotePlayers.has(m.id))createRemote(m);const r=remotePlayers.get(m.id);r.targetX=m.x;r.targetZ=m.z;r.yaw=m.yaw;r.name=m.name;}
function connectOnline(kind){
 state.pendingAction={kind,room:$('roomCode').value.trim().toUpperCase(),name:$('playerName').value.trim()||'Hunter'};
 $('lobbyStatus').textContent='CONNECTING TO THE HUNTING NETWORK…';
 try{state.ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/multiplayer');}
 catch{ $('lobbyStatus').textContent='Could not open multiplayer. Start a solo expedition instead.';return;}
 state.ws.onopen=()=>{};
 state.ws.onmessage=e=>{let m;try{m=JSON.parse(e.data);}catch{return;}
  if(m.type==='ready'){const p=state.pendingAction;if(p?.kind==='host')netSend({type:'host',name:p.name});else if(p?.kind==='join')netSend({type:'join',name:p.name,room:p.room});}
  else if(m.type==='hosted'||m.type==='joined'){state.room=m.room;state.playerId=m.id;for(const p of m.players||[])if(p.id!==m.id)createRemote(p);$('lobbyStatus').textContent='ROOM '+m.room+' · SHARE THIS CODE WITH UP TO 3 FRIENDS';$('roomLabel').textContent='ROOM '+m.room;startGame('online');}
  else if(m.type==='error'){$('lobbyStatus').textContent=m.message;}
  else if(m.type==='player_joined'){updateRemote(m.player);notify((m.player?.name||'A hunter')+' joined the party.',2);}
  else if(m.type==='player_state')updateRemote(m.player);
  else if(m.type==='player_left'){const r=remotePlayers.get(m.id);if(r){scene.remove(r.group);remotePlayers.delete(m.id);}}
  else if(m.type==='chat'){if($('chatlog'))appendChat(m.name,m.text);else notify(m.name+': '+m.text,3);}
 };
 state.ws.onerror=()=>{$('lobbyStatus').textContent='Online connection failed. Try Solo or check Render logs.';};
 state.ws.onclose=()=>{if(state.started&&state.mode==='online')notify('Party connection closed.',3);};
}
function startGame(mode){
 if(state.started)return;state.started=true;state.mode=mode;$('lobby').classList.add('hide');if(mode==='solo')$('roomLabel').textContent='SOLO EXPEDITION';refreshHUD();loadWildlife();renderer.domElement.requestPointerLock?.();notify('Frontier expedition started. Visit the ranger camp.',4);
}
function movePlayer(dt){
 const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected);
 const val=k=>keys.has(k)||touchKeys.has(k);
 let forward=(val('w')?1:0)-(val('s')?1:0),side=(val('d')?1:0)-(val('a')?1:0),sprint=val('shift');
 if(pad){forward-=Math.abs(pad.axes[1]||0)>.16?pad.axes[1]:0;side+=Math.abs(pad.axes[0]||0)>.16?pad.axes[0]:0;sprint=sprint||!!pad.buttons[10]?.pressed;
  player.yaw-=(Math.abs(pad.axes[2]||0)>.13?pad.axes[2]:0)*dt*2.25;player.pitch=clamp(player.pitch-(Math.abs(pad.axes[3]||0)>.13?pad.axes[3]:0)*dt*1.6,-1.15,1.15);
  if(pad.buttons[0]?.pressed&&!state.padJump&&player.ground&&!state.boatMode){player.vy=8;player.ground=false;}state.padJump=!!pad.buttons[0]?.pressed;
  const aim=!!pad.buttons[6]?.pressed;state.padAim=aim;if(aim!==state.aim)setAim(aim||state.mouseAim);
  if(pad.buttons[7]?.pressed&&!state.padFire)fire();state.padFire=!!pad.buttons[7]?.pressed;
  if(pad.buttons[2]?.pressed&&!state.padReload)reload();state.padReload=!!pad.buttons[2]?.pressed;
  if(pad.buttons[1]?.pressed&&!state.padInteract){interact();}state.padInteract=!!pad.buttons[1]?.pressed;
 }
 if(state.climbing){
  const climb=(val('w')?1:0)-(val('s')?1:0);state.climbHeight=clamp(state.climbHeight+climb*dt*2.1,0,4.1);
  camera.position.set(player.x,heightAt(player.x,player.z)+1.65+state.climbHeight,player.z+4.2);camera.lookAt(player.x,heightAt(player.x,player.z)+2+state.climbHeight,player.z);
 }else if(state.landVehicle&&!state.boatMode){
  const v=state.landVehicle;const turn=side||((val('arrowright')?1:0)-(val('arrowleft')?1:0));v.group.rotation.y-=turn*dt*1.15;
  const throttle=forward||((val('arrowup')?1:0)-(val('arrowdown')?1:0));v.speed=THREE.MathUtils.damp(v.speed,throttle*18,2.2,dt);
  const nx=v.group.position.x-Math.sin(v.group.rotation.y)*v.speed*dt,nz=v.group.position.z-Math.cos(v.group.rotation.y)*v.speed*dt;
  if(regionAt(nx,nz)){v.group.position.x=nx;v.group.position.z=nz;}v.group.position.y=heightAt(v.group.position.x,v.group.position.z);player.x=v.group.position.x;player.z=v.group.position.z;player.yaw=v.group.rotation.y;
  camera.position.set(player.x+Math.sin(player.yaw)*8,heightAt(player.x,player.z)+4,player.z+Math.cos(player.yaw)*8);camera.lookAt(player.x,heightAt(player.x,player.z)+1.6,player.z);
 }else if(state.boatMode){
  const turn=side||((val('arrowright')?1:0)-(val('arrowleft')?1:0));boat.rotation.y-=turn*dt*.95;
  const throttle=forward||((val('arrowup')?1:0)-(val('arrowdown')?1:0));boatSpeed=THREE.MathUtils.damp(boatSpeed,throttle*48,1.8,dt);
  boat.position.x+=-Math.sin(boat.rotation.y)*boatSpeed*dt;boat.position.z+=-Math.cos(boat.rotation.y)*boatSpeed*dt;boat.position.y=-1.2+Math.sin(clock.elapsedTime*2)*.14;
  player.x=boat.position.x;player.z=boat.position.z;camera.position.set(boat.position.x+Math.sin(boat.rotation.y)*13,boat.position.y+7,boat.position.z+Math.cos(boat.rotation.y)*13);camera.lookAt(boat.position.x,boat.position.y+1,boat.position.z);
 }else{
  const f=new THREE.Vector3(-Math.sin(player.yaw),0,-Math.cos(player.yaw)),r=new THREE.Vector3(Math.cos(player.yaw),0,-Math.sin(player.yaw));const v=f.multiplyScalar(forward).add(r.multiplyScalar(side));if(v.lengthSq()>1)v.normalize();
  const speed=sprint&&state.stamina>1?12:6.2;const nx=player.x+v.x*speed*dt,nz=player.z+v.z*speed*dt;
  if(regionAt(nx,nz)){player.x=nx;player.z=nz;}else if(sprint)state.stamina=Math.max(0,state.stamina-14*dt);
  player.vy-=20*dt;player.jump+=player.vy*dt;if(player.jump<=0){player.jump=0;player.vy=0;player.ground=true;}
  const gy=heightAt(player.x,player.z);
  playerAvatar.position.set(player.x,gy,player.z);playerAvatar.rotation.y=player.yaw;playerAvatar.visible=state.third;
  if(state.third){const back=5.2;camera.position.set(player.x+Math.sin(player.yaw)*back,gy+3+player.jump,player.z+Math.cos(player.yaw)*back);camera.lookAt(player.x,gy+1.35+player.jump,player.z);}
  else{camera.position.set(player.x,gy+1.68+player.jump,player.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');}
  if(sprint&&v.lengthSq()>.1)state.stamina=Math.max(0,state.stamina-22*dt);else state.stamina=Math.min(100,state.stamina+13*dt);
 }
 if(pad&&pad.buttons[3]?.pressed&&!state.padCamera){setThird(!state.third);}state.padCamera=!!(pad&&pad.buttons[3]?.pressed);
 if(state.mode==='online'&&clock.elapsedTime-state.lastState>.12){state.lastState=clock.elapsedTime;netSend({type:'state',x:player.x,z:player.z,yaw:player.yaw,region:regionAt(player.x,player.z)?.name||'Open water'});}
 for(const r of remotePlayers.values()){r.group.position.x=THREE.MathUtils.damp(r.group.position.x,r.targetX,5,dt);r.group.position.z=THREE.MathUtils.damp(r.group.position.z,r.targetZ,5,dt);r.group.position.y=heightAt(r.group.position.x,r.group.position.z);r.group.rotation.y=r.yaw;}
}
function updateRangefinder(){
 if(!state.rangefinderActive){$('rangeReadout').style.display='none';return;}
 $('rangeReadout').style.display='block';camera.updateMatrixWorld(true);raycaster.setFromCamera(center,camera);
 let hit=null,dist=Infinity;
 for(const a of animalRecords){if(a.down||a.harvested)continue;const xs=raycaster.intersectObjects(a.meshes,false);if(xs.length&&xs[0].distance<dist){dist=xs[0].distance;hit=a;}}
 $('rangeReadout').textContent=hit?('RANGE  '+dist.toFixed(1)+' M  ·  '+hit.species.toUpperCase()):'RANGEFINDER · NO TARGET IN SIGHT';
}
function updateClock(dt){
 state.day=(state.day+dt*.025)%24;const sun=Math.max(0,Math.sin((state.day-6)/12*Math.PI));
 scene.children.find(o=>o.isHemisphereLight).intensity=.25+sun*1.2;
 scene.children.find(o=>o.isDirectionalLight).intensity=.12+sun*2.0;
 nightLamp.intensity=state.day<6||state.day>18?2.4:0;
 if(state.day%1<.006)state.hunger=Math.max(0,state.hunger-dt*.015);
 if(state.hunger<10)state.health=Math.max(1,state.health-dt*.1);
 if(frameCount%80===0){refreshHUD();regionUpdate();}
}
function showInteractionHint(){
 let text='';if(state.boatMode)text='E · DISEMBARK AT SHORE';
 else if(distance(player.x,player.z,boat.position.x,boat.position.z)<16)text='E · BOARD SPEEDBOAT';
 else if(animalRecords.some(a=>a.down&&!a.harvested&&distance(player.x,player.z,a.wrapper.position.x,a.wrapper.position.z)<11))text='E · HARVEST ANIMAL';
 else{const n=nearestNPC();if(n&&distance(player.x,player.z,n.x,n.z)<13)text='E · '+(n.role==='shop'?'OPEN OUTFITTER': 'TALK TO '+n.name.toUpperCase());else if(distance(player.x,player.z,18,24)<20)text='E · OPEN EXPEDITION BOARD';}
 $('hint').textContent=text;$('hint').classList.toggle('show',!!text);
}
function togglePin(){state.pin={x:player.x,z:player.z};notify('Compass pin dropped at '+Math.round(player.x)+', '+Math.round(player.z),2);$('mapMark').textContent='PIN MARKED AT '+Math.round(player.x)+', '+Math.round(player.z);}
function update(){
 requestAnimationFrame(update);const dt=Math.min(clock.getDelta(),.05);frameCount++;
 if(state.started){
  movePlayer(dt);updateAnimals(dt);updateNPCs(dt);updateClock(dt);updateRangefinder();showInteractionHint();
  for(const m of mixers)m.update(dt);
 }
 if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)$('toast').classList.remove('show');}
 renderer.render(scene,camera);
}
function keydown(e){
 const k=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();keys.add(k);
 if(!state.started)return;
 if(k===' '&&!e.repeat&&player.ground&&!state.boatMode){player.vy=8;player.ground=false;}
 if(k==='e'&&!e.repeat)interact();if(k==='r'&&!e.repeat)reload();if(k==='v'&&!e.repeat)setThird(!state.third);
 if(k==='f'&&!e.repeat){state.rangefinderActive=!state.rangefinderActive;notify(state.rangefinderActive?'Rangefinder active. Aim at an animal to measure distance.':'Rangefinder off.',1.8);}
 if(k==='i'&&!e.repeat)openShop();if(k==='b'&&!e.repeat)openBuild();if(k==='c'&&!e.repeat)openChat();if(k==='m'&&!e.repeat)togglePin();if(k==='k'&&!e.repeat)openMissions();
 if(k==='escape'&&state.selectedBuild){state.selectedBuild=null;notify('Placement cancelled.',1.3);}
}
function keyup(e){keys.delete(e.key.toLowerCase());}
document.addEventListener('keydown',keydown);document.addEventListener('keyup',keyup);
window.addEventListener('blur',()=>{keys.clear();touchKeys.clear();state.mouseAim=false;setAim(state.padAim);});
document.addEventListener('mousemove',e=>{if(document.pointerLockElement===$('game')){player.yaw-=e.movementX*.0021;player.pitch=clamp(player.pitch-e.movementY*.0018,-1.15,1.15);}});
document.addEventListener('mousedown',e=>{if(!state.started)return;if(e.button===2){state.mouseAim=true;setAim(true);}if(e.button===0){if(state.selectedBuild)placeSelected();else fire();}});
document.addEventListener('mouseup',e=>{if(e.button===2){state.mouseAim=false;setAim(state.padAim);}});
document.addEventListener('contextmenu',e=>e.preventDefault());
$('game').addEventListener('click',()=>{if(state.started&&document.pointerLockElement!==$('game'))$('game').requestPointerLock?.();});
$('closeModal').onclick=closeModal;$('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal();});
$('modalBody').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.buy!==undefined)buyWeapon(b.dataset.buy);if(b.dataset.gear!==undefined)buyGear(Number(b.dataset.gear));if(b.dataset.build)placementMode(b.dataset.build);});
$('rangeBtn').onclick=()=>{state.rangefinderActive=!state.rangefinderActive;notify(state.rangefinderActive?'Rangefinder active.':'Rangefinder off.',1.6);};$('shopBtn').onclick=openShop;$('buildBtn').onclick=openBuild;$('chatBtn').onclick=()=>openChat();$('mapBtn').onclick=openMap;$('helpBtn').onclick=()=>openModal('FIELD CONTROLS','<p><b>Move:</b> WASD · mouse look · Shift sprint · Space jump · F rangefinder</p><p><b>Hunt:</b> Hold right mouse to scope · Left mouse to fire · R reload · E harvest · W/S climb</p><p><b>World:</b> E interact · I shop · B build · C chat · M drop map pin · K objectives · V camera</p><p><b>Speedboat:</b> Board at the east dock with E · WASD steer and throttle · E disembark at shore.</p><p><b>Controller:</b> Left stick move · right stick look · LT scope · RT fire · A jump · X reload · B interact · Y camera.</p>');
$('soloBtn').onclick=()=>startGame('solo');$('hostBtn').onclick=()=>connectOnline('host');$('joinBtn').onclick=()=>connectOnline('join');
for(const b of document.querySelectorAll('[data-move]')){const map={forward:'w',back:'s',left:'a',right:'d'},k=map[b.dataset.move];b.onpointerdown=e=>{e.preventDefault();touchKeys.add(k);};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>touchKeys.delete(k);}
for(const b of document.querySelectorAll('[data-act]')){const a=b.dataset.act;b.onpointerdown=e=>{e.preventDefault();if(a==='aim'){state.padAim=true;setAim(true);}if(a==='fire')fire();if(a==='jump'&&player.ground){player.vy=8;player.ground=false;}if(a==='interact')interact();};b.onpointerup=b.onpointercancel=b.onpointerleave=()=>{if(a==='aim'){state.padAim=false;setAim(state.mouseAim);}};}
function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.55));}
window.addEventListener('resize',resize);

scene.add(new THREE.HemisphereLight(0xd8e4e2,0x4b5c43,1.3));const sun=new THREE.DirectionalLight(0xffe5bd,2);sun.position.set(-500,1200,350);scene.add(sun);
buildTerrain();addMainRoad();addInstancedVegetation();buildCamp();addDock();playerAvatar=createHuman(0x4c735c);scene.add(playerAvatar);playerAvatar.visible=false;rifleGroup=createRifle();restorePlaced();refreshHUD();update();
