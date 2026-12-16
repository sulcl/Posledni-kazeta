import * as THREE from 'three';

/* Poslední kazeta — Three.js renderer.
   Skutečné 3D: ortografická izometrická kamera, hloubkový buffer
   řeší překryvy, otáčení světa = pohyb kamery kolem scény.
   Herní logika (cesty, most, vor, portály, roviny) zůstává z prototypu. */

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const D2R=Math.PI/180;

/* ---------- renderer / scene / camera ---------- */
const canvas=document.getElementById('game');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();
scene.fog=new THREE.Fog(0xe8a0a0,38,80);

let W=innerWidth,H=innerHeight;
const camera=new THREE.OrthographicCamera(-1,1,1,-1,18,75);
const CENTER=new THREE.Vector3(4,0.6,3);
let zoom=1,viewH=13.5;
function resize(){
  W=innerWidth;H=innerHeight;
  renderer.setSize(W,H);
  const aspect=W/H;
  viewH=(W<H?13.5:11)/zoom;
  camera.left=-viewH*aspect/2;camera.right=viewH*aspect/2;
  camera.top=viewH/2;camera.bottom=-viewH/2;
  camera.updateProjectionMatrix();
}
addEventListener('resize',resize);

const hemi=new THREE.HemisphereLight(0xffe0c8,0x6a5578,1.05);
scene.add(hemi);
const sun=new THREE.DirectionalLight(0xffc490,1.9);
sun.position.set(-14,16,6);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
sun.shadow.camera.left=-14;sun.shadow.camera.right=14;
sun.shadow.camera.top=14;sun.shadow.camera.bottom=-14;
sun.shadow.camera.far=60;
sun.target.position.copy(CENTER);
scene.add(sun,sun.target);
const fill=new THREE.DirectionalLight(0x9ab8e8,0.35);
fill.position.set(12,8,-10);scene.add(fill);

/* ---------- materials ---------- */
const M={
  slabTop:new THREE.MeshLambertMaterial({color:0xf3d3ac}),
  slabSide:new THREE.MeshLambertMaterial({color:0xd99a78}),
  slabSide2:new THREE.MeshLambertMaterial({color:0xc4836a}),
  rock:new THREE.MeshLambertMaterial({color:0x9a6a7e}),
  rockDark:new THREE.MeshLambertMaterial({color:0x7d5570}),
  motel:new THREE.MeshLambertMaterial({color:0xd98a68}),
  motelSide:new THREE.MeshLambertMaterial({color:0xc2765c}),
  roof:new THREE.MeshLambertMaterial({color:0xecc39e}),
  poolHouse:new THREE.MeshLambertMaterial({color:0xe8b088}),
  window:new THREE.MeshLambertMaterial({color:0x7d93a8,emissive:0x223244}),
  windowLit:new THREE.MeshLambertMaterial({color:0xffd98f,emissive:0xcc8833}),
  teal:new THREE.MeshLambertMaterial({color:0x4fa89c}),
  tealDark:new THREE.MeshLambertMaterial({color:0x3d8a84}),
  wood:new THREE.MeshLambertMaterial({color:0xa87a72}),
  cream:new THREE.MeshLambertMaterial({color:0xfdf3dc}),
  coral:new THREE.MeshLambertMaterial({color:0xe2796b}),
  dark:new THREE.MeshLambertMaterial({color:0x4a3d5c}),
  leaf:new THREE.MeshLambertMaterial({color:0x4f8a72}),
  trunk:new THREE.MeshLambertMaterial({color:0x8a6a5c}),
  water:new THREE.MeshLambertMaterial({color:0x6fc4c8,transparent:true,opacity:0.82}),
  portal:new THREE.MeshBasicMaterial({color:0x7fd8ce,transparent:true,opacity:0.55,side:THREE.DoubleSide}),
  gate:new THREE.MeshBasicMaterial({color:0xb79ae0,transparent:true,opacity:0.55,side:THREE.DoubleSide}),
  beam:new THREE.MeshBasicMaterial({color:0xfff0d0,transparent:true,opacity:0.0}),
};

/* ---------- world building helpers (engine) ---------- */
let world=null;         // group for current level
let interactives=[];    // meshes with userData.kind
function box(parent,x,y,z,w,h,d,mat,opts={}){
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),
    Array.isArray(mat)?mat:mat);
  m.position.set(x,y,z);
  m.castShadow=opts.cast!==false;m.receiveShadow=true;
  if(opts.kind){m.userData.kind=opts.kind;interactives.push(m);}
  parent.add(m);return m;
}
function cyl(parent,x,y,z,rTop,rBot,h,mat,seg=14){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(rTop,rBot,h,seg),mat);
  m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;
  parent.add(m);return m;
}
function slab(parent,tiles,zTop=1,thick=0.88,noCone,heighted){
  // one box per maximal rectangle run: tiles grouped by row
  const set=new Set(tiles.map(t=>t[0]+','+t[1]));
  tiles.forEach(t=>{
    const [x,z]=t;
    const mats=[M.slabSide2,M.slabSide2,M.slabTop,M.rockDark,M.slabSide,M.slabSide];
    const top=heighted?tileH(x,z):zTop;
    const th=heighted?thick+(top-1):thick;
    box(parent,x,top-th/2,z,1,th,1,mats,{cast:false});
  });
  // island rock cone under platform centre
  const cx=tiles.reduce((a,t)=>a+t[0],0)/tiles.length;
  const cz=tiles.reduce((a,t)=>a+t[1],0)/tiles.length;
  if(noCone)return;
  const rock=new THREE.Mesh(new THREE.ConeGeometry(1.85,2.1,7),M.rock);
  rock.rotation.x=Math.PI;rock.position.set(cx,zTop-thick-1.03,cz);
  rock.castShadow=false;rock.receiveShadow=true;
  parent.add(rock);
}
function windowsOnBox(parent,cx,cy,cz,w,h,d,cols,rows,lit){
  const geo=new THREE.PlaneGeometry(0.34,0.42);
  const faces=[
    {n:[0,0,1],rotY:0,        u:'x',off:d/2+0.03,span:w},
    {n:[0,0,-1],rotY:Math.PI, u:'x',off:-d/2-0.03,span:w},
    {n:[1,0,0],rotY:Math.PI/2,u:'z',off:w/2+0.03,span:d},
    {n:[-1,0,0],rotY:-Math.PI/2,u:'z',off:-w/2-0.03,span:d},
  ];
  faces.forEach((f,fi)=>{
    const c=fi<2?cols:Math.max(1,Math.round(cols*d/w));
    for(let r=0;r<rows;r++)for(let i=0;i<c;i++){
      const m=new THREE.Mesh(geo,(lit&&(r*3+i+fi)%3!==1)?M.windowLit:M.window);
      const u=(i+0.5)/c-0.5, v=(r+0.5)/rows-0.5;
      if(f.u==='x')m.position.set(cx+u*f.span*0.82,cy+v*h*0.78,cz+f.off);
      else m.position.set(cx+f.off,cy+v*h*0.78,cz+u*f.span*0.82);
      m.rotation.y=f.rotY;
      parent.add(m);
    }
  });
}
function palm(parent,x,z,lean=0.3,scale=1){
  const g=new THREE.Group();g.position.set(x,tileH(Math.round(x),Math.round(z)),z);parent.add(g);
  const trunk=cyl(g,lean*0.5,0.95*scale,0,0.055,0.085,1.9*scale,M.trunk,8);
  trunk.rotation.z=-lean*0.55;
  const top=new THREE.Group();
  top.position.set(lean*1.05,1.92*scale,0);g.add(top);
  for(let i=0;i<8;i++){
    const frond=new THREE.Mesh(new THREE.ConeGeometry(0.09,1.15*scale,5),M.leaf);
    const a=i/8*Math.PI*2;
    frond.position.set(Math.cos(a)*0.46*scale,-0.04,Math.sin(a)*0.46*scale);
    frond.rotation.set(Math.sin(a)*1.45,0,-Math.cos(a)*1.45);
    frond.scale.set(1.6,1,0.45);
    frond.castShadow=true;top.add(frond);
  }
  const nut=new THREE.Mesh(new THREE.SphereGeometry(0.11,10,8),M.trunk);
  nut.position.y=-0.06;top.add(nut);
  return g;
}
function lamp(parent,x,z){
  const dy=tileH(Math.round(x),Math.round(z))-1;
  cyl(parent,x,1.65+dy,z,0.035,0.05,1.3,M.dark,8);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.13,12,10),
    new THREE.MeshBasicMaterial({color:0xffe2b0}));
  bulb.position.set(x,2.38+dy,z);parent.add(bulb);
  const pt=new THREE.PointLight(0xffc890,0,5);pt.position.set(x,2.38+dy,z);
  pt.userData.lamp=true;parent.add(pt);
}
function bush(parent,x,z,s=1){
  [[0,0,0.34],[0.26,0.1,0.26],[-0.24,0.12,0.24]].forEach(o=>{
    const m=new THREE.Mesh(new THREE.SphereGeometry(o[2]*s,12,10),M.leaf);
    m.position.set(x+o[0]*s,tileH(Math.round(x),Math.round(z))+o[2]*s*0.8,z+o[1]*s);
    m.castShadow=true;m.receiveShadow=true;parent.add(m);
  });
}
function cat(parent,x,z){
  const g=new THREE.Group();g.position.set(x,tileH(Math.round(x),Math.round(z)),z);parent.add(g);
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.17,14,12),M.dark);
  body.scale.set(1,1.15,0.9);body.position.y=0.18;body.castShadow=true;g.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.13,14,12),M.dark);
  head.position.y=0.42;head.castShadow=true;g.add(head);
  [-0.07,0.07].forEach(dx=>{
    const ear=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.11,4),M.dark);
    ear.position.set(dx,0.55,0);g.add(ear);
  });
  const tail=new THREE.Mesh(new THREE.TorusGeometry(0.16,0.035,8,14,Math.PI*0.9),M.dark);
  tail.position.set(0.16,0.12,0);tail.rotation.z=-0.6;g.add(tail);
}
function umbrella(parent,x,z){
  const dy=tileH(Math.round(x),Math.round(z))-1;
  cyl(parent,x,1.55+dy,z,0.03,0.03,1.1,M.wood,8);
  const canopy=new THREE.Mesh(new THREE.ConeGeometry(0.85,0.42,10),
    new THREE.MeshLambertMaterial({color:0xf2a488}));
  canopy.position.set(x,2.2+dy,z);canopy.castShadow=true;parent.add(canopy);
}
function deckChair(parent,x,z,rotY=0.6){
  const g=new THREE.Group();g.position.set(x,1,z);g.rotation.y=rotY;parent.add(g);
  const seat=box(g,0,0.22,0,0.55,0.07,0.95,
    new THREE.MeshLambertMaterial({color:0x7fc9c2}));
  seat.rotation.x=0.18;
  const back=box(g,0,0.5,-0.48,0.55,0.07,0.7,
    new THREE.MeshLambertMaterial({color:0xfdf3dc}));
  back.rotation.x=-0.7;
  [[-0.24,-0.4],[0.24,-0.4],[-0.24,0.4],[0.24,0.4]].forEach(l=>
    cyl(g,l[0],0.11,l[1],0.025,0.025,0.24,M.wood,6));
}
function suitcase(parent,x,z){
  const g=new THREE.Group();g.position.set(x,1,z);g.rotation.y=0.5;parent.add(g);
  box(g,0,0.26,0,0.66,0.52,0.24,new THREE.MeshLambertMaterial({color:0xc98a72}));
  box(g,-0.18,0.26,0.13,0.07,0.54,0.02,M.dark,{cast:false});
  box(g,0.18,0.26,0.13,0.07,0.54,0.02,M.dark,{cast:false});
}
function boombox(parent,x,z){
  const g=new THREE.Group();g.position.set(x,1,z);g.rotation.y=-0.4;parent.add(g);
  box(g,0,0.24,0,0.78,0.48,0.3,M.cream);
  [-0.22,0.22].forEach(dx=>{
    const sp=new THREE.Mesh(new THREE.CylinderGeometry(0.13,0.13,0.04,18),M.dark);
    sp.rotation.x=Math.PI/2;sp.position.set(dx,0.22,0.16);g.add(sp);
  });
  box(g,0,0.34,0.16,0.2,0.14,0.03,M.coral,{cast:false});
}
function pottedPlant(parent,x,z){
  const dy=tileH(Math.round(x),Math.round(z))-1;
  cyl(parent,x,1.18+dy,z,0.2,0.14,0.36,new THREE.MeshLambertMaterial({color:0xc2765c}),12);
  for(let i=0;i<7;i++){
    const leaf=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.55,5),M.leaf);
    const a=i/7*Math.PI*2;
    leaf.position.set(x+Math.cos(a)*0.12,1.55+dy,z+Math.sin(a)*0.12);
    leaf.rotation.set(Math.sin(a)*0.6,0,-Math.cos(a)*0.6);
    leaf.castShadow=true;parent.add(leaf);
  }
}
function portalMesh(parent,x,z,y,kind){
  const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.52,0.07,12,36),
    new THREE.MeshLambertMaterial({color:kind==='gate'?0x8a6ac0:0x3d9a94}));
  ring.position.y=0.85;ring.castShadow=true;g.add(ring);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(0.48,32),
    kind==='gate'?M.gate:M.portal);
  disc.position.y=0.85;g.add(disc);
  // portals/gates are directly tappable walk-to targets: their tile can
  // be occluded by a higher terrace at some rotations, the ring is not
  [ring,disc].forEach(m=>{
    m.userData.kind='goto';m.userData.tile=[x,z];
    m.userData.plane=y<0?'under':'top';interactives.push(m);
  });
  g.userData.spin=[ring,disc];
  return g;
}

/* ---------- backdrop (chillwave / synthwave scenery) ---------- */
const backdrop=new THREE.Group();
const backdropScene=new THREE.Scene();
backdropScene.add(backdrop);
backdropScene.add(new THREE.HemisphereLight(0xffe0c8,0x6a5578,1.1));
const backdropSun=new THREE.DirectionalLight(0xffc490,1.4);
backdropSun.position.set(-6,8,10);backdropScene.add(backdropSun);
const backdropCamera=new THREE.OrthographicCamera(-1,1,1,-1,0.1,80);
backdropCamera.position.set(0,0,40);backdropCamera.lookAt(0,0,0);
let ferrisWheel=null,ferrisCabins=[],lighthouseBeam=null,cloudGroups=[],sailboat=null,starMat=null;
function buildBackdrop(){
  // striped synthwave sun
  const sc=document.createElement('canvas');sc.width=sc.height=512;
  const sg=sc.getContext('2d');
  const grad=sg.createLinearGradient(0,40,0,472);
  grad.addColorStop(0,'#ffe9bb');grad.addColorStop(0.55,'#ffb37e');
  grad.addColorStop(1,'#ff7e9a');
  sg.fillStyle=grad;sg.beginPath();sg.arc(256,256,216,0,Math.PI*2);sg.fill();
  sg.globalCompositeOperation='destination-out';
  let y=300,gap=5;
  while(y<480){sg.fillRect(0,y,512,gap);y+=gap+17;gap+=4;}
  const sunTex=new THREE.CanvasTexture(sc);sunTex.colorSpace=THREE.SRGBColorSpace;
  const sunDisc=new THREE.Mesh(new THREE.PlaneGeometry(5.2,5.2),
    new THREE.MeshBasicMaterial({map:sunTex,transparent:true,fog:false,depthWrite:false}));
  sunDisc.position.set(1.7,3.1,-24);
  backdrop.add(sunDisc);backdrop.userData.sun=sunDisc;
  // mountain silhouettes ring
  const mMat=new THREE.MeshLambertMaterial({color:0x8a6a96});
  const mMat2=new THREE.MeshLambertMaterial({color:0x6f5684});
  [[-3.6,2.6,1.7],[-1.9,3.2,2.2],[-0.2,2.7,1.8],[1.5,3.1,2.0],[3.2,2.7,1.9],[4.6,2.3,1.5]]
  .forEach((m,i)=>{
    const cone=new THREE.Mesh(new THREE.ConeGeometry(m[1],m[2],5),i%2?mMat:mMat2);
    cone.position.set(m[0],-5.5+m[2]/2,-23+(i%2)*1.5);
    cone.rotation.y=i*0.7;backdrop.add(cone);
  });
  // ferris wheel: double rim, spokes, hanging cabins, bulbs, A-frame
  const fw=new THREE.Group();fw.position.set(-2.55,-3.4,-21);fw.scale.setScalar(0.34);
  backdrop.add(fw);
  const fwMat=new THREE.MeshStandardMaterial({color:0x4a3a5e,roughness:0.4,metalness:0.35});
  const fwLight=new THREE.MeshStandardMaterial({color:0x9a82b4,roughness:0.35,metalness:0.4});
  // A-frame legs with cross braces
  [-1,1].forEach(side=>{
    [-0.55,0.55].forEach(zoff=>{
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.13,5.6,8),fwMat);
      leg.position.set(side*1.05,2.45,zoff);
      leg.rotation.z=side>0?-0.38:0.38;fw.add(leg);
    });
  });
  [1.1,2.3,3.5].forEach(y=>{
    const brace=new THREE.Mesh(new THREE.CylinderGeometry(0.045,0.045,2.6-y*0.42,6),fwLight);
    brace.rotation.z=Math.PI/2;brace.position.y=y;fw.add(brace);
  });
  const baseBar=new THREE.Mesh(new THREE.BoxGeometry(3.6,0.28,1.7),fwMat);
  baseBar.position.y=0.05;fw.add(baseBar);
  ferrisWheel=new THREE.Group();ferrisWheel.position.y=5.1;fw.add(ferrisWheel);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(0.34,0.34,1.5,16),
    new THREE.MeshLambertMaterial({color:0xe2796b,emissive:0x441a12}));
  hub.rotation.x=Math.PI/2;ferrisWheel.add(hub);
  [-0.55,0.55].forEach(zoff=>{
    const rim=new THREE.Mesh(new THREE.TorusGeometry(3.1,0.065,8,56),fwMat);
    rim.position.z=zoff;ferrisWheel.add(rim);
    const rimIn=new THREE.Mesh(new THREE.TorusGeometry(2.15,0.04,8,44),fwLight);
    rimIn.position.z=zoff;ferrisWheel.add(rimIn);
  });
  const bulbMat=new THREE.MeshBasicMaterial({color:0xffd98f});
  const cabinColors=[0xe2796b,0x3d9a94,0xf2b84b,0xc94f6d,0x7a5fa8,0xe8913a,0x4f9a72,0xe06a9a];
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2;
    [-0.55,0.55].forEach(zoff=>{
      const spoke=new THREE.Mesh(new THREE.CylinderGeometry(0.032,0.032,3.1,6),fwLight);
      spoke.position.set(Math.cos(a)*1.55,Math.sin(a)*1.55,zoff);
      spoke.rotation.z=a+Math.PI/2;ferrisWheel.add(spoke);
    });
    // rim bulbs between cabins
    for(let b=0;b<3;b++){
      const ba=a+(b+1)/4*Math.PI/4;
      const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.075,8,8),bulbMat);
      bulb.position.set(Math.cos(ba)*3.1,Math.sin(ba)*3.1,0);
      ferrisWheel.add(bulb);
    }
    // hanging cabin with roof and lit window
    const cabin=new THREE.Group();
    cabin.position.set(Math.cos(a)*3.1,Math.sin(a)*3.1,0);
    const hanger=new THREE.Mesh(new THREE.CylinderGeometry(0.035,0.035,0.5,6),fwMat);
    hanger.position.y=-0.22;cabin.add(hanger);
    const body=new THREE.Mesh(new THREE.BoxGeometry(0.78,0.62,0.9),
      new THREE.MeshStandardMaterial({color:cabinColors[i],roughness:0.45,emissive:0x221108}));
    body.position.y=-0.78;cabin.add(body);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(0.62,0.34,4),
      new THREE.MeshLambertMaterial({color:0x5d4a72}));
    roof.position.y=-0.32;roof.rotation.y=Math.PI/4;cabin.add(roof);
    const win=new THREE.Mesh(new THREE.PlaneGeometry(0.52,0.34),
      new THREE.MeshBasicMaterial({color:0xffe9bb}));
    win.position.set(0,-0.74,0.46);cabin.add(win);
    ferrisWheel.add(cabin);ferrisCabins.push(cabin);
  }
  // lighthouse with rotating beam
  const lh=new THREE.Group();lh.position.set(2.75,-5.2,-21);lh.scale.setScalar(0.34);backdrop.add(lh);
  for(let i=0;i<4;i++)
    cyl(lh,0,0.8+i*1.35,0,0.85-i*0.13,0.95-i*0.13,1.35,
      i%2?M.cream:M.coral,14).castShadow=false;
  cyl(lh,0,6.1,0,0.55,0.55,0.7,M.dark,12).castShadow=false;
  const lampBall=new THREE.Mesh(new THREE.SphereGeometry(0.34,14,12),
    new THREE.MeshBasicMaterial({color:0xffe9bb}));
  lampBall.position.y=6.1;lh.add(lampBall);
  const cap=new THREE.Mesh(new THREE.ConeGeometry(0.75,0.7,12),M.dark);
  cap.position.y=6.8;lh.add(cap);
  lighthouseBeam=new THREE.Mesh(new THREE.ConeGeometry(1.7,11,20,1,true),
    new THREE.MeshBasicMaterial({color:0xffe9bb,transparent:true,opacity:0.13,
      side:THREE.DoubleSide,depthWrite:false,fog:false}));
  lighthouseBeam.position.set(2.75,-3.15,-20.5);
  lighthouseBeam.scale.setScalar(0.55);
  lighthouseBeam.rotation.z=Math.PI/2.25;
  backdrop.add(lighthouseBeam);
  // drifting clouds
  const cloudMat=new THREE.MeshLambertMaterial({color:0xf6d9d2,transparent:true,opacity:0.92});
  [[-2.2,5.0,-22,0.42],[1.4,5.7,-23,0.52],[3.2,4.6,-22,0.34],[-3.6,4.2,-21,0.3],[-0.3,6.4,-24,0.6]]
  .forEach(c=>{
    const g=new THREE.Group();g.position.set(c[0],c[1],c[2]);
    [[0,0,1.5],[1.4,-0.15,1.05],[-1.35,-0.2,0.95],[0.5,0.35,1.0]].forEach(o=>{
      const s=new THREE.Mesh(new THREE.SphereGeometry(o[2]*c[3],14,10),cloudMat);
      s.position.set(o[0]*c[3],o[1]*c[3],0);s.scale.y=0.42;g.add(s);
    });
    backdrop.add(g);cloudGroups.push(g);
  });
  // stars (fade in with dusk)
  const starGeo=new THREE.BufferGeometry();
  const pts=[];
  for(let i=0;i<260;i++){
    pts.push((Math.random()-0.5)*10,2.5+Math.random()*5,-25);
  }
  starGeo.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
  starMat=new THREE.PointsMaterial({color:0xfff3df,size:0.14,transparent:true,opacity:0,fog:false});
  backdrop.add(new THREE.Points(starGeo,starMat));
  // sailboat bobbing on the sea
  sailboat=new THREE.Group();sailboat.position.set(2.0,-5.3,-19);sailboat.scale.setScalar(0.5);
  const hull=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.42,0.55),
    new THREE.MeshLambertMaterial({color:0x8a5a52}));
  sailboat.add(hull);
  cyl(sailboat,0,1.1,0,0.035,0.035,2.2,M.dark,6).castShadow=false;
  const sailShape=new THREE.Shape();
  sailShape.moveTo(0,0);sailShape.lineTo(0,1.9);sailShape.lineTo(1.05,0.12);sailShape.closePath();
  const sail=new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
    new THREE.MeshLambertMaterial({color:0xfdf3dc,side:THREE.DoubleSide}));
  sail.position.set(0.05,0.25,0);sailboat.add(sail);
  backdrop.add(sailboat);
}
buildBackdrop();

/* festoon string lights between two points */
function festoon(parent,a,b,sag=0.45){
  const bulbMat=new THREE.MeshBasicMaterial({color:0xffd98f});
  const wireMat=new THREE.LineBasicMaterial({color:0x4a3d5c,transparent:true,opacity:0.7});
  const pts=[];
  for(let i=0;i<=16;i++){
    const t=i/16;
    const p=new THREE.Vector3().lerpVectors(a,b,t);
    p.y-=Math.sin(t*Math.PI)*sag;pts.push(p);
    if(i%2===0&&i>0&&i<16){
      const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,8),bulbMat);
      bulb.position.copy(p);bulb.position.y-=0.07;parent.add(bulb);
    }
  }
  parent.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),wireMat));
}
function grassTuft(parent,x,z){
  for(let i=0;i<5;i++){
    const blade=new THREE.Mesh(new THREE.ConeGeometry(0.035,0.34,4),M.leaf);
    const a=i/5*Math.PI*2;
    blade.position.set(x+Math.cos(a)*0.07,1.15,z+Math.sin(a)*0.07);
    blade.rotation.set(Math.sin(a)*0.45,0,-Math.cos(a)*0.45);
    parent.add(blade);
  }
}
function flowerPatch(parent,x,z){
  grassTuft(parent,x,z);
  [[0.1,0.05,0xf2a488],[-0.12,0.1,0xe2796b],[0.02,-0.13,0xf6ddba]].forEach(f=>{
    const fl=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,8),
      new THREE.MeshLambertMaterial({color:f[2]}));
    fl.position.set(x+f[0],1.3,z+f[1]);parent.add(fl);
  });
}

/* ---------- heights, stairs, ladders ---------- */
function tileH(x,z){
  if(state.plane==='under')return -0.62;
  const v=state.heights&&state.heights[x+','+z];
  return v===undefined?1:v;
}
function edgeKey(a,b){return a[0]+','+a[1]+'>'+b[0]+','+b[1];}
function canStep(a,b){
  if(Math.abs(tileH(a[0],a[1])-tileH(b[0],b[1]))<0.01)return true;
  return state.edges.has(edgeKey(a,b));
}
function buildStairs(parent,ax,az,bx,bz){
  // bold readable staircase from tile a (lower) up to tile b (higher)
  const ha=tileH(ax,az),hb=tileH(bx,bz);
  const dx=bx-ax,dz=bz-az,steps=4;
  const treadMat=new THREE.MeshStandardMaterial({color:0xf6e3c2,roughness:0.75});
  const riserMat=new THREE.MeshStandardMaterial({color:0xb97a56,roughness:0.85});
  const edgeMat=new THREE.MeshStandardMaterial({color:0xe2796b,roughness:0.6});
  for(let i=0;i<steps;i++){
    const t=i/steps;
    const y=ha+(hb-ha)*((i+1)/steps);
    // staircase spans from inside the lower tile to the upper tile edge
    const px=ax+dx*(0.08+t*0.62),pz=az+dz*(0.08+t*0.62);
    const w=dx!==0?0.24:0.84,d=dz!==0?0.24:0.84;
    // solid block under each tread so steps read from every angle
    box(parent,px,(y+ha-0.12)/2,pz,w,Math.max(0.08,y-ha+0.12),d,riserMat,{cast:true});
    box(parent,px,y+0.015,pz,w+0.03,0.05,d+0.03,treadMat,{cast:false});
    // coral nosing stripe on the front edge of each tread
    const nx=px-dx*0.11,nz=pz-dz*0.11;
    box(parent,nx,y+0.045,nz,dx!==0?0.05:0.84,0.03,dz!==0?0.05:0.84,edgeMat,{cast:false});
  }
  // side stringers
  [-0.45,0.45].forEach(off=>{
    const sx=ax+dx*0.39+(dz!==0?off:0),sz=az+dz*0.39+(dx!==0?off:0);
    const len=Math.hypot(0.75,hb-ha);
    const stringer=new THREE.Mesh(new THREE.BoxGeometry(
      dx!==0?len:0.07,0.09,dz!==0?len:0.07),riserMat);
    stringer.position.set(sx,(ha+hb)/2+0.02,sz);
    if(dx!==0)stringer.rotation.z=Math.atan2(hb-ha,0.75)*dx;
    if(dz!==0)stringer.rotation.x=-Math.atan2(hb-ha,0.75)*dz;
    stringer.castShadow=true;parent.add(stringer);
  });
}
function buildLadder(parent,ax,az,bx,bz){
  // ladder against the face between lower tile a and higher tile b
  const ha=tileH(ax,az),hb=tileH(bx,bz);
  const dx=bx-ax,dz=bz-az;
  const fx=ax+dx*0.52,fz=az+dz*0.52;
  const railMat=new THREE.MeshStandardMaterial({color:0x8a5a3a,roughness:0.7});
  [-0.16,0.16].forEach(off=>{
    const px=fx+(dz!==0?off:0),pz=fz+(dx!==0?off:0);
    const rail=new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.028,hb-ha+0.35,8),railMat);
    rail.position.set(px,(ha+hb)/2+0.1,pz);rail.castShadow=true;parent.add(rail);
  });
  const rungs=Math.max(3,Math.round((hb-ha)/0.22));
  for(let i=0;i<=rungs;i++){
    const y=ha+0.12+(hb-ha-0.1)*(i/rungs);
    const rung=new THREE.Mesh(new THREE.CylinderGeometry(0.022,0.022,0.36,8),railMat);
    rung.position.set(fx,y,fz);
    rung.rotation.z=dz!==0?Math.PI/2:0;
    rung.rotation.x=dx!==0?Math.PI/2:0;
    parent.add(rung);
  }
}

/* ---------- game state ---------- */
const rect=(x0,x1,y0,y1)=>{const t=[];for(let x=x0;x<=x1;x++)for(let y=y0;y<=y1;y++)t.push([x,y]);return t;};
const state={
  level:1,time:0,dusk:0,duskTarget:0,
  char:{x:1,z:3},path:[],walking:false,plane:'top',charScale:1,
  collected:false,levelComplete:false,transition:0,
  bridgeAngle:90,bridgeTarget:90,bridgeVel:0,rotating:false,
  raftX:3,raftTarget:3,raftVel:0,onRaft:false,
  viewAngle:0,viewTarget:0,viewVel:0,flip:0,flipTarget:0,
  planeTiles:[],underTiles:[],portals:[],links:[],heights:{},edges:new Set(),charY:1,
  cassettePos:[8,3],cassettePlane:'top',
  teleport:null,portalArm:true,soundOn:false,
};
let LEFT=[],RIGHT=[];
const BRIDGE_LEVELS=[1,4,8],RAFT_LEVELS=[2,5],PLANK_LEVELS=[2,5,7];
const DUSK_START=[0,0.45,0.75,0.82,0.87,0.91,0.95,0.98];
const DUSK_END=[0.45,0.75,0.82,0.87,0.91,0.95,0.98,1];
/* Texty úrovní jsou ve slovnících (src/texty.js), tady jen klíče. */
const levelTitle=n=>I18n.t('kazeta.uroven'+n);
const levelHint=n=>'kazeta.hint'+n;
const failHint=n=>'kazeta.fail'+n;
const PIVOT=[4,3];
let bridgeGroup=null,signGroup=null,raftGroup=null,cassetteGroup=null,
    charGroup=null,beamMesh=null,plankMesh=null,portalGroups=[];
const hintEl=document.getElementById('hint');
const titleEl=document.getElementById('subtitle');
let aktualniHint='kazeta.hint1';
function setHint(klic){aktualniHint=klic;hintEl.textContent=I18n.t(klic);}
/* Nápisy ve scéně (CanvasTexture) — při přepnutí jazyka se překreslí. */
let napisy=[];
function registrujNapis(tex,draw){napisy.push({tex,draw});draw();}

function buildCharacter(){
  const g=new THREE.Group();
  const skin=new THREE.MeshStandardMaterial({color:0xf2bd96,roughness:0.65});
  const jacket=new THREE.MeshStandardMaterial({color:0x2f5a52,roughness:0.45});
  const jacketDark=new THREE.MeshStandardMaterial({color:0x26473f,roughness:0.5});
  const sleeveMat=new THREE.MeshStandardMaterial({color:0xf3e3c2,roughness:0.6});
  const ribMat=new THREE.MeshStandardMaterial({color:0xe2796b,roughness:0.7});
  const jeans=new THREE.MeshStandardMaterial({color:0x3f5a78,roughness:0.8});
  const hairMat=new THREE.MeshStandardMaterial({color:0x4a3226,roughness:0.85});
  // legs: jeans + sneakers
  g.userData.legs=[];g.userData.arms=[];
  [-0.1,0.1].forEach(dx=>{
    const hip=new THREE.Group();hip.position.set(dx,0.46,0);g.add(hip);
    const leg=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.065,0.42,10),jeans);
    leg.position.y=-0.22;leg.castShadow=true;hip.add(leg);
    const shoe=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.09,0.27),
      new THREE.MeshStandardMaterial({color:0xfdf3dc,roughness:0.5}));
    shoe.position.set(0,-0.415,0.05);shoe.castShadow=true;hip.add(shoe);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.155,0.035,0.1),
      new THREE.MeshStandardMaterial({color:0xd96a4e,roughness:0.5}));
    stripe.position.set(0,-0.41,0.13);hip.add(stripe);
    g.userData.legs.push(hip);
  });
  // bomber / baseball jacket: smooth body, ribbed hem and collar
  const torso=new THREE.Mesh(new THREE.CylinderGeometry(0.235,0.27,0.56,20),jacket);
  torso.scale.set(1,1,0.86);torso.position.y=0.74;torso.castShadow=true;g.add(torso);
  const chest=new THREE.Mesh(new THREE.SphereGeometry(0.25,20,14),jacket);
  chest.scale.set(1,0.75,0.86);chest.position.y=0.98;chest.castShadow=true;g.add(chest);
  const hem=new THREE.Mesh(new THREE.CylinderGeometry(0.275,0.28,0.11,20),ribMat);
  hem.scale.set(1,1,0.86);hem.position.y=0.48;g.add(hem);
  const hemStripe=new THREE.Mesh(new THREE.CylinderGeometry(0.282,0.282,0.03,20),sleeveMat);
  hemStripe.scale.set(1,1,0.86);hemStripe.position.y=0.5;g.add(hemStripe);
  // snap-button placket + chest patch with letter
  const zip=new THREE.Mesh(new THREE.BoxGeometry(0.045,0.54,0.02),
    new THREE.MeshStandardMaterial({color:0x1e3a34,roughness:0.4}));
  zip.position.set(0,0.76,0.235);g.add(zip);
  [0.58,0.74,0.9].forEach(y=>{
    const btn=new THREE.Mesh(new THREE.SphereGeometry(0.02,8,8),
      new THREE.MeshBasicMaterial({color:0xf6ddba}));
    btn.position.set(0,y,0.25);g.add(btn);
  });
  const patchCanvas=document.createElement('canvas');
  patchCanvas.width=patchCanvas.height=128;
  const pc=patchCanvas.getContext('2d');
  pc.fillStyle='#e2796b';pc.beginPath();pc.arc(64,64,58,0,Math.PI*2);pc.fill();
  pc.strokeStyle='#f6ddba';pc.lineWidth=7;pc.stroke();
  pc.fillStyle='#fff3df';pc.font='700 74px Georgia,serif';
  pc.textAlign='center';pc.textBaseline='middle';pc.fillText('K',64,68);
  const patchTex=new THREE.CanvasTexture(patchCanvas);
  patchTex.colorSpace=THREE.SRGBColorSpace;
  const patch=new THREE.Mesh(new THREE.CircleGeometry(0.085,24),
    new THREE.MeshBasicMaterial({map:patchTex,transparent:true}));
  patch.position.set(-0.13,0.88,0.225);patch.rotation.y=-0.25;g.add(patch);
  const collar=new THREE.Mesh(new THREE.TorusGeometry(0.155,0.055,10,22),ribMat);
  collar.rotation.x=Math.PI/2;collar.position.y=1.08;collar.castShadow=true;g.add(collar);
  const collarStripe=new THREE.Mesh(new THREE.TorusGeometry(0.165,0.018,8,22),sleeveMat);
  collarStripe.rotation.x=Math.PI/2;collarStripe.position.y=1.1;g.add(collarStripe);
  // arms in jacket sleeves + hands
  [-1,1].forEach(side=>{
    const shoulderPivot=new THREE.Group();
    shoulderPivot.position.set(side*0.27,0.96,0.02);g.add(shoulderPivot);
    const arm=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.072,0.54,12),sleeveMat);
    arm.position.set(side*0.06,-0.25,0);
    arm.rotation.z=side*0.2;arm.castShadow=true;shoulderPivot.add(arm);
    g.userData.arms.push(shoulderPivot);
    const shoulder=new THREE.Mesh(new THREE.SphereGeometry(0.11,14,10),sleeveMat);
    shoulder.position.set(side*0.26,0.97,0.02);g.add(shoulder);
    const cuff=new THREE.Mesh(new THREE.CylinderGeometry(0.075,0.075,0.09,12),ribMat);
    cuff.position.set(side*0.12,-0.47,0.01);cuff.rotation.z=side*0.2;shoulderPivot.add(cuff);
    const hand=new THREE.Mesh(new THREE.SphereGeometry(0.065,10,8),skin);
    hand.position.set(side*0.14,-0.54,0.02);shoulderPivot.add(hand);
  });
  // head + face
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.21,22,18),skin);
  head.position.y=1.28;head.castShadow=true;g.add(head);
  [-0.075,0.075].forEach(dx=>{
    const eye=new THREE.Mesh(new THREE.SphereGeometry(0.022,8,8),
      new THREE.MeshBasicMaterial({color:0x33241e}));
    eye.position.set(dx,1.3,0.2);g.add(eye);
    const cheek=new THREE.Mesh(new THREE.SphereGeometry(0.04,8,8),
      new THREE.MeshBasicMaterial({color:0xf2a488,transparent:true,opacity:0.65}));
    cheek.scale.set(1,0.6,0.4);cheek.position.set(dx*1.7,1.22,0.18);g.add(cheek);
  });
  const nose=new THREE.Mesh(new THREE.SphereGeometry(0.028,8,8),skin);
  nose.position.set(0,1.25,0.21);g.add(nose);
  // proper hair: swept fringe + volume on top and back
  const hairTop=new THREE.Mesh(new THREE.SphereGeometry(0.225,22,14,0,Math.PI*2,0,Math.PI*0.58),hairMat);
  hairTop.position.set(0,1.33,-0.015);hairTop.rotation.x=-0.18;
  hairTop.castShadow=true;g.add(hairTop);
  const fringe=new THREE.Mesh(new THREE.SphereGeometry(0.2,18,12),hairMat);
  fringe.scale.set(1.05,0.5,0.75);
  fringe.position.set(0.03,1.44,0.1);fringe.rotation.z=-0.12;g.add(fringe);
  [-0.16,0,0.16].forEach((dx,i)=>{
    const tuft=new THREE.Mesh(new THREE.ConeGeometry(0.07,0.2,8),hairMat);
    tuft.position.set(dx,1.52,-0.04+i*0.02);
    tuft.rotation.z=-dx*1.6;tuft.rotation.x=-0.35;g.add(tuft);
  });
  const hairBack=new THREE.Mesh(new THREE.SphereGeometry(0.21,18,12),hairMat);
  hairBack.scale.set(0.98,0.9,0.7);
  hairBack.position.set(0,1.3,-0.09);g.add(hairBack);
  // headphones over the hair
  const band=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.028,8,24,Math.PI),
    new THREE.MeshStandardMaterial({color:0x3a3348,roughness:0.35}));
  band.position.y=1.3;g.add(band);
  [-1,1].forEach(side=>{
    const cup=new THREE.Mesh(new THREE.CylinderGeometry(0.105,0.105,0.075,18),
      new THREE.MeshStandardMaterial({color:0xe2796b,roughness:0.35}));
    cup.rotation.z=Math.PI/2;cup.position.set(side*0.235,1.28,0);
    cup.castShadow=true;g.add(cup);
    const pad=new THREE.Mesh(new THREE.CylinderGeometry(0.08,0.08,0.03,16),
      new THREE.MeshStandardMaterial({color:0x3a3348,roughness:0.7}));
    pad.rotation.z=Math.PI/2;pad.position.set(side*0.2,1.28,0);g.add(pad);
  });
  // walkman on the hip with cassette window + cable to headphones
  const wm=new THREE.Group();wm.position.set(0.3,0.52,0.14);wm.rotation.y=0.35;g.add(wm);
  const wmBody=new THREE.Mesh(new THREE.BoxGeometry(0.2,0.3,0.07),
    new THREE.MeshStandardMaterial({color:0x2f3a52,roughness:0.3}));
  wmBody.castShadow=true;wm.add(wmBody);
  const wmWin=new THREE.Mesh(new THREE.BoxGeometry(0.15,0.17,0.015),
    new THREE.MeshStandardMaterial({color:0xf6ddba,roughness:0.25}));
  wmWin.position.set(0,0.03,0.04);wm.add(wmWin);
  [-0.04,0.04].forEach(dx=>{
    const reel=new THREE.Mesh(new THREE.CylinderGeometry(0.028,0.028,0.02,12),
      new THREE.MeshBasicMaterial({color:0x33241e}));
    reel.rotation.x=Math.PI/2;reel.position.set(dx,0.03,0.05);wm.add(reel);
  });
  const cablePts=[
    new THREE.Vector3(0.24,1.24,0.02),
    new THREE.Vector3(0.38,1.02,0.14),
    new THREE.Vector3(0.34,0.8,0.2),
    new THREE.Vector3(0.31,0.66,0.17),
  ];
  const cable=new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cablePts),20,0.012,6),
    new THREE.MeshBasicMaterial({color:0x2c2638}));
  g.add(cable);
  return g;
}
function buildCassette(){
  const g=new THREE.Group();
  const shell=new THREE.MeshLambertMaterial({color:0xfff6e0,emissive:0xaa7733});
  box(g,0,0,0,0.84,0.54,0.14,shell,{cast:false});
  box(g,0,0.1,0.07,0.6,0.16,0.02,new THREE.MeshLambertMaterial({color:0xf2b8a0}),{cast:false});
  [-0.16,0.16].forEach(dx=>{
    const reel=new THREE.Mesh(new THREE.CylinderGeometry(0.09,0.09,0.04,18),M.dark);
    reel.rotation.x=Math.PI/2;reel.position.set(dx,-0.08,0.07);g.add(reel);
  });
  const glow=new THREE.PointLight(0xffd98f,1.4,5);g.add(glow);
  g.traverse(m=>{
    if(m.isMesh){m.userData.kind='cassette';interactives.push(m);}
  });
  return g;
}

function setupLevel(n){
  state.level=n;state.collected=false;state.levelComplete=false;
  state.path=[];state.walking=false;state.plane='top';
  state.teleport=null;state.charScale=1;state.portalArm=true;state.flip=0;state.flipTarget=0;
  state.bridgeAngle=90;state.bridgeTarget=90;state.bridgeVel=0;state.rotating=false;
  state.raftX=3.15;state.raftTarget=3.15;state.raftVel=0;state.onRaft=false;
  state.viewAngle=0;state.viewTarget=0;state.viewVel=0;
  state.dusk=DUSK_START[n-1];state.duskTarget=state.dusk;
  state.char={x:1,z:3};
  if(n===3||n===6){
    LEFT=rect(0,2,2,4).concat([[4,2],[4,3],[4,4]]);
    RIGHT=n===3?[[6,2],[7,2],[8,2],[7,3]]:rect(6,8,2,3);
  }else if(n===8){
    LEFT=rect(0,2,2,4).concat([[5,4]]);
    RIGHT=[[6,2],[7,2],[8,2],[7,3]];
  }else if(n===5||n===7){
    LEFT=rect(0,2,2,4);
    RIGHT=[[6,2],[6,3],[6,4],[7,2],[7,4],[8,3]];
  }else if(n===2){
    LEFT=rect(0,2,2,4);
    RIGHT=rect(6,8,2,4).filter(t=>!(t[0]===7&&t[1]===3));
  }else{LEFT=rect(0,2,2,4);RIGHT=rect(6,8,2,4);}
  state.underTiles=(n===3||n===8)?rect(6,8,3,5):[];
  state.links=(n===3||n===6)?[{a:[2,3],b:[4,3],view:90,plane:'top'}]
    :n===7?[{a:[2,3],b:[6,3],view:90,plane:'top'}]:[];
  state.portals=n===3?[
    {x:4,z:4,plane:'top',to:{x:6,z:2,plane:'top'},kind:'portal'},
    {x:6,z:2,plane:'top',to:{x:4,z:4,plane:'top'},kind:'portal'},
    {x:7,z:3,plane:'top',to:{x:7,z:4,plane:'under'},kind:'gate'},
    {x:7,z:4,plane:'under',to:{x:7,z:3,plane:'top'},kind:'gate'},
  ]:n===6?[
    {x:4,z:4,plane:'top',to:{x:8,z:2,plane:'top'},kind:'portal'},
    {x:8,z:2,plane:'top',to:{x:4,z:4,plane:'top'},kind:'portal'},
  ]:n===8?[
    {x:5,z:4,plane:'top',to:{x:6,z:2,plane:'top'},kind:'portal'},
    {x:6,z:2,plane:'top',to:{x:5,z:4,plane:'top'},kind:'portal'},
    {x:7,z:3,plane:'top',to:{x:7,z:4,plane:'under'},kind:'gate'},
    {x:7,z:4,plane:'under',to:{x:7,z:3,plane:'top'},kind:'gate'},
  ]:[];
  // terraces: tile heights + stair/ladder edges (Monument Valley height play)
  const H={},E=new Set();
  const setH=(tiles,v)=>tiles.forEach(t=>{H[t[0]+','+t[1]]=v;});
  const edge=(a,b)=>{E.add(edgeKey(a,b));E.add(edgeKey(b,a));};
  if(n===1){
    setH(rect(8,8,2,4),1.55);edge([7,3],[8,3]);
    setH(rect(0,2,2,2),1.55);edge([1,3],[1,2]);
  }else if(n===2){
    setH(rect(0,2,2,2),1.55);edge([1,3],[1,2]);
    setH([[7,3],[8,2],[8,3],[8,4]],1.55);edge([6,3],[7,3]);
  }else if(n===3){
    setH([[4,2],[4,3],[4,4],[6,2],[7,2],[7,3]],1.55);
    setH([[8,2]],2.1);edge([7,2],[8,2]);edge([7,2],[7,3]);edge([6,2],[7,2]);
  }else if(n===4){
    setH(rect(0,2,2,2),1.55);edge([1,3],[1,2]);
    setH(rect(8,8,2,4),1.55);edge([7,3],[8,3]);
    setH([[6,2],[6,4]],1.55);edge([6,3],[6,2]);edge([7,4],[6,4]);
  }else if(n===5){
    setH([[7,2],[7,4],[7,3]],1.55);setH([[8,3]],2.1);
    edge([6,2],[7,2]);edge([6,4],[7,4]);edge([6,3],[7,3]);edge([7,3],[8,3]);
  }else if(n===6){
    setH([[4,2],[4,3],[4,4],[6,2],[7,2],[6,3],[7,3]],1.55);
    setH([[8,2],[8,3]],2.1);edge([7,2],[8,2]);
  }else if(n===7){
    setH([[6,2],[6,3],[6,4],[7,3]],1.55);
    setH([[7,2],[7,4],[8,3]],2.1);
    edge([6,2],[7,2]);edge([6,4],[7,4]);edge([6,3],[7,3]);edge([7,3],[8,3]);
  }else if(n===8){
    setH([[5,4],[6,2],[7,2],[7,3]],1.55);
    setH([[8,2]],2.1);edge([5,3],[5,4]);edge([7,2],[8,2]);edge([7,2],[7,3]);
  }
  state.heights=H;state.edges=E;state.charY=1;
  state.cassettePos=(n===3||n===8)?[8,4]:[8,3];
  state.cassettePlane=(n===3||n===8)?'under':'top';
  titleEl.textContent=levelTitle(n);
  setHint(levelHint(n));
  buildWorld();
}

function buildWorld(){
  if(world){scene.remove(world);}
  world=new THREE.Group();scene.add(world);
  interactives=[];portalGroups=[];napisy=[];
  bridgeGroup=signGroup=raftGroup=beamMesh=plankMesh=null;
  const n=state.level;
  // platforms
  if(n===3||n===6||n===8){
    slab(world,LEFT.filter(t=>t[0]<3),1,0.88,false,true);
    slab(world,LEFT.filter(t=>t[0]>=3),1,0.88,false,true);
    slab(world,RIGHT,1,0.88,false,true);
    if(state.underTiles.length)slab(world,state.underTiles,-0.05,0.45,true);
    // underside dressing so the flipped world reads as a real map
    if(state.underTiles.length)[[6.2,3.2],[7.8,3.3],[6.3,4.8],[7.9,4.9],[7,5.2]].forEach(p=>{
      const cord=new THREE.Mesh(new THREE.CylinderGeometry(0.012,0.012,0.55,5),M.dark);
      cord.position.set(p[0],-0.8,p[1]);world.add(cord);
      const lamp=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,10),
        new THREE.MeshBasicMaterial({color:0xffd98f}));
      lamp.position.set(p[0],-1.12,p[1]);world.add(lamp);
      const pl=new THREE.PointLight(0xffc98f,0.55,3.2);
      pl.position.set(p[0],-1.15,p[1]);world.add(pl);
    });
    if(state.underTiles.length)[[6.4,4.4],[8.3,3.6],[7.4,4.7]].forEach(p=>{
      const crystal=new THREE.Mesh(new THREE.ConeGeometry(0.14,0.55,6),
        new THREE.MeshStandardMaterial({color:0x7fe0d4,emissive:0x1d5a52,roughness:0.25}));
      crystal.rotation.x=Math.PI;crystal.position.set(p[0],-0.82,p[1]);
      world.add(crystal);
    });
  }else{
    slab(world,LEFT,1,0.88,false,true);slab(world,RIGHT,1,0.88,false,true);
  }
  // stairs / ladders for every registered height edge
  const seenEdge=new Set();
  state.edges.forEach(k=>{
    const [a,b]=k.split('>').map(s=>s.split(',').map(Number));
    const pair=[a.join(','),b.join(',')].sort().join('|');
    if(seenEdge.has(pair))return;seenEdge.add(pair);
    const lo=tileH(a[0],a[1])<tileH(b[0],b[1])?a:b;
    const hi=lo===a?b:a;
    const dh=tileH(hi[0],hi[1])-tileH(lo[0],lo[1]);
    const walk=walkableSet();
    if(!walk.has(lo.join(','))&&state.level!==2&&state.level!==5&&state.level!==7)return;
    if(dh>0.6)buildLadder(world,lo[0],lo[1],hi[0],hi[1]);
    else buildStairs(world,lo[0],lo[1],hi[0],hi[1]);
  });
  if(n===1)buildLevel1();
  else if(n===2)buildLevel2();
  else if(n===3)buildLevel3();
  else if(n===4)buildLevel4();
  else if(n===5)buildLevel5();
  else if(n===6)buildLevel6();
  else if(n===7)buildLevel7();
  else buildLevel8();
  // cassette + character
  cassetteGroup=buildCassette();
  const under=state.cassettePlane==='under';
  cassetteGroup.position.set(state.cassettePos[0],under?-1.25:tileH(state.cassettePos[0],state.cassettePos[1])+0.55,state.cassettePos[1]);
  if(under){
    const beacon=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.3,1.6,16,1,true),
      new THREE.MeshBasicMaterial({color:0xffe9bb,transparent:true,opacity:0.28,
        side:THREE.DoubleSide,depthWrite:false}));
    beacon.position.set(state.cassettePos[0],-0.6,state.cassettePos[1]);
    world.add(beacon);
  }
  if(under)cassetteGroup.rotation.x=Math.PI;
  world.add(cassetteGroup);
  charGroup=buildCharacter();world.add(charGroup);
  const halo=new THREE.Mesh(new THREE.RingGeometry(0.34,0.42,32),
    new THREE.MeshBasicMaterial({color:0xffe9bb,transparent:true,opacity:0.0,
      side:THREE.DoubleSide,depthTest:false}));
  halo.renderOrder=99;charGroup.add(halo);charGroup.userData.halo=halo;
  const charLight=new THREE.PointLight(0xffd98f,0,4);
  charLight.position.y=0.9;charGroup.add(charLight);
  charGroup.userData.light=charLight;
  updateCharMesh(0);
}

function buildLevel1(){
  // motel
  const motel=new THREE.Group();world.add(motel);
  box(motel,7.4,2.05,0.9,2.7,3.0,1.5,[M.motelSide,M.motelSide,M.roof,M.motel,M.motel,M.motelSide]);
  windowsOnBox(motel,7.4,2.05,0.9,2.7,3.0,1.5,4,3,true);
  box(motel,7.4,3.66,0.9,2.98,0.22,1.78,M.roof);
  box(motel,6.7,3.9,0.75,0.52,0.28,0.42,M.cream);
  cyl(motel,8.15,4.2,0.65,0.02,0.02,0.9,M.dark,6);
  // awning stripes over south face
  for(let i=0;i<6;i++){
    const a=box(motel,6.35+i*0.42,0.95,1.85,0.42,0.06,0.5,
      i%2?M.cream:M.coral,{cast:false});
    a.rotation.x=0.5;
  }
  // bridge: rotating group at pivot
  bridgeGroup=new THREE.Group();
  bridgeGroup.position.set(PIVOT[0],1.04,PIVOT[1]);world.add(bridgeGroup);
  for(let i=0;i<9;i++){
    const along=-1.72+(i+0.5)/9*3.44;
    box(bridgeGroup,along,0,0,0.38,0.14,0.8,i%2?M.teal:M.tealDark,{kind:'bridge'});
  }
  [-0.4,0.4].forEach(side=>{
    for(let i=0;i<=6;i++){
      const along=-1.6+i/6*3.2;
      cyl(bridgeGroup,along,0.24,side,0.025,0.025,0.42,M.wood,6);
    }
    const rail=cyl(bridgeGroup,0,0.45,side,0.028,0.028,3.3,M.wood,6);
    rail.rotation.z=Math.PI/2;
  });
  // sign pole + board
  signGroup=new THREE.Group();
  signGroup.position.set(PIVOT[0],1.04,PIVOT[1]);world.add(signGroup);
  cyl(signGroup,0,1.0,0,0.06,0.09,2.0,M.dark,10);
  const board=box(signGroup,0,2.25,0,2.5,0.72,0.1,M.cream,{kind:'sign'});
  const signCanvas=document.createElement('canvas');
  signCanvas.width=1024;signCanvas.height=288;
  const sg=signCanvas.getContext('2d');
  const signTex=new THREE.CanvasTexture(signCanvas);
  registrujNapis(signTex,()=>{
    sg.fillStyle='#f6ddba';sg.fillRect(0,0,1024,288);
    sg.strokeStyle='#c2765c';sg.lineWidth=14;sg.strokeRect(18,18,988,252);
    sg.fillStyle='#8a4a52';sg.textAlign='center';sg.textBaseline='middle';
    sg.font='700 138px "Avenir Next","Segoe UI",sans-serif';
    sg.fillText(I18n.t('kazeta.napisLetovisko'),512,150);
  });
  signTex.colorSpace=THREE.SRGBColorSpace;signTex.anisotropy=4;
  [0.075,-0.075].forEach((zo,i)=>{
    const face=new THREE.Mesh(new THREE.PlaneGeometry(2.42,0.68),
      new THREE.MeshLambertMaterial({map:signTex,emissive:0x664422,emissiveMap:signTex}));
    face.position.set(0,2.25,zo);
    if(i===1)face.rotation.y=Math.PI;
    signGroup.add(face);
  });
  // props
  palm(world,0.05,2.05,-0.5,1.05);palm(world,6.05,4.2,0.55,0.9);
  lamp(world,2.3,2.25);lamp(world,6.25,2.3);
  umbrella(world,0.3,4.35);deckChair(world,1.5,4.35);
  suitcase(world,0.55,3.35);boombox(world,1.65,2.25);
  bush(world,2.35,2.15,0.9);bush(world,6.15,2.2,0.85);
  pottedPlant(world,6.35,2.6);cat(world,6.45,4.25);
  festoon(world,new THREE.Vector3(0.05,3.1,2.05),new THREE.Vector3(2.3,2.45,2.25));
  festoon(world,new THREE.Vector3(6.25,2.45,2.3),new THREE.Vector3(6.05,2.95,4.2));
  flowerPatch(world,2.35,4.35);grassTuft(world,0.3,2.35);grassTuft(world,8.35,4.35);
  // balcony railings on motel south face
  [1.55,2.55].forEach(y=>{
    box(motel,7.4,y-0.32,1.78,2.5,0.08,0.34,M.cream);
    for(let i=0;i<9;i++)
      cyl(motel,6.3+i*0.275,y-0.05,1.92,0.018,0.018,0.5,M.dark,5);
    const rail=cyl(motel,7.4,y+0.2,1.92,0.025,0.025,2.5,M.dark,6);
    rail.rotation.z=Math.PI/2;
  });
}

function buildLevel2(){
  // pool house
  const ph=new THREE.Group();world.add(ph);
  box(ph,3.7,1.6,0.45,2.2,2.0,1.05,
    [M.motelSide,M.motelSide,M.roof,M.poolHouse,M.poolHouse,M.motelSide]);
  windowsOnBox(ph,3.7,1.6,0.45,2.2,2.0,1.05,3,2,true);
  box(ph,3.7,2.7,0.45,2.48,0.22,1.3,M.roof);
  box(ph,3.7,3.05,0.45,1.7,0.5,0.12,M.cream);
  const poolCanvas=document.createElement('canvas');
  poolCanvas.width=640;poolCanvas.height=192;
  const pg=poolCanvas.getContext('2d');
  const poolTex=new THREE.CanvasTexture(poolCanvas);
  registrujNapis(poolTex,()=>{
    pg.fillStyle='#f6ddba';pg.fillRect(0,0,640,192);
    pg.strokeStyle='#3d8a84';pg.lineWidth=10;pg.strokeRect(14,14,612,164);
    pg.fillStyle='#2f6a72';pg.textAlign='center';pg.textBaseline='middle';
    pg.font='700 104px "Avenir Next","Segoe UI",sans-serif';
    pg.fillText(I18n.t('kazeta.napisBazen'),320,102);
  });
  poolTex.colorSpace=THREE.SRGBColorSpace;
  [0.83,-0.83].forEach((zo,i)=>{
    const face=new THREE.Mesh(new THREE.PlaneGeometry(1.62,0.44),
      new THREE.MeshLambertMaterial({map:poolTex,emissive:0x335555,emissiveMap:poolTex}));
    face.position.set(3.7,3.05,0.45+zo*0.75);
    if(i===1)face.rotation.y=Math.PI;
    ph.add(face);
  });
  // diving board
  cyl(ph,4,1.75,1.55,0.05,0.05,1.5,M.dark,8);
  box(ph,4,2.52,1.95,0.42,0.08,0.95,M.cream);
  // pool basin between banks
  const basin=new THREE.Group();world.add(basin);
  box(basin,4,0.42,3,2.6,0.84,2.2,
    [M.slabSide2,M.slabSide2,M.tealDark,M.rockDark,M.slabSide,M.slabSide],{cast:false});
  const waterMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{uTime:{value:0},uDusk:{value:0.45},uRaft:{value:new THREE.Vector2(0.13,0.5)}},
    vertexShader:`
      uniform float uTime;varying vec2 vUv;varying float vWave;
      void main(){vUv=uv;vec3 p=position;
        float w=sin(p.x*7.0+uTime*2.1)*0.034+cos(p.y*9.0-uTime*1.7)*0.03+sin((p.x+p.y)*13.0+uTime*2.8)*0.014;
        p.z+=w;vWave=w*14.0;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.0);}`,
    fragmentShader:`
      uniform float uTime;uniform float uDusk;uniform vec2 uRaft;
      varying vec2 vUv;varying float vWave;
      float caustic(vec2 uv,float t){
        vec2 p=mod(uv*6.28318,6.28318)-250.0;
        vec2 i=p;float c=1.0;float inten=0.005;
        for(int n=0;n<4;n++){
          float tt=t*(1.0-(3.5/float(n+1)));
          i=p+vec2(cos(tt-i.x)+sin(tt+i.y),sin(tt-i.y)+cos(tt+i.x));
          c+=1.0/length(vec2(p.x/(sin(i.x+tt)/inten),p.y/(cos(i.y+tt)/inten)));
        }
        c/=4.0;c=1.17-pow(c,1.4);
        return pow(abs(c),7.0);
      }
      void main(){
        vec3 deep=mix(vec3(0.10,0.52,0.58),vec3(0.07,0.34,0.46),uDusk);
        vec3 shallow=mix(vec3(0.42,0.8,0.78),vec3(0.26,0.56,0.62),uDusk);
        vec3 col=mix(deep,shallow,vUv.y*0.6+vWave*0.25);
        float ca=caustic(vUv*2.2,uTime*0.45);
        col+=ca*vec3(0.38,0.5,0.47);
        float sparkle=smoothstep(0.94,1.0,sin(vUv.x*140.0+uTime*2.0)*sin(vUv.y*120.0-uTime*1.6));
        col+=sparkle*0.4;
        float ripple=sin(vUv.x*46.0+uTime*2.4+sin(vUv.y*30.0-uTime*1.8)*1.6);
        col+=smoothstep(0.78,1.0,ripple)*0.16;
        float ripple2=sin(vUv.y*38.0-uTime*2.0+sin(vUv.x*24.0+uTime*1.4)*1.4);
        col+=smoothstep(0.8,1.0,ripple2)*0.13;
        // sun glints dancing on wave crests
        float glint=pow(max(0.0,sin(vUv.x*90.0+uTime*3.1)*sin(vUv.y*74.0-uTime*2.3)),6.0);
        col+=glint*vec3(1.0,0.82,0.55)*0.3;
        // expanding ripple rings around the raft and the flamingo
        vec2 rp=vUv-uRaft;rp.x*=1.21;
        float rd=length(rp);
        float rings=sin(rd*70.0-uTime*4.2)*exp(-rd*5.5);
        col+=smoothstep(0.5,1.0,rings)*0.26;
        vec2 fp=vUv-vec2(0.2,0.86);fp.x*=1.21;
        float fd=length(fp);
        float frings=sin(fd*80.0-uTime*3.4)*exp(-fd*7.0);
        col+=smoothstep(0.6,1.0,frings)*0.2;
        // breathing foam at the pool edges
        float edge=smoothstep(0.0,0.07,vUv.x)*smoothstep(1.0,0.93,vUv.x)
                  *smoothstep(0.0,0.07,vUv.y)*smoothstep(1.0,0.93,vUv.y);
        float foam=(1.0-edge)*(0.55+0.45*sin(uTime*2.2+vUv.x*22.0+vUv.y*18.0));
        col=mix(col,vec3(0.92,0.98,0.97),clamp(foam,0.0,1.0)*0.35);
        gl_FragColor=vec4(col,0.9);
      }`});
  const water=new THREE.Mesh(new THREE.PlaneGeometry(2.3,1.9,36,28),waterMat);
  water.rotation.x=-Math.PI/2;water.position.set(4,0.94,3);
  basin.add(water);
  basin.userData.water=water;basin.userData.waterMat=waterMat;
  world.userData.basin=basin;
  // mosaic rim + lane lines + buoys
  [[4,1.98,2.62,0.16],[4,4.02,2.62,0.16]].forEach(r=>
    box(basin,r[0],1.0,r[1],r[2],0.1,r[3],M.cream,{cast:false}));
  [[2.72,3],[5.28,3]].forEach(r=>
    box(basin,r[0],1.0,r[1],0.16,0.1,2.2,M.cream,{cast:false}));
  [-0.55,0,0.55].forEach(dz=>
    box(basin,4,0.855,3+dz,2.2,0.02,0.07,M.tealDark,{cast:false}));
  for(let i=0;i<7;i++){
    const buoy=new THREE.Mesh(new THREE.SphereGeometry(0.055,10,8),
      i%2?M.coral:M.cream);
    buoy.position.set(3.05+i*0.32,0.97,3);
    basin.add(buoy);
  }
  // raft
  raftGroup=new THREE.Group();raftGroup.scale.set(0.8,1,0.88);world.add(raftGroup);
  for(let i=0;i<5;i++)
    box(raftGroup,-0.36+i*0.18,0,0,0.16,0.12,0.95,M.wood,{kind:'raft'});
  box(raftGroup,0,0.1,-0.38,0.9,0.08,0.12,M.tealDark,{kind:'raft'});
  box(raftGroup,0,0.1,0.38,0.9,0.08,0.12,M.tealDark,{kind:'raft'});
  // perspective plank (skewed until view is right)
  plankMesh=box(world,7,1.28,3,1.15,0.1,0.55,M.wood.clone());
  plankMesh.material.transparent=true;plankMesh.rotation.y=0.55;
  // props
  palm(world,0.05,2.05,-0.5,1.05);palm(world,6.05,4.25,0.55,0.9);
  lamp(world,2.3,2.25);lamp(world,6.25,2.3);
  umbrella(world,0.45,3.6);deckChair(world,1.3,4.3);
  bush(world,2.35,2.15,0.85);pottedPlant(world,6.4,2.6);
  cat(world,6.45,4.25);
  festoon(world,new THREE.Vector3(0.05,3.1,2.05),new THREE.Vector3(2.3,2.45,2.25));
  festoon(world,new THREE.Vector3(6.25,2.45,2.3),new THREE.Vector3(6.05,2.9,4.25));
  flowerPatch(world,2.35,4.35);grassTuft(world,8.35,2.35);
  // inflatable flamingo in the pool
  const flamingo=new THREE.Group();flamingo.position.set(3.3,0.96,3.68);flamingo.scale.setScalar(0.82);
  flamingo.rotation.y=-0.7;world.add(flamingo);world.userData.flamingo=flamingo;
  const pink=new THREE.MeshLambertMaterial({color:0xf29ab8});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(0.3,0.13,12,24),pink);
  ring.rotation.x=Math.PI/2;ring.castShadow=true;flamingo.add(ring);
  const neck=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.075,0.5,10),pink);
  neck.position.set(0.3,0.28,0);neck.rotation.z=-0.35;flamingo.add(neck);
  const fhead=new THREE.Mesh(new THREE.SphereGeometry(0.11,12,10),pink);
  fhead.position.set(0.42,0.55,0);flamingo.add(fhead);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(0.05,0.2,8),
    new THREE.MeshLambertMaterial({color:0xf6ddba}));
  beak.position.set(0.56,0.52,0);beak.rotation.z=-Math.PI/2.3;flamingo.add(beak);
  // pool ladder + beach ball
  [-0.14,0.14].forEach(dz=>{
    const rail=cyl(world,5.42,1.25,2.3+dz,0.028,0.028,0.9,M.cream,8);
    rail.rotation.z=0.25;
  });
  const ball=new THREE.Mesh(new THREE.SphereGeometry(0.21,16,12),
    new THREE.MeshLambertMaterial({color:0xf2a488}));
  ball.position.set(2.3,1.21,3.55);ball.castShadow=true;world.add(ball);
  // lifeguard chair (pool only, low)
  const chair=new THREE.Group();chair.position.set(7.15,1,3.65);world.add(chair);
  [[-0.3,-0.24],[-0.3,0.24],[0.3,-0.24],[0.3,0.24]].forEach(l=>
    cyl(chair,l[0],0.31,l[1],0.03,0.03,0.62,M.cream,6));
  box(chair,0,0.68,0,0.66,0.12,0.56,M.coral);
  box(chair,-0.27,0.95,0,0.14,0.5,0.56,M.coral);
}

function buildLevel3(){
  // colonnade: columns + architrave + tower with dome
  const col=new THREE.Group();world.add(col);
  for(let i=0;i<8;i++){
    const x=0.4+i*1.03;
    cyl(col,x,1.55,0.55,0.15,0.17,2.0,M.poolHouse,12);
    box(col,x,2.62,0.55,0.44,0.16,0.44,M.roof);
    box(col,x,0.62,0.55,0.44,0.16,0.44,M.roof);
  }
  box(col,4,2.86,0.55,7.9,0.3,0.52,M.roof);
  cyl(col,4,1.95,1.15,0.58,0.62,2.8,M.motel,18);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(0.62,20,12,0,Math.PI*2,0,Math.PI/2),M.teal);
  dome.position.set(4,3.35,1.15);dome.castShadow=true;col.add(dome);
  cyl(col,4,4.15,1.15,0.02,0.02,0.4,M.dark,6);
  if(world&&world.userData.boats)
    world.userData.boats.forEach((b,i)=>{
      b.position.y=0.92+Math.sin(state.time*1.5+i*2.1)*0.035;
      b.rotation.z=Math.sin(state.time*1.2+i)*0.03;
    });
  if(world&&world.userData.beacons)
    world.userData.beacons.forEach((b,i)=>{
      b.material.color.setHex(Math.sin(state.time*2.4+i*2)>0?0xff6a5e:0x7a3a3a);
    });
  // light beam link between banks
  beamMesh=new THREE.Mesh(new THREE.BoxGeometry(2.1,0.06,0.55),M.beam.clone());
  beamMesh.position.set(3,1.3,3);beamMesh.userData.baseY=1.3;world.add(beamMesh);
  // portals
  state.portals.forEach(p=>{
    const y=p.plane==='under'?-0.55:tileH(p.x,p.z);
    const g=portalMesh(world,p.x,p.z,y,p.kind);
    if(p.plane==='under')g.rotation.x=Math.PI;
    portalGroups.push(g);
  });
  palm(world,0.05,2.05,-0.5,1.05);palm(world,8.2,2.6,0.5,0.85);
  lamp(world,2.3,2.25);lamp(world,6.25,2.3);
  umbrella(world,0.45,3.6);cat(world,6.4,2.35);
  festoon(world,new THREE.Vector3(0.05,3.1,2.05),new THREE.Vector3(2.3,2.45,2.25));
  festoon(world,new THREE.Vector3(2.3,2.45,2.25),new THREE.Vector3(4,3.1,1.15));
  flowerPatch(world,2.35,4.35);flowerPatch(world,6.3,2.35);grassTuft(world,0.3,2.35);
}


/* ---------- shared mechanic builders for levels 4-8 ---------- */
function buildRotatingDeck(){
  bridgeGroup=new THREE.Group();
  bridgeGroup.position.set(PIVOT[0],1.04,PIVOT[1]);world.add(bridgeGroup);
  for(let i=0;i<9;i++){
    const along=-1.72+(i+0.5)/9*3.44;
    box(bridgeGroup,along,0,0,0.38,0.14,0.8,i%2?M.wood:M.tealDark,{kind:'bridge'});
  }
  [-0.4,0.4].forEach(side=>{
    for(let i=0;i<=6;i++)
      cyl(bridgeGroup,-1.6+i/6*3.2,0.24,side,0.025,0.025,0.42,M.cream,6);
    const rail=cyl(bridgeGroup,0,0.45,side,0.028,0.028,3.3,M.cream,6);
    rail.rotation.z=Math.PI/2;
  });
}
function buildSign(text){
  signGroup=new THREE.Group();
  signGroup.position.set(PIVOT[0],1.04,PIVOT[1]);world.add(signGroup);
  cyl(signGroup,0,1.0,0,0.06,0.09,2.0,M.dark,10);
  box(signGroup,0,2.25,0,2.5,0.72,0.1,M.cream,{kind:'sign'});
  const c=document.createElement('canvas');c.width=1024;c.height=288;
  const g=c.getContext('2d');
  const tex=new THREE.CanvasTexture(c);
  registrujNapis(tex,()=>{
    g.fillStyle='#f6ddba';g.fillRect(0,0,1024,288);
    g.strokeStyle='#c2765c';g.lineWidth=14;g.strokeRect(18,18,988,252);
    g.fillStyle='#8a4a52';g.textAlign='center';g.textBaseline='middle';
    g.font='700 138px "Avenir Next","Segoe UI",sans-serif';
    g.fillText(I18n.t(text),512,150);
  });
  tex.colorSpace=THREE.SRGBColorSpace;tex.anisotropy=4;
  [0.075,-0.075].forEach((zo,i)=>{
    const face=new THREE.Mesh(new THREE.PlaneGeometry(2.42,0.68),
      new THREE.MeshLambertMaterial({map:tex,emissive:0x664422,emissiveMap:tex}));
    face.position.set(0,2.25,zo);
    if(i===1)face.rotation.y=Math.PI;
    signGroup.add(face);
  });
}
function buildRaft(){
  raftGroup=new THREE.Group();raftGroup.scale.set(0.8,1,0.88);world.add(raftGroup);
  for(let i=0;i<5;i++)
    box(raftGroup,-0.36+i*0.18,0,0,0.16,0.12,0.95,M.wood,{kind:'raft'});
  box(raftGroup,0,0.1,-0.38,0.9,0.08,0.12,M.tealDark,{kind:'raft'});
  box(raftGroup,0,0.1,0.38,0.9,0.08,0.12,M.tealDark,{kind:'raft'});
}
function buildBeam(a,b){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1])+0.1;
  beamMesh=new THREE.Mesh(new THREE.BoxGeometry(len,0.06,0.55),M.beam.clone());
  const by=(tileH(a[0],a[1])+tileH(b[0],b[1]))/2+0.03;beamMesh.position.set((a[0]+b[0])/2,by,(a[1]+b[1])/2);beamMesh.userData.baseY=by;world.add(beamMesh);
}
function buildPortals(){
  state.portals.forEach(p=>{
    const y=p.plane==='under'?-0.55:tileH(p.x,p.z);
    const g=portalMesh(world,p.x,p.z,y,p.kind);
    if(p.plane==='under')g.rotation.x=Math.PI;
    portalGroups.push(g);
  });
}
function buildLevel4(){
  // playable ferris wheel: rim + cabins rotate with the bridge deck
  buildRotatingDeck();
  signGroup=new THREE.Group();
  signGroup.position.set(PIVOT[0],1.04,PIVOT[1]);world.add(signGroup);
  const wheel=new THREE.Group();wheel.position.y=2.1;signGroup.add(wheel);
  signGroup.userData.wheel=wheel;signGroup.userData.cabins=[];
  const rim=new THREE.Mesh(new THREE.TorusGeometry(1.55,0.055,10,44),M.dark);
  rim.userData.kind='sign';interactives.push(rim);wheel.add(rim);
  const rim2=new THREE.Mesh(new THREE.TorusGeometry(1.15,0.035,8,36),M.cream);
  wheel.add(rim2);
  const cabinColors=[0xe2796b,0x3d9a94,0xf2b84b,0xc94f6d,0x7a5fa8,0xe8913a,0x4f9a72,0xe06a9a];
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2;
    const spoke=cyl(wheel,Math.cos(a)*0.78,Math.sin(a)*0.78,0,0.025,0.025,1.55,M.cream,6);
    spoke.rotation.z=a-Math.PI/2;
    const cabin=new THREE.Group();
    cabin.position.set(Math.cos(a)*1.55,Math.sin(a)*1.55,0);
    const cab=box(cabin,0,-0.28,0,0.42,0.4,0.36,
      new THREE.MeshStandardMaterial({color:cabinColors[i],roughness:0.45}),
      {kind:'sign'});
    box(cabin,0,-0.02,0,0.5,0.08,0.42,M.cream);
    box(cabin,0,-0.28,0.19,0.26,0.2,0.02,M.windowLit,{cast:false});
    wheel.add(cabin);signGroup.userData.cabins.push(cabin);
    const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.05,8,8),
      new THREE.MeshBasicMaterial({color:0xffe9bb}));
    const ba=a+Math.PI/8;
    bulb.position.set(Math.cos(ba)*1.55,Math.sin(ba)*1.55,0.07);wheel.add(bulb);
  }
  const hub=cyl(signGroup,0,2.1,0,0.3,0.3,0.3,M.coral,18);
  hub.rotation.x=Math.PI/2;
  hub.userData.kind='sign';interactives.push(hub);
  [-0.85,0.85].forEach(dx=>{
    const leg=cyl(signGroup,dx*0.55,1.0,0,0.05,0.06,2.3,M.dark,8);
    leg.rotation.z=dx>0?-0.42:0.42;
  });
  // ticket booth + fairground props
  box(world,1.1,1.65,1.6,1.1,1.3,0.9,M.coral);
  box(world,1.1,2.42,1.6,1.3,0.16,1.05,M.cream);
  windowsOnBox(world,1.1,1.65,1.6,1.1,1.3,0.9,2,1,true);
  box(world,7.3,1.5,1.55,1.5,1.0,0.9,M.teal);
  box(world,7.3,2.1,1.55,1.7,0.14,1.05,M.cream);
  palm(world,0.05,2.05,-0.5,1.0);palm(world,8.2,4.25,0.5,0.9);
  lamp(world,2.3,2.25);lamp(world,6.25,2.3);
  festoon(world,new THREE.Vector3(0.05,3.0,2.05),new THREE.Vector3(2.3,2.45,2.25));
  festoon(world,new THREE.Vector3(6.25,2.45,2.3),new THREE.Vector3(8.2,2.9,4.25));
  cat(world,6.45,4.25);flowerPatch(world,2.35,4.35);bush(world,8.3,2.2,0.85);
}
function buildLevel5(){
  // pier: water channel, posts, bobbing boats, raft + perspective plank
  const water=new THREE.Mesh(new THREE.PlaneGeometry(3.1,3.4,24,18),M.water);
  water.rotation.x=-Math.PI/2;water.position.set(4,0.9,3);world.add(water);
  world.userData.pierWater=water;
  for(let i=0;i<6;i++)[-1.45,1.45].forEach(dz=>
    cyl(world,2.75+i*0.5,0.55,3+dz,0.07,0.08,1.1,M.trunk,8));
  buildRaft();
  plankMesh=box(world,7,1.28,3,1.15,0.1,0.55,M.wood.clone());
  plankMesh.material.transparent=true;plankMesh.rotation.y=0.55;
  world.userData.boats=[];
  [[3.4,1.35,0xe2796b],[5.1,4.75,0x3d9a94]].forEach(b=>{
    const boat=new THREE.Group();boat.position.set(b[0],0.92,b[1]);
    boat.rotation.y=b[0]>4?0.5:-0.4;world.add(boat);
    box(boat,0,0.12,0,1.15,0.26,0.45,
      new THREE.MeshStandardMaterial({color:b[2],roughness:0.5}));
    box(boat,0,0.3,0,0.9,0.1,0.34,M.cream);
    cyl(boat,0,0.85,0,0.025,0.03,1.15,M.trunk,6);
    const sail=new THREE.Mesh(new THREE.ConeGeometry(0.34,0.85,4),M.cream);
    sail.scale.set(1,1,0.18);sail.position.set(0.2,0.9,0);boat.add(sail);
    world.userData.boats.push(boat);
  });
  // crates, barrels, lifebuoy post
  box(world,0.55,1.32,2.35,0.62,0.62,0.62,M.wood);
  box(world,0.6,1.9,2.4,0.48,0.48,0.48,M.tealDark);
  cyl(world,1.45,1.35,4.3,0.26,0.29,0.7,M.coral,14);
  cyl(world,8.3,1.35,4.3,0.26,0.29,0.7,M.teal,14);
  cyl(world,6.3,1.75,2.3,0.045,0.05,1.5,M.trunk,8);
  const buoy=new THREE.Mesh(new THREE.TorusGeometry(0.24,0.09,10,22),M.coral);
  buoy.position.set(6.3,2.25,2.3);world.add(buoy);
  palm(world,0.05,4.3,-0.5,0.95);lamp(world,2.3,2.25);lamp(world,6.25,4.3);
  festoon(world,new THREE.Vector3(2.3,2.45,2.25),new THREE.Vector3(6.3,2.5,2.3));
  cat(world,7.6,4.3);grassTuft(world,8.35,2.35);
}
function buildLevel6(){
  // hotel: light-bridge link to the lobby, portal to the far wing
  const hotel=new THREE.Group();world.add(hotel);
  box(hotel,7.2,2.6,0.75,3.1,3.9,1.4,
    [M.motelSide,M.motelSide,M.roof,M.motel,M.motel,M.motelSide]);
  windowsOnBox(hotel,7.2,2.6,0.75,3.1,3.9,1.4,4,4,true);
  box(hotel,7.2,4.68,0.75,3.4,0.24,1.66,M.roof);
  box(hotel,4,2.0,0.85,1.7,2.5,1.2,
    [M.motelSide,M.motelSide,M.roof,M.poolHouse,M.poolHouse,M.motelSide]);
  windowsOnBox(hotel,4,2.0,0.85,1.7,2.5,1.2,2,3,true);
  box(hotel,4,3.36,0.85,1.94,0.2,1.44,M.roof);
  // HOTEL roof sign
  const c=document.createElement('canvas');c.width=1024;c.height=256;
  const g=c.getContext('2d');
  const tex=new THREE.CanvasTexture(c);tex.colorSpace=THREE.SRGBColorSpace;
  registrujNapis(tex,()=>{
    g.fillStyle='#3a3348';g.fillRect(0,0,1024,256);
    g.fillStyle='#ffd98f';g.textAlign='center';g.textBaseline='middle';
    g.font='700 150px "Avenir Next","Segoe UI",sans-serif';
    g.fillText(I18n.t('kazeta.napisHotel'),512,134);
  });
  [0.09,-0.09].forEach((zo,i)=>{
    const face=new THREE.Mesh(new THREE.PlaneGeometry(2.2,0.55),
      new THREE.MeshLambertMaterial({map:tex,emissive:0x886622,emissiveMap:tex}));
    face.position.set(7.2,5.15,0.75+zo);
    if(i===1)face.rotation.y=Math.PI;
    hotel.add(face);
  });
  box(hotel,7.2,5.15,0.75,2.3,0.62,0.1,M.dark);
  buildBeam(state.links[0].a,state.links[0].b);
  buildPortals();
  palm(world,0.05,2.05,-0.5,1.0);palm(world,8.3,3.6,0.5,0.85);
  lamp(world,2.3,2.25);lamp(world,6.25,3.4);
  suitcase(world,0.55,3.35);boombox(world,1.65,2.25);
  bush(world,2.35,2.15,0.9);pottedPlant(world,6.35,2.5);cat(world,6.45,3.5);
  festoon(world,new THREE.Vector3(0.05,3.0,2.05),new THREE.Vector3(2.3,2.45,2.25));
  flowerPatch(world,2.35,4.35);
}
function buildLevel7(){
  // rooftop: perspective light-bridge + plank, antennas and water tower
  box(world,1.0,0.35,3,3.4,0.7,3.4,M.motelSide,{cast:false});
  box(world,7.0,0.35,3,3.4,0.7,3.4,M.motelSide,{cast:false});
  buildBeam(state.links[0].a,state.links[0].b);
  plankMesh=box(world,7,1.28,3,1.15,0.1,0.55,M.wood.clone());
  plankMesh.material.transparent=true;plankMesh.rotation.y=0.55;
  // water tower
  cyl(world,0.55,2.3,2.2,0.52,0.58,1.15,M.tealDark,16);
  const cone=new THREE.Mesh(new THREE.ConeGeometry(0.62,0.5,16),M.roof);
  cone.position.set(0.55,3.12,2.2);cone.castShadow=true;world.add(cone);
  [[-0.35,-0.35],[-0.35,0.35],[0.35,-0.35],[0.35,0.35]].forEach(l=>
    cyl(world,0.55+l[0],1.35,2.2+l[1],0.035,0.035,0.75,M.dark,6));
  // antennas with blinking beacons
  world.userData.beacons=[];
  [[1.8,4.3],[6.4,2.25],[8.3,4.3]].forEach(p=>{
    cyl(world,p[0],2.1,p[1],0.03,0.04,2.2,M.dark,6);
    [2.6,2.95].forEach(y=>{
      const bar=cyl(world,p[0],y,p[1],0.018,0.018,0.85,M.dark,5);
      bar.rotation.z=Math.PI/2;
    });
    const beacon=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8),
      new THREE.MeshBasicMaterial({color:0xff6a5e}));
    beacon.position.set(p[0],3.28,p[1]);world.add(beacon);
    world.userData.beacons.push(beacon);
  });
  // AC units, vents, pigeon-ish cat, string lights
  box(world,2.25,1.35,2.3,0.7,0.7,0.7,M.cream);
  cyl(world,2.25,1.78,2.3,0.24,0.24,0.16,M.dark,16);
  box(world,6.35,1.3,4.3,0.6,0.6,0.6,M.teal);
  cyl(world,7.9,1.5,2.3,0.2,0.24,1.0,M.coral,12);
  deckChair(world,1.4,4.35);umbrella(world,0.45,3.7);
  lamp(world,2.3,3.4);lamp(world,6.25,3.4);
  festoon(world,new THREE.Vector3(0.55,3.3,2.2),new THREE.Vector3(2.3,2.45,3.4));
  festoon(world,new THREE.Vector3(6.25,2.45,3.4),new THREE.Vector3(8.3,3.2,4.3));
  cat(world,7.6,4.3);pottedPlant(world,8.35,3.5);
}
function buildLevel8(){
  // finale: rotating sign bridge + portal + gate to the underside
  buildRotatingDeck();
  buildSign('kazeta.napisKazeta');
  buildPortals();
  const tower=new THREE.Group();world.add(tower);
  cyl(tower,7.4,2.4,0.8,0.62,0.7,3.4,M.motel,18);
  windowsOnBox(tower,7.4,2.4,0.8,1.24,3.4,1.24,2,4,true);
  const dome=new THREE.Mesh(new THREE.SphereGeometry(0.68,20,12,0,Math.PI*2,0,Math.PI/2),M.coral);
  dome.position.set(7.4,4.1,0.8);dome.castShadow=true;tower.add(dome);
  cyl(tower,7.4,4.95,0.8,0.02,0.02,0.45,M.dark,6);
  palm(world,0.05,2.05,-0.5,1.05);palm(world,8.2,2.6,0.5,0.85);
  lamp(world,2.3,2.25);lamp(world,6.25,2.3);
  umbrella(world,0.45,3.6);cat(world,6.4,2.35);
  festoon(world,new THREE.Vector3(0.05,3.1,2.05),new THREE.Vector3(2.3,2.45,2.25));
  festoon(world,new THREE.Vector3(2.3,2.45,2.25),new THREE.Vector3(6.25,2.45,2.3));
  flowerPatch(world,2.35,4.35);boombox(world,1.65,2.25);
}

/* ---------- pathfinding & mechanics ---------- */
function bridgeTiles(){
  const a=Math.round(state.bridgeTarget/90)%2===0;
  return a?[[3,3],[4,3],[5,3]]:[[4,2],[4,4]];
}
function raftSnapped(){return Math.abs(state.raftX-state.raftTarget)<0.08;}
function plankAligned(){
  const q=((Math.round(state.viewTarget/90)%4)+4)%4;
  return q===1&&Math.abs(state.viewAngle-state.viewTarget)<2.5;
}
function linkAligned(link){
  const q=((Math.round(state.viewTarget/90)%4)+4)%4;
  return q===1&&Math.abs(state.viewAngle-state.viewTarget)<2.5;
}
function walkableSet(){
  const s=new Set();
  if(state.plane==='under'){
    state.underTiles.forEach(t=>s.add(t[0]+','+t[1]));return s;
  }
  let extra=[];
  if(BRIDGE_LEVELS.includes(state.level))extra=extra.concat(bridgeTiles());
  if(RAFT_LEVELS.includes(state.level)&&raftSnapped())
    extra.push([Math.round(state.raftX),3]);
  if(PLANK_LEVELS.includes(state.level)&&plankAligned())extra.push([7,3]);
  LEFT.concat(RIGHT).concat(extra).forEach(t=>s.add(t[0]+','+t[1]));
  // the tile under the character's feet never vanishes: rotating the world
  // away from the illusion angle while standing on the plank (or rotating
  // the bridge / dragging the raft) must not trap the player
  s.add(Math.round(state.char.x)+','+Math.round(state.char.z));
  return s;
}
function findPath(from,to){
  const walk=walkableSet(),key=t=>t[0]+','+t[1];
  if(!walk.has(key(to)))return null;
  const prev=new Map([[key(from),null]]),queue=[from];
  while(queue.length){
    const cur=queue.shift();
    if(cur[0]===to[0]&&cur[1]===to[1]){
      const path=[];let k=key(cur);
      while(k&&k!==key(from)){path.unshift(k.split(',').map(Number));k=prev.get(k);}
      return path;
    }
    const nb=[[1,0],[-1,0],[0,1],[0,-1]].map(d=>[cur[0]+d[0],cur[1]+d[1]]);
    state.links.forEach(link=>{
      if(link.plane!==state.plane||!linkAligned(link))return;
      if(cur[0]===link.a[0]&&cur[1]===link.a[1])nb.push(link.b);
      if(cur[0]===link.b[0]&&cur[1]===link.b[1])nb.push(link.a);
    });
    for(const n of nb)
      if(walk.has(key(n))&&!prev.has(key(n))&&
         (state.plane==='under'||canStep(cur,n)||
          state.links.some(l=>linkAligned(l)&&
            ((cur[0]===l.a[0]&&cur[1]===l.a[1]&&n[0]===l.b[0]&&n[1]===l.b[1])||
             (cur[0]===l.b[0]&&cur[1]===l.b[1]&&n[0]===l.a[0]&&n[1]===l.a[1])))))
        {prev.set(key(n),key(cur));queue.push(n);}
  }
  return null;
}
function tryWalkTo(tile){
  if(state.teleport||state.transition>0)return;
  const from=[Math.round(state.char.x),Math.round(state.char.z)];
  if(from[0]===tile[0]&&from[1]===tile[1])return;
  const path=findPath(from,tile);
  if(path&&path.length){
    state.path=path;state.walking=true;
    if(state.onRaft&&
       !(tile[0]===Math.round(state.raftX)&&tile[1]===3))
      state.onRaft=false;
  }
  else{
    blip(180,0.18,'triangle',0.05);
    if(!state.collected)setHint(failHint(state.level));
  }
}
function canRotate(){
  const cx=Math.round(state.char.x),cz=Math.round(state.char.z);
  const onBridge=BRIDGE_LEVELS.includes(state.level)&&
    bridgeTiles().some(t=>t[0]===cx&&t[1]===cz);
  return !state.walking&&!onBridge;
}
function rotateBridge(){
  if(!canRotate())return;
  state.bridgeTarget+=90;state.rotating=true;
  creak();
  setTimeout(()=>{
    if(!BRIDGE_LEVELS.includes(state.level)||state.collected)return;
    const connected=((state.bridgeTarget%180)+180)%180===0;
    setHint(connected?'kazeta.cestaDrzi':'kazeta.lavkaZmizela');
  },650);
}

/* ---------- audio: generative chillwave (compact) ---------- */
let audio=null;
function initAudio(){
  const ctx=new (window.AudioContext||window.webkitAudioContext)();
  const master=ctx.createGain();master.gain.value=0;
  const comp=ctx.createDynamicsCompressor();
  const lp=ctx.createBiquadFilter();lp.type='lowpass';lp.frequency.value=5200;
  master.connect(lp);lp.connect(comp);comp.connect(ctx.destination);
  const verb=ctx.createConvolver();
  const len=ctx.sampleRate*2.2,buf=ctx.createBuffer(2,len,ctx.sampleRate);
  for(let ch=0;ch<2;ch++){const d=buf.getChannelData(ch);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.6);}
  verb.buffer=buf;
  const verbGain=ctx.createGain();verbGain.gain.value=0.5;
  verb.connect(verbGain);verbGain.connect(master);
  audio={ctx,master,verb,step:0,nextTime:ctx.currentTime+0.1,timer:null};
  // tape hiss
  const hissLen=ctx.sampleRate*2,hissBuf=ctx.createBuffer(1,hissLen,ctx.sampleRate);
  const hd=hissBuf.getChannelData(0);
  for(let i=0;i<hissLen;i++)hd[i]=(Math.random()*2-1)*0.012;
  const hiss=ctx.createBufferSource();hiss.buffer=hissBuf;hiss.loop=true;
  const hissF=ctx.createBiquadFilter();hissF.type='highpass';hissF.frequency.value=3500;
  hiss.connect(hissF);hissF.connect(master);hiss.start();
  // Nightride-style chillwave: warm detuned pads, round pulsing bass,
  // soft electronic drums, dreamy lead with dotted-eighth delay, tape hiss.
  const chords=[[57,60,64,71],[53,57,60,64],[48,55,59,62],[50,57,60,66]];
  const roots=[45,41,36,38];
  const leadPhrase=[76,-1,72,-1,74,-1,71,-1,72,-1,-1,69,-1,71,-1,-1,
                    77,-1,76,-1,72,-1,74,-1,76,-1,79,-1,76,-1,-1,-1];
  const mf=m=>440*Math.pow(2,(m-69)/12);
  const BPM=92,stepDur=60/BPM/2; // eighth notes
  // dotted-eighth delay for the lead
  const delay=ctx.createDelay(1);delay.delayTime.value=stepDur*1.5;
  const delayFb=ctx.createGain();delayFb.gain.value=0.38;
  const delayF=ctx.createBiquadFilter();delayF.type='lowpass';delayF.frequency.value=2400;
  const delayOut=ctx.createGain();delayOut.gain.value=0.5;
  delay.connect(delayF);delayF.connect(delayFb);delayFb.connect(delay);
  delay.connect(delayOut);delayOut.connect(master);delayOut.connect(verb);
  function pad(midi,t,dur,vol){
    [-7,0,7].forEach(det=>{
      const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
      o.type='sawtooth';o.frequency.value=mf(midi);o.detune.value=det;
      f.type='lowpass';f.Q.value=0.6;
      f.frequency.setValueAtTime(620,t);
      f.frequency.linearRampToValueAtTime(1250,t+dur*0.5);
      f.frequency.linearRampToValueAtTime(700,t+dur);
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(vol,t+dur*0.3);
      g.gain.setValueAtTime(vol,t+dur*0.75);
      g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
      o.connect(f);f.connect(g);g.connect(master);g.connect(verb);
      o.start(t);o.stop(t+dur+0.1);
    });
  }
  function bassNote(midi,t,vol){
    const o=ctx.createOscillator(),o2=ctx.createOscillator(),
          g=ctx.createGain(),f=ctx.createBiquadFilter();
    o.type='sine';o.frequency.value=mf(midi);
    o2.type='triangle';o2.frequency.value=mf(midi+12);
    f.type='lowpass';f.frequency.value=520;
    g.gain.setValueAtTime(vol,t);
    g.gain.exponentialRampToValueAtTime(vol*0.35,t+stepDur*0.9);
    g.gain.exponentialRampToValueAtTime(0.0001,t+stepDur*1.05);
    const g2=ctx.createGain();g2.gain.value=0.35;
    o.connect(f);o2.connect(g2);g2.connect(f);f.connect(g);g.connect(master);
    o.start(t);o.stop(t+stepDur*1.1);o2.start(t);o2.stop(t+stepDur*1.1);
  }
  function lead(midi,t,vol){
    const o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
    o.type='triangle';o.frequency.value=mf(midi);
    o.detune.setValueAtTime(-6,t);
    o.detune.linearRampToValueAtTime(5,t+0.5); // tape wow
    f.type='lowpass';f.frequency.value=2800;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(vol,t+0.04);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.85);
    o.connect(f);f.connect(g);g.connect(master);g.connect(delay);g.connect(verb);
    o.start(t);o.stop(t+0.95);
  }
  function kick(t,vol){
    const o=ctx.createOscillator(),g=ctx.createGain();
    o.type='sine';
    o.frequency.setValueAtTime(120,t);
    o.frequency.exponentialRampToValueAtTime(44,t+0.16);
    g.gain.setValueAtTime(vol,t);
    g.gain.exponentialRampToValueAtTime(0.0001,t+0.24);
    o.connect(g);g.connect(master);o.start(t);o.stop(t+0.26);
  }
  function noiseHit(t,dur,vol,freq,type){
    const len=Math.max(1,ctx.sampleRate*dur);
    const buf2=ctx.createBuffer(1,len,ctx.sampleRate);
    const d=buf2.getChannelData(0);
    for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.6);
    const src=ctx.createBufferSource();src.buffer=buf2;
    const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;
    const g=ctx.createGain();g.gain.value=vol;
    src.connect(f);f.connect(g);g.connect(master);
    if(type==='bandpass')g.connect(verb); // gated-reverb snare feel
    src.start(t);
  }
  function schedule(){
    while(audio.nextTime<ctx.currentTime+1.2){
      const step=audio.step,t=audio.nextTime;
      const bar=Math.floor(step/8)%4,s8=step%8;
      const inten=intensity();
      if(s8===0)chords[bar].forEach(m=>pad(m,t,stepDur*8.4,0.013));
      if(inten>=1){
        bassNote(roots[bar]+(s8===6?12:0),t,s8%2?0.05:0.075);
        if(s8%2===0)kick(t,0.16);
        if(s8===2||s8===6)noiseHit(t,0.16,0.055,1900,'bandpass');
        noiseHit(t,0.045,s8%2?0.016:0.008,8200,'highpass');
      }else if(s8===0){
        bassNote(roots[bar],t,0.06);
      }
      if(inten>=2){
        const note=leadPhrase[step%32];
        if(note>0)lead(note,t,0.045);
      }else if(s8===4){
        lead(chords[bar][3]+12,t,0.02);
      }
      audio.nextTime+=stepDur;audio.step++;
    }
  }
  audio.timer=setInterval(schedule,300);schedule();
}
function intensity(){
  if(state.collected)return 2;
  if(RAFT_LEVELS.includes(state.level))
    return state.raftTarget>=4.8&&raftSnapped()?2:1;
  if(state.links.length)
    return state.plane==='under'||state.links.some(linkAligned)?2:1;
  if(state.plane==='under')return 2;
  return (((state.bridgeTarget%180)+180)%180)===0?1:0;
}
function blip(freq,dur,type,vol){
  if(!audio||!state.soundOn)return;
  const ctx=audio.ctx,t=ctx.currentTime;
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.type=type||'sine';o.frequency.value=freq;
  g.gain.setValueAtTime(vol||0.04,t);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.connect(g);g.connect(audio.master);g.connect(audio.verb);
  o.start(t);o.stop(t+dur+0.05);
}
function creak(){
  if(!audio||!state.soundOn)return;
  const ctx=audio.ctx,t=ctx.currentTime;
  const o=ctx.createOscillator(),g=ctx.createGain();
  o.type='sawtooth';
  o.frequency.setValueAtTime(90,t);
  o.frequency.exponentialRampToValueAtTime(55,t+0.7);
  g.gain.setValueAtTime(0.012,t);
  g.gain.exponentialRampToValueAtTime(0.0001,t+0.8);
  const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=420;
  o.connect(f);f.connect(g);g.connect(audio.master);
  o.start(t);o.stop(t+0.85);
}
function toggleSound(){
  if(!audio)initAudio();
  state.soundOn=!state.soundOn;
  audio.ctx.resume();
  audio.master.gain.linearRampToValueAtTime(state.soundOn?0.9:0,audio.ctx.currentTime+0.8);
  document.getElementById('soundBtn').textContent=state.soundOn?'♪':'♪̸';
}
document.getElementById('coffeeBtn').addEventListener('click',()=>window.Coffee.open());
document.getElementById('soundBtn').addEventListener('click',toggleSound);
document.getElementById('resetBtn').addEventListener('click',()=>setupLevel(state.level));

/* ---------- input: tap vs drag, grab-point, pinch, reset ---------- */
const raycaster=new THREE.Raycaster();
const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-1);
function pointerGround(e){
  groundPlane.constant=state.plane==='under'?0.62:-1;
  const ndc=new THREE.Vector2((e.clientX/W)*2-1,-(e.clientY/H)*2+1);
  raycaster.setFromCamera(ndc,camera);
  const pt=new THREE.Vector3();
  return raycaster.ray.intersectPlane(groundPlane,pt)?pt:null;
}
function pointerTile(e){
  // intersect the ray with every walkable tile's actual top surface and
  // take the nearest hit inside that tile's bounds — tapping a raised
  // terrace (or the cassette on it) lands on that tile, never on the
  // higher/lower tile the ray happens to cross first in plane order
  const ndc=new THREE.Vector2((e.clientX/W)*2-1,-(e.clientY/H)*2+1);
  raycaster.setFromCamera(ndc,camera);
  let best=null,bestScore=Infinity;
  walkableSet().forEach(k=>{
    const t=k.split(',').map(Number);
    const th=tileH(t[0],t[1]);
    groundPlane.constant=-th;
    const pt=new THREE.Vector3();
    if(!raycaster.ray.intersectPlane(groundPlane,pt))return;
    if(Math.abs(pt.x-t[0])>0.52||Math.abs(pt.z-t[1])>0.52)return;
    // a diagonal terrace can occlude the tile behind it; among surface
    // hits pick the tile whose projected centre is nearest the tap
    const c=new THREE.Vector3(t[0],th,t[1]).project(camera);
    const score=Math.hypot((c.x+1)/2*W-e.clientX,(1-c.y)/2*H-e.clientY);
    if(score<bestScore){bestScore=score;best={tile:t,pt};}
  });
  if(best)return best;
  const g=pointerGround(e);
  return g?{tile:[Math.round(g.x),Math.round(g.z)],pt:g}:null;
}
function pointerHits(e){
  const ndc=new THREE.Vector2((e.clientX/W)*2-1,-(e.clientY/H)*2+1);
  raycaster.setFromCamera(ndc,camera);
  // ignore portals/cassette on the other plane: their rings can lie on
  // the same ray as the target on this plane and steal the tap
  return raycaster.intersectObjects(interactives,false).filter(hit=>{
    const u=hit.object.userData;
    if(u.kind==='goto')return u.plane===state.plane;
    if(u.kind==='cassette')return state.cassettePlane===state.plane;
    return true;
  });
}
function pointerHit(e){
  const hits=pointerHits(e);
  return hits.length?hits[0].object.userData.kind:null;
}
function pointerHitTile(e){
  const hits=pointerHits(e);
  if(!hits.length)return null;
  const u=hits[0].object.userData;
  if(u.kind==='goto')return u.tile;
  if(u.kind==='cassette')return state.cassettePos;
  return null;
}
let panX=0,panY=0,camShift=new THREE.Vector3();
function placeCamera(viewAngle){
  const az=viewAngle*D2R+Math.PI/4;
  // flip: camera swings under the island so the underside faces up
  const el=Math.atan(1/Math.SQRT2)*(1-2*(state.flip||0)),dist=42;
  camera.up.set(0,(state.flip||0)>0.5?-1:1,0);
  camera.position.set(
    CENTER.x+Math.sin(az)*Math.cos(el)*dist,
    CENTER.y+Math.sin(el)*dist,
    CENTER.z+Math.cos(az)*Math.cos(el)*dist);
  camera.lookAt(CENTER);
  camera.updateMatrixWorld();
  camShift.set(0,0,0);
  if(panX||panY){
    // scene follows the fingers 1:1 (camera moves the opposite way)
    const k=viewH/Math.max(1,H);
    const right=new THREE.Vector3().setFromMatrixColumn(camera.matrix,0);
    const up=new THREE.Vector3().setFromMatrixColumn(camera.matrix,1);
    const shift=right.multiplyScalar(-panX*k).add(up.multiplyScalar(panY*k));
    camShift.copy(shift);
    camera.position.add(shift);
    camera.lookAt(CENTER.clone().add(shift));
    camera.updateMatrixWorld();
  }
}
function solveViewForGrab(grab,fx,fy,around){
  // view angle that brings the grabbed world point closest to the finger
  const pt=new THREE.Vector3(grab.x,1,grab.z);
  let best=around,bestErr=Infinity;
  for(const [span,step] of [[80,2],[2.5,0.25]]){
    for(let v=best-span;v<=best+span;v+=step){
      placeCamera(v);
      const s=pt.clone().project(camera);
      const sx=(s.x+1)/2*W,sy=(1-s.y)/2*H;
      const err=(sx-fx)*(sx-fx)+(sy-fy)*(sy-fy);
      if(err<bestErr){bestErr=err;best=v;}
    }
  }
  placeCamera(state.viewAngle);
  return best;
}
let press=null,dragging=null,worldDrag=null,raftDrag=null;
const pointers=new Map();let pinch=null,lastOutsideTap=null;
let camAnim=null;

function resetView(){
  state.viewTarget=Math.round(state.viewAngle/360)*360;
  camAnim={t:0,zoom,panX,panY};
  setHint('kazeta.pohledReset');
  blip(660,0.5,'triangle',0.035);
}
canvas.addEventListener('pointerdown',e=>{
  pointers.set(e.pointerId,[e.clientX,e.clientY]);
  canvas.setPointerCapture(e.pointerId);
  if(pointers.size===2){
    const pts=[...pointers.values()];
    pinch={dist:Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1]),
      cx:(pts[0][0]+pts[1][0])/2,cy:(pts[0][1]+pts[1][1])/2,zoom,panX,panY};
    press=dragging=worldDrag=raftDrag=null;return;
  }
  if(state.transition>0)return;
  if(state.levelComplete)return;
  const kind=pointerHit(e);
  if(kind==='goto'||kind==='cassette'){
    press={type:'goto',x:e.clientX,y:e.clientY,tile:pointerHitTile(e)};return;
  }
  if(kind==='sign'&&canRotate()){
    const g=pointerGround(e);
    const ang=Math.atan2(g.z-PIVOT[1],g.x-PIVOT[0])/D2R;
    dragging={startX:e.clientX,startY:e.clientY,moved:false,
      startAngle:state.bridgeAngle,targetAngle:state.bridgeAngle,
      offset:state.bridgeAngle-ang};
    state.bridgeVel=0;return;
  }
  if(kind==='raft'&&!state.walking){press={type:'raft',x:e.clientX,y:e.clientY};return;}
  if(kind==='bridge'){press={type:'bridge',x:e.clientX,y:e.clientY};return;}
  const g0=pointerGround(e);
  press={type:'ground',x:e.clientX,y:e.clientY,
    grab:g0?{x:g0.x,z:g0.z}:{x:4,z:3}};
});
canvas.addEventListener('pointermove',e=>{
  if(pointers.has(e.pointerId))pointers.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&pointers.size>=2){
    const pts=[...pointers.values()];
    const dist=Math.hypot(pts[0][0]-pts[1][0],pts[0][1]-pts[1][1]);
    const cx=(pts[0][0]+pts[1][0])/2,cy=(pts[0][1]+pts[1][1])/2;
    zoom=clamp(pinch.zoom*dist/Math.max(20,pinch.dist),0.65,2.4);
    panX=pinch.panX+(cx-pinch.cx);panY=pinch.panY+(cy-pinch.cy);
    resize();return;
  }
  if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>22){
    const pr=press;press=null;
    if(pr.type==='raft'){
      const g=pointerGround(e);
      raftDrag={grabOffset:g.x-state.raftX,targetX:state.raftX};
      state.raftVel=0;
    }else if(pr.type==='bridge'&&canRotate()){
      const g=pointerGround(e);
      const ang=Math.atan2(g.z-PIVOT[1],g.x-PIVOT[0])/D2R;
      dragging={startX:pr.x,startY:pr.y,moved:true,
        startAngle:state.bridgeAngle,targetAngle:state.bridgeAngle,
        offset:state.bridgeAngle-ang};
      state.bridgeVel=0;state.rotating=true;
    }else{
      worldDrag={grab:pr.grab,targetView:state.viewTarget,
        lastTarget:state.viewTarget,lastT:performance.now(),vel:0};
      state.viewVel=0;
    }
  }
  if(raftDrag){
    const g=pointerGround(e);
    if(g)raftDrag.targetX=clamp(g.x-raftDrag.grabOffset,3.15,4.85);
  }else if(dragging){
    if(Math.hypot(e.clientX-dragging.startX,e.clientY-dragging.startY)>6)dragging.moved=true;
    if(dragging.moved){
      const g=pointerGround(e);
      if(g){
        const ang=Math.atan2(g.z-PIVOT[1],g.x-PIVOT[0])/D2R;
        let desired=ang+dragging.offset;
        while(desired-dragging.targetAngle>180)desired-=360;
        while(desired-dragging.targetAngle<-180)desired+=360;
        dragging.targetAngle=clamp(desired,dragging.startAngle-165,dragging.startAngle+165);
        state.rotating=true;
      }
    }
  }else if(worldDrag){
    worldDrag.targetView=solveViewForGrab(worldDrag.grab,
      e.clientX,e.clientY,worldDrag.targetView);
    state.viewTarget=worldDrag.targetView;
    const now=performance.now(),dtm=(now-worldDrag.lastT)/1000;
    if(dtm>0.016){
      worldDrag.vel=(worldDrag.targetView-worldDrag.lastTarget)/dtm;
      worldDrag.lastTarget=worldDrag.targetView;worldDrag.lastT=now;
    }
  }
});
function endPointer(e){
  pointers.delete(e.pointerId);
  if(pinch){if(pointers.size<2)pinch=null;return;}
  if(press){
    const pr=press;press=null;
    if(pr.type==='raft'){tryWalkTo([Math.round(state.raftX),3]);return;}
    if(pr.type==='goto'&&pr.tile){tryWalkTo(pr.tile);return;}
    const hit=pointerTile({clientX:pr.x,clientY:pr.y});
    if(!hit)return;
    const g=hit.pt;
    let tile=hit.tile;
    if(!walkableSet().has(tile[0]+','+tile[1])){
      let best=null,bd=1.35;
      walkableSet().forEach(k=>{
        const t=k.split(',').map(Number);
        const d=Math.hypot(t[0]-g.x,t[1]-g.z);
        if(d<bd){bd=d;best=t;}
      });
      if(best)tile=best;
    }
    if(pr.type==='bridge'){
      if(walkableSet().has(tile[0]+','+tile[1]))tryWalkTo(tile);
      else rotateBridge();
      return;
    }
    const outside=!walkableSet().has(tile[0]+','+tile[1]);
    const now=performance.now();
    if(outside&&lastOutsideTap&&now-lastOutsideTap.t<380&&
       Math.hypot(pr.x-lastOutsideTap.x,pr.y-lastOutsideTap.y)<70){
      lastOutsideTap=null;resetView();return;
    }
    lastOutsideTap=outside?{t:now,x:pr.x,y:pr.y}:null;
    tryWalkTo(tile);return;
  }
  if(worldDrag){
    const predicted=worldDrag.targetView+clamp(worldDrag.vel,-500,500)*0.18;
    state.viewTarget=Math.round(predicted/90)*90;
    worldDrag=null;creak();
    if(PLANK_LEVELS.includes(state.level)&&plankAligned()&&!state.collected)
      setHint('kazeta.prkno');
    if(state.links.some(linkAligned)&&!state.collected)
      setHint('kazeta.svetelnyMost');
    return;
  }
  if(raftDrag){
    const predicted=state.raftX+clamp(state.raftVel,-3,3)*0.16;
    state.raftTarget=[3.15,4,4.85][clamp(Math.round(predicted)-3,0,2)];
    raftDrag=null;return;
  }
  if(dragging){
    const wasMoved=dragging.moved;dragging=null;
    if(!wasMoved){state.rotating=false;rotateBridge();}
    else{
      const predicted=state.bridgeAngle+clamp(state.bridgeVel,-420,420)*0.2;
      state.bridgeTarget=Math.round(predicted/90)*90;
      state.rotating=true;
      setTimeout(()=>{
        if(!BRIDGE_LEVELS.includes(state.level)||state.collected)return;
        const connected=((state.bridgeTarget%180)+180)%180===0;
        setHint(connected?'kazeta.cestaDrzi':'kazeta.lavkaZmizela');
      },650);
    }
  }
}
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  zoom=clamp(zoom*Math.exp(-e.deltaY*0.0012),0.65,2.4);resize();
},{passive:false});

/* ---------- transitions & character mesh ---------- */
let transitionTo=null;
function startTransition(n){
  state.transition=0.0001;transitionTo=n;
  document.getElementById('fade').style.opacity='1';
  setTimeout(()=>{setupLevel(n);
    document.getElementById('fade').style.opacity='0';
    state.transition=0;},650);
}
function updateCharMesh(dt){
  if(!charGroup)return;
  const under=state.plane==='under';
  const bob=state.walking?Math.abs(Math.sin(state.time*10))*0.035:Math.sin(state.time*2)*0.015;
  const swing=state.walking?Math.sin(state.time*10)*0.55:0;
  if(charGroup.userData.legs){
    charGroup.userData.legs[0].rotation.x=swing;
    charGroup.userData.legs[1].rotation.x=-swing;
    charGroup.userData.arms[0].rotation.x=-swing*0.7;
    charGroup.userData.arms[1].rotation.x=swing*0.7;
  }
  const raftBob=state.onRaft?Math.sin(state.time*1.9)*0.03:0;
  const targetY=under?-0.62:(state.onRaft?1:tileH(Math.round(state.char.x),Math.round(state.char.z)));
  state.charY+=(targetY-state.charY)*Math.min(1,(dt||0.016)*5.5);
  if(Math.abs(targetY-state.charY)<0.005)state.charY=targetY;
  charGroup.position.set(state.char.x,state.charY+(under?-bob:bob)+raftBob,state.char.z);
  charGroup.rotation.x=under?Math.PI:0;
  const s=state.charScale;
  charGroup.scale.set(s,s,s);
  if(charGroup.userData.halo){
    const show=under||state.teleport;
    charGroup.userData.halo.material.opacity=show?0.75+Math.sin(state.time*4)*0.2:0;
    charGroup.userData.halo.rotation.x=under?Math.PI/2:-Math.PI/2;
    charGroup.userData.halo.position.y=under?-0.1:0.06;
    charGroup.userData.light.intensity=under?1.1:0;
  }
}

/* ---------- main loop ---------- */
const skyStops=[
  {top:'#8a7ec0',mid:'#e8a0a8',low:'#f6c39a',sea:'#6fb8bc'},
  {top:'#6a5f9e',mid:'#c97e96',low:'#e89a7e',sea:'#5a9aa8'},
  {top:'#463d72',mid:'#8a5f86',low:'#c97e72',sea:'#42788e'},
  {top:'#2c2a52',mid:'#5d4a72',low:'#8a5f72',sea:'#2f5a72'},
];
function hexLerp(a,b,t){
  const pa=[1,3,5].map(i=>parseInt(a.slice(i,i+2),16));
  const pb=[1,3,5].map(i=>parseInt(b.slice(i,i+2),16));
  return 'rgb('+pa.map((v,i)=>Math.round(lerp(v,pb[i],t))).join(',')+')';
}
function applyDusk(d){
  const seg=clamp(d,0,0.999)*3,i=Math.floor(seg),t=seg-i;
  const a=skyStops[i],b=skyStops[i+1];
  document.body.style.background=
    `linear-gradient(180deg,${hexLerp(a.top,b.top,t)} 0%,${hexLerp(a.mid,b.mid,t)} 44%,${hexLerp(a.low,b.low,t)} 68%,${hexLerp(a.low,b.low,t)} 74%,${hexLerp(a.sea,b.sea,t)} 78%,${hexLerp(a.sea,b.sea,t)} 100%)`;
  sun.intensity=lerp(1.9,0.55,d);
  sun.color.setHSL(0.07,0.75,lerp(0.72,0.55,d));
  hemi.intensity=lerp(1.05,0.55,d);
  scene.fog.color.set(hexLerp(a.mid,b.mid,t));
  if(world)world.traverse(o=>{
    if(o.isPointLight&&o.userData.lamp)o.intensity=d>0.35?(d-0.35)*2.2:0;
  });
  M.windowLit.emissiveIntensity=0.4+d*1.4;
}
const vhsEl=document.getElementById('vhs');
const grainEl=vhsEl.querySelector('.grain');
const scanEl=vhsEl.querySelector('.scan');
let glitchAt=2+Math.random()*4,glitchUntil=0;
function vhsTick(dt){
  const t=state.time;
  grainEl.style.opacity=(0.08+0.05*Math.sin(t*0.7)+0.03*Math.sin(t*2.3)).toFixed(3);
  scanEl.style.opacity=(0.13+0.05*Math.sin(t*0.45+1)).toFixed(3);
  if(t>glitchAt){
    glitchUntil=t+0.1+Math.random()*0.16;
    glitchAt=t+2.5+Math.random()*6;
    canvas.style.transform=`translate(${(Math.random()*6-3).toFixed(1)}px,${(Math.random()*3-1.5).toFixed(1)}px) skewX(${(Math.random()*0.7-0.35).toFixed(2)}deg)`;
    canvas.style.filter=`hue-rotate(${(Math.random()*24-12).toFixed(0)}deg) saturate(1.25) contrast(1.06)`;
    grainEl.style.opacity='0.22';
  }else if(t>glitchUntil&&canvas.style.transform){
    canvas.style.transform='';canvas.style.filter='';
  }
}
let last=performance.now();
function frame(now){
  requestAnimationFrame(frame);
  const dt=clamp((now-last)/1000,0,0.05);last=now;
  state.time+=dt;
  if(camAnim){
    camAnim.t+=dt/0.45;
    const k=camAnim.t>=1?1:1-Math.pow(1-camAnim.t,3);
    zoom=lerp(camAnim.zoom,1,k);panX=lerp(camAnim.panX,0,k);panY=lerp(camAnim.panY,0,k);
    resize();if(camAnim.t>=1)camAnim=null;
  }
  state.dusk+=(state.duskTarget-state.dusk)*Math.min(1,dt*0.7);
  applyDusk(state.dusk);
  // view spring
  const vk=90,vc=14;
  state.viewVel+=(state.viewTarget-state.viewAngle)*vk*dt;
  state.viewVel*=Math.exp(-vc*dt*0.28);
  state.viewAngle+=state.viewVel*dt;
  if(Math.abs(state.viewTarget-state.viewAngle)<0.05&&Math.abs(state.viewVel)<0.5){
    state.viewAngle=state.viewTarget;state.viewVel=0;
  }
  placeCamera(state.viewAngle);
  // bridge spring
  if(bridgeGroup){
    const target=dragging&&dragging.moved?dragging.targetAngle:state.bridgeTarget;
    const stiff=dragging?160:70,damp=dragging?16:9;
    state.bridgeVel+=(target-state.bridgeAngle)*stiff*dt;
    state.bridgeVel*=Math.exp(-damp*dt*0.32);
    state.bridgeAngle+=state.bridgeVel*dt;
    if(!dragging&&Math.abs(state.bridgeTarget-state.bridgeAngle)<0.4&&Math.abs(state.bridgeVel)<8){
      state.bridgeAngle=state.bridgeTarget;state.bridgeVel=0;state.rotating=false;
    }
    bridgeGroup.rotation.y=-state.bridgeAngle*D2R;
    if(signGroup){
      signGroup.rotation.y=-state.bridgeAngle*D2R;
      if(signGroup.userData.wheel){
        signGroup.userData.wheel.rotation.z=state.bridgeAngle*D2R;
        signGroup.userData.cabins.forEach(c=>{c.rotation.z=-state.bridgeAngle*D2R;});
      }
    }
  }
  // raft
  if(raftGroup){
    const target=raftDrag?raftDrag.targetX:state.raftTarget;
    const prev=state.raftX;
    state.raftX+=(target-state.raftX)*Math.min(1,dt*(raftDrag?10:4.5));
    state.raftVel=dt>0?(state.raftX-prev)/dt:0;
    raftGroup.position.set(state.raftX,0.98+Math.sin(state.time*1.9)*0.03,3);
    raftGroup.rotation.z=Math.sin(state.time*1.6)*0.02;
    if(state.onRaft&&!state.walking){state.char.x=state.raftX;state.char.z=3;}
    const basin=world.userData.basin;
    if(basin&&basin.userData.waterMat){
      basin.userData.waterMat.uniforms.uTime.value=state.time;
      basin.userData.waterMat.uniforms.uDusk.value=state.dusk;
      basin.userData.waterMat.uniforms.uRaft.value.set(
        (state.raftX-2.85)/2.3,0.5);
    }
  }
  // perspective plank: skewed ghost until the view aligns, then it
  // visibly snaps solid between the stairs and the cassette terrace
  if(plankMesh){
    let diff=Math.abs(((state.viewAngle-90)%360+540)%360-180);
    const align=clamp(1-diff/70,0,1);
    plankMesh.rotation.y=(1-align)*0.55;
    plankMesh.position.y=lerp(1.28,tileH(7,3)-0.04,align);
    plankMesh.material.opacity=0.45+0.55*align;
  }
  // light beam link
  if(beamMesh){
    let diff=Math.abs(((state.viewAngle-90)%360+540)%360-180);
    const align=clamp(1-diff/80,0,1);
    beamMesh.material.opacity=0.08+0.55*align;
    beamMesh.position.y=(beamMesh.userData.baseY||1.03)-(1-align)*0.35;
    beamMesh.rotation.z=(1-align)*0.18;
  }
  portalGroups.forEach((g,i)=>{
    g.userData.spin.forEach((m,j)=>{m.rotation.z=state.time*(j? -1.6:0.7)+i;});
  });
  if(cassetteGroup&&!state.collected){
    cassetteGroup.position.y=(state.cassettePlane==='under'?-1.25:
      tileH(state.cassettePos[0],state.cassettePos[1])+0.55)+
      Math.sin(state.time*2.1)*0.07;
    cassetteGroup.rotation.y=Math.sin(state.time*1.3)*0.25;
  }
  // teleport
  if(state.teleport){
    const tp=state.teleport;tp.t+=dt/0.9;
    state.charScale=tp.t<0.5?Math.max(0.02,1-tp.t*2):Math.min(1,(tp.t-0.5)*2);
    if(tp.t>=0.5&&!tp.moved){
      tp.moved=true;
      state.char.x=tp.to.x;state.char.z=tp.to.z;state.plane=tp.to.plane;
      state.charY=tp.to.plane==='under'?-0.62:tileH(tp.to.x,tp.to.z);
      state.portalArm=false;
      // turn the world so the destination is facing the player
      if(tp.kind==='gate'){
        state.flipTarget=state.plane==='under'?1:0;
      }
    }
    if(tp.t>=1){
      state.teleport=null;state.charScale=1;
      if(!state.collected)setHint(tp.kind==='gate'&&state.plane==='under'
        ?'kazeta.podOstrovem'
        :tp.kind==='gate'?'kazeta.zpatky'
        :'kazeta.portal');
    }
  }
  if(!state.portalArm&&!state.teleport){
    const onPortal=state.portals.some(p=>p.plane===state.plane&&
      Math.round(state.char.x)===p.x&&Math.round(state.char.z)===p.z);
    if(!onPortal)state.portalArm=true;
  }
  // walking
  if(state.path.length&&!state.teleport){
    const target=state.path[0];
    const dx=target[0]-state.char.x,dz=target[1]-state.char.z;
    const dist=Math.hypot(dx,dz),step=2.6*dt;
    if(dist<=step){
      state.char.x=target[0];state.char.z=target[1];state.path.shift();
      if(RAFT_LEVELS.includes(state.level))
        state.onRaft=Math.round(state.char.x)===Math.round(state.raftX)&&
          Math.round(state.char.z)===3&&raftSnapped();
      const portal=state.portalArm?state.portals.find(p=>
        p.plane===state.plane&&p.x===target[0]&&p.z===target[1]):null;
      if(portal&&!state.collected){
        state.path=[];state.walking=false;
        state.teleport={t:0,to:portal.to,kind:portal.kind,moved:false};
        blip(portal.kind==='gate'?880:520,0.6,'sine',0.05);
      }
      if(!state.path.length){
        state.walking=false;
        if(!state.collected&&Math.round(state.char.x)===state.cassettePos[0]&&
           Math.round(state.char.z)===state.cassettePos[1]&&
           state.plane===state.cassettePlane){
          state.collected=true;state.levelComplete=true;
          if(cassetteGroup)cassetteGroup.visible=false;
          state.duskTarget=DUSK_END[state.level-1];
          [523,659,784,1047].forEach((f,i)=>setTimeout(()=>blip(f,0.7,'triangle',0.045),i*130));
          setHint(state.level===8?'kazeta.posledniNalezena':'kazeta.nalezena');
          const finishedLevel=state.level;
          setTimeout(()=>{
            if(state.level===finishedLevel&&state.levelComplete)
              startTransition(finishedLevel%8+1);
          },1400);
        }
      }
    }else{
      state.char.x+=dx/dist*step;state.char.z+=dz/dist*step;
      if(charGroup)charGroup.rotation.y=Math.atan2(dx,dz);
    }
  }
  // backdrop life
  if(ferrisWheel){
    ferrisWheel.rotation.z=state.time*0.09;
    ferrisCabins.forEach(c=>{c.rotation.z=-state.time*0.09;});
  }
  if(lighthouseBeam)
    lighthouseBeam.material.opacity=0.04+state.dusk*0.16;
  if(starMat)starMat.opacity=clamp((state.dusk-0.45)*1.6,0,0.9);
  if(backdrop.userData.sun)
    backdrop.userData.sun.position.y=3.1-state.dusk*1.5;
  const flamingo=world&&world.userData.flamingo;
  if(flamingo){
    flamingo.position.y=0.96+Math.sin(state.time*1.7)*0.012;
    flamingo.rotation.z=Math.sin(state.time*1.3)*0.018;
  }
  state.flip+=(state.flipTarget-state.flip)*Math.min(1,dt*2.2);
  sun.position.y=14-26*state.flip;
  hemi.intensity=1.05+0.55*state.flip;
  if(Math.abs(state.flipTarget-state.flip)<0.002)state.flip=state.flipTarget;
  vhsTick(dt);
  updateCharMesh(dt);
  // fixed backdrop pass, then the rotating world on top
  const aspect=W/H,bh=W<H?13.5:11;
  backdropCamera.left=-bh*aspect/2;backdropCamera.right=bh*aspect/2;
  backdropCamera.top=bh/2;backdropCamera.bottom=-bh/2;
  backdropCamera.updateProjectionMatrix();
  renderer.autoClear=true;
  renderer.render(backdropScene,backdropCamera);
  renderer.autoClear=false;
  renderer.clearDepth();
  renderer.render(scene,camera);
  renderer.autoClear=true;
}
resize();
// debug hooks for local screenshot testing (?level=4&view=90&flip=1)
window.__game={state,setupLevel,
  project(x,y,z){
    placeCamera(state.viewAngle);
    const s=new THREE.Vector3(x,y,z).project(camera);
    return {x:(s.x+1)/2*W,y:(1-s.y)/2*H};
  },
  projectAt(x,y,z,view){
    placeCamera(view);
    const s=new THREE.Vector3(x,y,z).project(camera);
    placeCamera(state.viewAngle);
    return {x:(s.x+1)/2*W,y:(1-s.y)/2*H};
  },
  projectTile(x,z){
    const y=state.plane==='under'?-0.62:tileH(x,z);
    return window.__game.project(x,y,z);
  },
  tileH,walkable:()=>[...walkableSet()],
  hitAt(x,y){return pointerHit({clientX:x,clientY:y});},
  hitTileAt(x,y){return pointerHitTile({clientX:x,clientY:y});},
  tileAt(x,y){const r=pointerTile({clientX:x,clientY:y});return r&&r.tile;},
};
const _q=new URLSearchParams(location.search);
setupLevel(clamp(parseInt(_q.get('level')||'1',10)||1,1,8));
if(_q.get('view')){state.viewAngle=state.viewTarget=parseFloat(_q.get('view'))||0;}
if(_q.get('flip')){state.flip=state.flipTarget=1;state.plane='under';}
if(_q.get('fast')){renderer.setPixelRatio(0.55);resize();}
requestAnimationFrame(frame);

/* Stáhnout aktuální verzi hry jako jeden HTML soubor.
   Na webu stáhne čerstvý index.html ze serveru (mimo offline cache),
   z lokálního souboru uloží právě běžící verzi. */
window.downloadCurrentVersion = async function(filename){
  let html = null;
  if (location.protocol.startsWith("http")) {
    try {
      const url = new URL("index.html", location.href);
      url.searchParams.set("stahnout", Date.now());
      const res = await fetch(url, {cache: "no-store"});
      if (res.ok) html = await res.text();
    } catch(e) {}
  }
  if (!html) html = "<!DOCTYPE html>\n" + document.documentElement.outerHTML;
  const blob = new Blob([html], {type: "text/html;charset=utf-8"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
};

document.getElementById('downloadBtn').addEventListener('click',()=>{if(window.Mereni)Mereni.udalost('stazeni-zalohy');window.downloadCurrentVersion('posledni-kazeta.html');});
// PWA install button (shown only when the browser offers installation)
let installPrompt=null;
addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();installPrompt=e;
  document.getElementById('installBtn').hidden=false;
});
document.getElementById('installBtn').addEventListener('click',async()=>{
  if(!installPrompt)return;
  installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt=null;
  document.getElementById('installBtn').hidden=true;
});
addEventListener('appinstalled',()=>{
  installPrompt=null;
  document.getElementById('installBtn').hidden=true;
});
// PWA: offline install (only on http/https, not file://)
if('serviceWorker' in navigator&&location.protocol.startsWith('http')){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  });
}

/* Proužek nové verze — společný snippet pro všechny hry (Území.io má vlastní).
   Sleduje service worker: když se na pozadí nainstaluje nová verze hry,
   ukáže nahoře proužek „✨ Nová verze! — Aktualizovat“.
   Kontrola při spuštění, při návratu do aplikace a každých 15 minut.
   Při první instalaci (žádný předchozí SW) se proužek neukazuje. */
(function(){
  if(window.__updateBar) return;
  var bar=null, shown=false;
  function show(){
    if(shown) return; shown=true;
    if(!bar){
      bar=document.createElement('div');
      bar.id='update-bar';
      bar.setAttribute('role','status');
      bar.style.cssText='position:fixed;top:calc(env(safe-area-inset-top,0px) + 10px);left:50%;transform:translateX(-50%);z-index:99999;display:flex;align-items:center;gap:10px;background:#2b2118;color:#fff7e8;padding:9px 10px 9px 16px;border-radius:999px;box-shadow:0 6px 24px rgba(0,0,0,.35);font:600 15px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;max-width:calc(100vw - 16px);box-sizing:border-box;white-space:nowrap';
      var txt=document.createElement('span');
      txt.textContent=I18n.t('sdilene.update.novaVerze');
      txt.style.cssText='min-width:0;overflow:hidden;text-overflow:ellipsis';
      var btn=document.createElement('button');
      btn.type='button'; btn.textContent=I18n.t('sdilene.update.aktualizovat');
      btn.style.cssText='border:0;background:#ffb703;color:#2b2118;font:700 15px system-ui,sans-serif;padding:8px 16px;border-radius:999px;cursor:pointer';
      btn.onclick=function(){ location.reload(); };
      var close=document.createElement('button');
      close.type='button'; close.textContent='×'; close.setAttribute('aria-label',I18n.t('sdilene.obecne.zavrit'));
      close.style.cssText='border:0;background:transparent;color:#fff7e8;font-size:20px;line-height:1;padding:4px 8px;cursor:pointer;opacity:.75';
      close.onclick=function(){ bar.style.display='none'; };
      bar.appendChild(txt); bar.appendChild(btn); bar.appendChild(close);
      document.body.appendChild(bar);
    }
    bar.style.display='flex';
  }
  window.__updateBar={ show:show };
  I18n.onChange(function(){
    if(!bar) return;
    bar.children[0].textContent=I18n.t('sdilene.update.novaVerze');
    bar.children[1].textContent=I18n.t('sdilene.update.aktualizovat');
    bar.children[2].setAttribute('aria-label',I18n.t('sdilene.obecne.zavrit'));
  });
  if(!('serviceWorker' in navigator) || !location.protocol.startsWith('http')) return;
  var hadController=!!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(hadController) show();
  });
  function watch(reg){
    if(!reg) return;
    if(reg.waiting && hadController) show();
    reg.addEventListener('updatefound',function(){
      var w=reg.installing; if(!w) return;
      w.addEventListener('statechange',function(){
        if(w.state==='installed' && hadController) show();
      });
    });
    var check=function(){ reg.update().catch(function(){}); };
    check();
    document.addEventListener('visibilitychange',function(){
      if(document.visibilityState==='visible') check();
    });
    setInterval(check,15*60*1000);
  }
  if(document.readyState==='complete'){
    navigator.serviceWorker.register('sw.js').then(watch).catch(function(){});
  }else{
    window.addEventListener('load',function(){
      navigator.serviceWorker.register('sw.js').then(watch).catch(function(){});
    });
  }
})();

/* ---------- jazyky: přepínač a překreslení textů ---------- */
function renderTexty(){
  document.querySelector('meta[name="description"]').content=I18n.t('kazeta.meta');
  titleEl.textContent=levelTitle(state.level);
  hintEl.textContent=I18n.t(aktualniHint);
  napisy.forEach(n=>{n.draw();n.tex.needsUpdate=true;});
  const kafe=document.getElementById('coffeeBtn');
  const kafeText=I18n.t('sdilene.coffee.nadpis').replace('☕ ','');
  kafe.title=kafeText; kafe.setAttribute('aria-label',kafeText);
  const zvuk=document.getElementById('soundBtn');
  zvuk.title=I18n.t('kazeta.zvuk'); zvuk.setAttribute('aria-label',I18n.t('kazeta.zvuk'));
  zvuk.setAttribute('role','button');
  const reset=document.getElementById('resetBtn');
  reset.title=I18n.t('kazeta.reset'); reset.setAttribute('aria-label',I18n.t('kazeta.reset'));
  reset.setAttribute('role','button');
  document.getElementById('installBtn').textContent=I18n.t('sdilene.obecne.instalovat');
  const dl=document.getElementById('downloadBtn');
  dl.textContent=I18n.t('sdilene.obecne.zalohaKratka');
  dl.title=I18n.t('sdilene.obecne.zalohaTitul');
}
I18n.switcher(document.getElementById('jazyk'),{theme:'dark',compact:true});
I18n.onChange(renderTexty);
renderTexty();

/* ---------- systémové tlačítko Zpět (Android back / gesto) ----------
   Hra nemá menu ani výběr úrovní — startuje rovnou v úrovni, takže hra
   sama je hlavní obrazovka. Záznam v historii proto vzniká jen pro
   otevřený panel: nejdřív se zavře formulář nápadů (feedback, leží nad
   panelem kafe), pak panel Kup mi kafe, a teprve další Zpět aplikaci
   opustí. Rotace světa, chůze ani jiný herní krok záznam nevytváří.
   Vnitřní Zavřít/×/klik na pozadí musí příslušný záznam z historie
   odstranit (history.back), jinak by další systémové Zpět „zavřelo"
   už zavřený panel a hráč by musel mačkat dvakrát. Proužek nové verze
   panel není (neblokuje hru), záznam nedostává. */
(function(){
  var zasobnik=[]; // otevřené panely, poslední = nejvýš
  function zapisDoHistorie(zaznam){
    try{
      history.pushState({pkZpet:zaznam.id},'',location.href);
      zaznam.vHistorii=true;
    }catch(e){
      /* file:// a podobně: pushState může být zakázaný. Panel pak
         funguje jako dřív, jen bez systémového Zpět — hlavně nesmí
         vnitřní zavření volat history.back a odejít ze stránky. */
      zaznam.vHistorii=false;
    }
  }
  function pridej(zaznam){
    zasobnik.push(zaznam);
    zapisDoHistorie(zaznam);
  }
  function odeber(zaznam){
    var i=zasobnik.indexOf(zaznam);
    if(i>=0)zasobnik.splice(i,1);
  }
  /* Vnitřní zavření panelu, který už je vizuálně pryč (feedback) nebo
     se zavře až v popstate (kafe): spotřebuj jeho záznam v historii.
     Není-li záznam navrchu (panel zavřený pod jiným panelem), označ ho
     jako mrtvý — popstate ho později přeskočí bez zaseknutí. */
  function vnitrniZavreni(zaznam){
    if(!zaznam.vHistorii){odeber(zaznam);return;}
    if(zasobnik[zasobnik.length-1]===zaznam){
      zaznam.cekaZavreni=true;
      history.back();
    }else{
      zaznam.mrtvy=true;
    }
  }
  addEventListener('popstate',function(){
    /* Nejdřív záznam, jehož vnitřní zavření tenhle popstate vyvolalo;
       teprve jinak jde o systémové Zpět na nejvyšší panel. Prázdný
       zásobník = navigace ven z aplikace, do toho nezasahujeme. */
    var zaznam=null;
    for(var i=0;i<zasobnik.length;i++){
      if(zasobnik[i].cekaZavreni){zaznam=zasobnik[i];break;}
    }
    if(zaznam){
      zaznam.cekaZavreni=false;
      odeber(zaznam);
      if(zaznam.znovuOtevrit){
        /* Panel byl znovu otevřen dřív, než popstate dorazil:
           nech ho otevřený a záznam do historie vrať. */
        zaznam.znovuOtevrit=false;
        pridej(zaznam);
      }else{
        zaznam.zavri();
      }
      return;
    }
    zaznam=zasobnik.pop();
    if(!zaznam)return;
    if(zaznam.mrtvy){
      /* Záznam panelu zavřeného pod jiným panelem: přeskoč ho v rámci
         téhož stisku, ať Zpět nevypadá, že nic nedělá. */
      history.back();
      return;
    }
    zaznam.zavri();
  });

  /* Panel Kup mi kafe: obal open/close, ať vnitřní Zavřít i klik na
     pozadí jdou přes historii a systémové Zpět panel opravdu zavře. */
  if(window.Coffee){
    var puvodniOpen=window.Coffee.open;
    var puvodniClose=window.Coffee.close;
    var najdiKafe=function(){
      for(var i=zasobnik.length-1;i>=0;i--)
        if(zasobnik[i].id==='kafe'&&!zasobnik[i].mrtvy)return zasobnik[i];
      return null;
    };
    window.Coffee.open=function(){
      var existujici=najdiKafe();
      puvodniOpen();
      if(existujici){
        if(existujici.cekaZavreni)existujici.znovuOtevrit=true;
        return;
      }
      pridej({id:'kafe',zavri:function(){puvodniClose();}});
    };
    /* Vnitřní zavření panelu (Zavřít / klik na pozadí) hlásí coffee.js
       přes tenhle hook; panel už je schovaný, zbývá spotřebovat jeho
       záznam v historii, jinak by další Zpět bylo mrtvý stisk. */
    window.__coffeeOnClose=function(){
      var zaznam=najdiKafe();
      if(zaznam&&!zaznam.cekaZavreni)vnitrniZavreni(zaznam);
    };
    window.Coffee.close=function(){
      var zaznam=najdiKafe();
      if(!zaznam){puvodniClose();return;}
      if(zasobnik[zasobnik.length-1]===zaznam&&zaznam.vHistorii){
        /* Skutečné zavření obstará popstate, ať je stav panelu a
           historie vždycky konzistentní. */
        vnitrniZavreni(zaznam);
      }else{
        puvodniClose();
        vnitrniZavreni(zaznam);
      }
    };
  }

  /* Formulář nápadů (feedback) je sdílený snippet bez open/close API:
     pozná se podle overlaye přidaného přímo do body (pevná pozice,
     z-index 99999, uvnitř textarea; proužek aktualizace textarea nemá
     a má vlastní id). Jeho vnitřní zavření overlay z DOM odstraní,
     což tady zachytíme a spotřebujeme záznam v historii. */
  function jeFeedbackOverlay(el){
    return el&&el.nodeType===1&&el.id!=='update-bar'&&
      el.style&&el.style.position==='fixed'&&
      el.style.zIndex==='99999'&&!!el.querySelector('textarea');
  }
  if(window.MutationObserver&&document.body){
    new MutationObserver(function(mutations){
      mutations.forEach(function(m){
        m.addedNodes.forEach(function(el){
          if(!jeFeedbackOverlay(el))return;
          pridej({id:'napady',el:el,zavri:function(){
            try{el.remove();}catch(e){el.style.display='none';}
          }});
        });
        m.removedNodes.forEach(function(el){
          for(var i=0;i<zasobnik.length;i++){
            if(zasobnik[i].el===el&&!zasobnik[i].mrtvy){
              vnitrniZavreni(zasobnik[i]);
              break;
            }
          }
        });
      });
    }).observe(document.body,{childList:true});
  }

  /* Jen pro testy a ladění (jako window.__game). */
  window.__zpet={otevrenePanely:function(){
    return zasobnik.map(function(z){return z.id;});
  }};
})();
