// Android host for the same native character JSON, skeleton/action/morph data.
import * as THREE from 'three';
import {OrbitControls} from './vendor/addons/controls/OrbitControls.js';
import {nativeBody} from './ios-native-body.js';
import {nativeCharacterMaterial} from './ios-character-materials.js';
import {clampStagePixelRatio,createRenderBudget} from './render-budget.js';
import {disposeObject3DResources} from './stage3d-dispose.js';
import {bindStageVisibility,buildStage3DPerformance,createLoopController,createStageProbeTracker} from './stage3d-runtime.js';
import {createPresentationEditor,FULL_FRAME} from './presentation-editor.js';
import {createLightingEditor} from './lighting-editor.js';
import {installCharacterLights} from './character-materials.js';
const canvas=document.querySelector('#stage'),status=document.querySelector('#status');
let renderer,scene,camera,model,mixer,controls,embodiment,presentation,lighting,nonce='',rafId=0,last=performance.now(),action=null,clips=[],token=0,quality={},lightRuntime,modelData,allMaterials=[],preferences={},backgrounds=new Map(),sourceTextures=new Map(),bodyReport=0,totalFrames=0;
const budget=createRenderBudget();
const probe=createStageProbeTracker();
const targetGenericDpr=(q=quality)=>{
  const cap=q?.lowPower||q?.thermal==='serious'||q?.thermal==='critical'?1:1.5;
  return clampStagePixelRatio(globalThis.devicePixelRatio||1,cap);
};
function stopLoop(){
  if(rafId){
    cancelAnimationFrame(rafId);
    rafId=0;
  }
}
function startLoop(){
  if(!loop.isEffectivePaused()&&!rafId){
    rafId=requestAnimationFrame(frame);
  }
}
const loop=createLoopController({
  initialPaused:false,
  onStart:()=>{
    budget.resetClock();
    last=performance.now();
    startLoop();
  },
  onStop:()=>{
    budget.resetClock();
    stopLoop();
  },
  onPauseTransition:()=>{
    probe.rebase(totalFrames);
  }
});
function performanceState(){
  return buildStage3DPerformance({
    renderer,
    canvas,
    budgetSnap:budget.snapshot(),
    totalFrames,
    probe,
    isPaused:loop.isEffectivePaused(),
    fallbackPixelRatio:targetGenericDpr()
  });
}
const emit=value=>window.webkit?.messageHandlers?.snowbreak?.postMessage({...value,nonce});
const floats=value=>{const data=Uint8Array.from(atob(value),c=>c.charCodeAt(0));if(data.byteLength%4)throw Error('动画数据长度无效');const result=new Float32Array(data.buffer);if(result.some(v=>!Number.isFinite(v)||Math.abs(v)>10000))throw Error('动画数值超出范围');return result;};
const flat=v=>v.flatMap(row=>row.slice(0,3));
function matrix(values){if(values?.length!==16||values.some(v=>!Number.isFinite(v)))throw Error('骨架矩阵无效');return new THREE.Matrix4().set(...values);}
function cleanup(){
  action?.stop();
  action=null;
  mixer?.stopAllAction();
  controls?.dispose();
  presentation?.dispose();
  lighting?.dispose();
  lightRuntime?.dispose();
  disposeObject3DResources([scene],{
    extraMaterials:allMaterials,
    extraTextures:[...sourceTextures.values(),...backgrounds.values()]
  });
  sourceTextures.clear();
  backgrounds.clear();
  allMaterials=[];
  clips=[];
  renderer?.renderLists?.dispose?.();
  renderer?.dispose();
  renderer=camera=model=mixer=controls=embodiment=presentation=lighting=lightRuntime=modelData=scene=null;
}
async function load(url,id,initialPaused){
  if(typeof initialPaused==='boolean')loop.setPaused(initialPaused);
  const current=++token;nonce=id;status.textContent='正在加载自定义角色…';ready=false;
  const loadedTextures=new Map(),loadedBackgrounds=new Map();
  try{
    const data=await(await fetch(url)).json();if(current!==token)return;if(!Number.isInteger(data.characterPackageVersion)||!Array.isArray(data.parts)||data.parts.length>64)throw Error('角色包格式无效');
    cleanup();modelData=data;allMaterials=[];scene=new THREE.Scene();scene.background=null;
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});renderer.setClearColor(0,0);renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.setPixelRatio(targetGenericDpr());
    model=new THREE.Group();model.scale.x=-1;const placement=new THREE.Group();scene.add(placement);placement.add(model);
    const bones=(data.motion?.nodes||[]).map((n,i)=>{if(n.parent!=null&&(n.parent<0||n.parent>=i))throw Error('骨架父节点无效');const bone=new THREE.Bone();bone.name=n.name;matrix(n.matrix).decompose(bone.position,bone.quaternion,bone.scale);return bone;});bones.forEach((b,i)=>{const p=data.motion.nodes[i].parent;if(p!=null)bones[p].add(b);else model.add(b);});
    const textureLoader=new THREE.TextureLoader();
    for(const [key,value] of Object.entries(data.textures||{})){
      if(value.length>28e6)throw Error('贴图数据过大');
      const tex=await textureLoader.loadAsync('data:image/png;base64,'+value);
      if(current!==token){disposeObject3DResources([],{extraTextures:[tex,...loadedTextures.values()]});return;}
      if(tex.image.width>8192||tex.image.height>8192)throw Error('贴图尺寸超限');
      tex.colorSpace=THREE.SRGBColorSpace;tex.flipY=false;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=8;loadedTextures.set(key,tex);
    }
    sourceTextures=loadedTextures;
    const meshes=[];for(const [partIndex,part] of data.parts.entries()){const source=part.mesh,skin=part.skin,vertices=skin?.vertices||source.vertices;if(!Array.isArray(vertices)||vertices.length<1||vertices.length>200000)throw Error('角色顶点超限');const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(flat(vertices),3));const normals=skin?.normals||source.normals;if(normals)geometry.setAttribute('normal',new THREE.Float32BufferAttribute(flat(normals),3));if(source.uv0)geometry.setAttribute('uv',new THREE.Float32BufferAttribute(source.uv0.flatMap(v=>v.slice(0,2)),2));geometry.setAttribute('iosFaceUV',new THREE.Float32BufferAttribute((source.uv1||source.uv0||vertices.map(()=>[0,0])).flatMap(v=>[v[0],1-v[1]]),2));let offset=0,indices=[];source.trianglesBySubmesh.forEach((group,i)=>{const tri=group.flat();if(tri.some(v=>!Number.isInteger(v)||v<0||v>=vertices.length))throw Error('网格索引无效');for(const id of tri)indices.push(id);geometry.addGroup(offset,tri.length,i);offset+=tri.length;});if(indices.length>1500000)throw Error('网格索引超限');geometry.setIndex(indices);if(!normals)geometry.computeVertexNormals();const targets=skin?.morphs||part.morphs||[];if(targets.length>64)throw Error('表情数量超限');geometry.morphTargetsRelative=true;if(targets.length)geometry.morphAttributes.position=targets.map(t=>{const values=new Float32Array(vertices.length*3);for(let i=0;i<t.indices.length;i++){const index=t.indices[i];if(index<0||index>=vertices.length)throw Error('表情索引无效');values.set(t.deltas[i].slice(0,3),index*3);}const attribute=new THREE.Float32BufferAttribute(values,3);attribute.name=t.name;return attribute;});
    const materials=part.materials.map(m=>nativeCharacterMaterial(m,sourceTextures,data.mainLightDirection));allMaterials.push(...materials);let mesh;if(skin){if(!bones.length||skin.joints.length>2000||skin.weights.length!==vertices.length)throw Error('蒙皮信息无效');geometry.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(skin.indices.flatMap(v=>Array.from({length:4},(_,i)=>v[i]||0)),4));geometry.setAttribute('skinWeight',new THREE.Float32BufferAttribute(skin.weights.flatMap(v=>Array.from({length:4},(_,i)=>v[i]||0)),4));mesh=new THREE.SkinnedMesh(geometry,materials);const skeleton=new THREE.Skeleton(skin.joints.map(i=>{if(!bones[i])throw Error('蒙皮骨骼缺失');return bones[i];}),skin.bindMatrices.map(matrix));mesh.bind(skeleton,new THREE.Matrix4());}else mesh=new THREE.Mesh(geometry,materials);mesh.name=part.mesh.name||'part'+partIndex;mesh.frustumCulled=false;model.add(mesh);mesh.updateMorphTargets();meshes.push(mesh);}
    lightRuntime=installCharacterLights(scene,renderer);lighting=createLightingEditor({lightingState:()=>lightRuntime.snapshot(),setLighting:v=>{lightRuntime.set(v);applyPreferences({lightKey:v.key??preferences.lightKey,lightFill:v.fill??preferences.lightFill,lightRim:v.rim??preferences.lightRim,lightWarmth:v.warmth===undefined?preferences.lightWarmth:(v.warmth-.5)*2});},performanceState,setRenderBudget:v=>budget.configure(v)},"generic-lighting:"+data.name);const bounds=new THREE.Box3().setFromObject(model),size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),extent=Math.max(size.x,size.y,size.z);if(!Number.isFinite(extent)||extent<=0)throw Error('角色边界无效');camera=new THREE.OrthographicCamera(-size.y*.43,size.y*.43,size.y*.43,-size.y*.43,extent/1000,extent*100);camera.userData.halfHeight=size.y*.43;camera.position.set(center.x,center.y+size.y*.17,center.z+extent*2.3);controls=new OrbitControls(camera,canvas);controls.target.copy(center).add(new THREE.Vector3(0,size.y*.17,0));controls.enableDamping=true;controls.update();
    mixer=new THREE.AnimationMixer(model);const times=count=>Array.from({length:count},(_,i)=>i/(data.motion?.fps||30));if(data.motion){const tracks=data.motion.tracks.map(t=>{const values=floats(t.rotations),quats=[];if(values.length!==data.motion.frameCount*9||!bones[t.node])throw Error('待机动画长度无效');for(let frame=0;frame<data.motion.frameCount;frame++){const i=frame*9,m=new THREE.Matrix4().set(values[i],values[i+1],values[i+2],0,values[i+3],values[i+4],values[i+5],0,values[i+6],values[i+7],values[i+8],0,0,0,0,1);quats.push(...new THREE.Quaternion().setFromRotationMatrix(m).normalize().toArray());}return new THREE.QuaternionKeyframeTrack(bones[t.node].uuid+'.quaternion',times(data.motion.frameCount),quats);});mixer.clipAction(new THREE.AnimationClip('idle',-1,tracks)).play();}
    clips=(data.actions||[]).map(a=>{if(a.frameCount>36000||a.fps<1||a.fps>120)throw Error('动作规模无效');const tracks=[];for(const [type,width,Track] of [['rotations',4,THREE.QuaternionKeyframeTrack],['positions',3,THREE.VectorKeyframeTrack],['scales',3,THREE.VectorKeyframeTrack]])for(const t of a[type]||[]){const values=floats(t.values);if(!bones[t.node]||![width,width*a.frameCount].includes(values.length))throw Error('动作轨道无效');tracks.push(new Track(bones[t.node].uuid+'.'+({rotations:'quaternion',positions:'position',scales:'scale'}[type]),values.length===width?[0]:Array.from({length:a.frameCount},(_,i)=>i/a.fps),values));}for(const morph of a.morphs||[]){const values=floats(morph.values);for(const mesh of meshes){const index=mesh.morphTargetDictionary?.[morph.name];if(index!==undefined)tracks.push(new THREE.NumberKeyframeTrack(mesh.uuid+'.morphTargetInfluences['+index+']',values.length===1?[0]:Array.from({length:a.frameCount},(_,i)=>i/a.fps),values));}}return {id:a.id,name:a.name,clip:new THREE.AnimationClip(a.id,(a.frameCount-1)/a.fps,tracks)};});
    let framing={...FULL_FRAME};presentation=createPresentationEditor({frameState:()=>({...framing}),setFrame:value=>{framing={...framing,...value};placement.position.set(framing.x*size.y,framing.y*size.y,0);placement.rotation.set(THREE.MathUtils.degToRad(framing.pitch),THREE.MathUtils.degToRad(framing.yaw),THREE.MathUtils.degToRad(framing.roll));placement.scale.set(framing.scale*framing.stretchX,framing.scale*framing.stretchY,framing.scale);}},canvas,'generic-frame:'+data.name,{initialFrame:FULL_FRAME,allowStretch:true,onEditing:active=>{controls.enabled=!active;emit({type:'editing',active});}});embodiment=nativeBody(model,bones,meshes,{setYaw:value=>{model.rotation.y=THREE.MathUtils.degToRad(value);},frameYaw:()=>framing.yaw,emit,canvas,camera,eyes:data.eyes||[]});
    for(const [key,value] of Object.entries(data.backgrounds||{})){
      if(value.length>21e6)throw Error('场景背景过大');
      const bgTex=await textureLoader.loadAsync('data:image/png;base64,'+value);
      if(current!==token){disposeObject3DResources([],{extraTextures:[bgTex,...loadedBackgrounds.values()]});return;}
      loadedBackgrounds.set(key,bgTex);
    }
    backgrounds=loadedBackgrounds;
    applyPreferences(preferences);status.textContent='';ready=true;
    emit({type:'ready',characterId:'generic',displayName:data.name?.includes('Yuki')?'Yuki':data.name||'自定义角色',bodyActions:embodiment.snapshot().available,samples:clips.map(c=>c.id),learned:[],variants:[],backgrounds:[...backgrounds.keys()],morphs:meshes.some(m=>m.morphTargetInfluences?.length),frameCount:data.motion?.frameCount||0});
    resize();
    loop.sync();
  }catch(e){
    disposeObject3DResources([],{extraTextures:[...loadedTextures.values(),...loadedBackgrounds.values()]});
    if(current===token){ready=false;loop.setPaused(true);cleanup();status.textContent='角色加载失败：'+e.message;emit({type:'error',message:e.message});}
  }
}
let ready=false;
function resize(){
  if(!renderer||!camera)return;
  renderer.setPixelRatio(targetGenericDpr());
  renderer.setSize(innerWidth,innerHeight,false);
  const half=camera.userData.halfHeight,aspect=innerWidth/innerHeight;
  camera.left=-half*aspect;camera.right=half*aspect;camera.top=half;camera.bottom=-half;camera.updateProjectionMatrix();
}
function applyPreferences(value){preferences={...preferences,...value};embodiment?.settings(preferences);if(!scene)return;const az=THREE.MathUtils.degToRad(preferences.lightAzimuth??34),el=THREE.MathUtils.degToRad(preferences.lightElevation??38),direction=new THREE.Vector3(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)),warmth=preferences.lightWarmth??.12;for(const mat of allMaterials){const u=mat.userData.iosUniforms;u.iMainLight.value.copy(direction);u.iStageKey.value=preferences.lightKey??1;u.iStageFill.value=preferences.lightFill??.7;u.iStageSoftness.value=preferences.lightSoftness??.18;u.iStageRim.value=preferences.lightRim??.12;u.iStageTint.value.set(1+.12*warmth,1,1-.18*warmth);}scene.background=preferences.showSceneBackground!==false?(backgrounds.get(preferences.sceneBackgroundName||'Morning_BG')||backgrounds.values().next().value||null):new THREE.Color('black');}
async function receive(value){
  if(value.type==='load')return load(value.url,value.nonce,value.paused);
  if(value.type==='dispose'){++token;loop.setPaused(true);stopLoop();cleanup();return;}
  if(value.type==='pause'){loop.setPaused(true);return;}
  if(value.type==='resume'){loop.setPaused(false);return;}
  if(value.type==='androidPreferences'){applyPreferences(value.preferences);return;}
  if(value.type==='background'){applyPreferences({showSceneBackground:value.visible,sceneBackgroundName:value.name});return;}
  if(value.type==='idlePause'){if(mixer)mixer.timeScale=value.paused?0:1;return;}
  if(value.type==='idleRewind'){mixer?.setTime(0);return;}
  if(value.type==='expression'){embodiment?.expression(value.value);return;}
  if(value.type==='bodyState'){emit({type:'selfState',state:embodiment?.snapshot()});return;}
  if(value.type==='hardwareBudget'){quality=value;budget.configure(value);renderer?.setPixelRatio(targetGenericDpr(value));return;}
  if(!model)return;
  if(value.type==='sample'){const clip=clips.find(c=>c.id===value.id);if(clip){action?.fadeOut(.25);action=mixer.clipAction(clip.clip);action.reset().setLoop(THREE.LoopOnce,1).fadeIn(.25).play();action.clampWhenFinished=false;}return;}
  if(value.type==='body')embodiment.command(value.id);
  if(value.type==='gesture')embodiment.playGesture(value.id,value.plan);
  if(value.type==='speechLevel')embodiment.setSpeechLevel(value.value);
  if(value.type==='stop'){action?.stop();embodiment.reset();}
  if(value.type==='lightingEdit')lighting.toggle();
  if(['modelEdit','frameEdit'].includes(value.type))presentation.toggle();
  if(value.type==='edit')emit({type:'notice',message:'自定义 JSON 模型使用直接骨骼控制；原作触点与部位标注请切换完整 .snowbreak 包。'});
  emit({type:'selfState',state:embodiment.snapshot()});
}
function frame(){
  rafId=0;
  if(loop.isEffectivePaused()){loop.sync();return;}
  rafId=requestAnimationFrame(frame);
  const now=performance.now(),delta=Math.min(.06,(now-last)/1000);
  if(!ready||!renderer||!camera||!budget.begin(now))return;
  last=now;embodiment?.restore();mixer?.update(delta);embodiment?.tick(delta);controls?.update();
  const direction=modelData?.faceDirection,bone=direction&&model.getObjectByName(modelData.motion?.nodes[direction.node]?.name);
  if(bone){const forward=new THREE.Vector3(...direction.axis).transformDirection(bone.matrixWorld),up=new THREE.Vector3(...(direction.upAxis||[0,1,0])).transformDirection(bone.matrixWorld);for(const m of allMaterials){m.userData.iosUniforms.iFaceForward.value.copy(forward);m.userData.iosUniforms.iFaceUp.value.copy(up);}}
  renderer.render(scene,camera);
  totalFrames++;
  if(now-bodyReport>700){bodyReport=now;emit({type:'selfState',state:embodiment?.snapshot()});emit({type:'previewFrame',frame:Math.floor((mixer.time*(modelData.motion?.fps||30))%Math.max(1,modelData.motion?.frameCount||1))+1,total:modelData.motion?.frameCount||1});}
}
window.SnowbreakHost={
  performance:performanceState,
  textureBudgetState:()=>null,
  portrait:()=>{if(!renderer)throw Error('模型尚未就绪');renderer.render(scene,camera);const c=document.createElement('canvas'),ratio=Math.min(1,1024/Math.max(canvas.width,canvas.height));c.width=Math.max(1,Math.round(canvas.width*ratio));c.height=Math.max(1,Math.round(canvas.height*ratio));c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.7);},
  receive:value=>{void receive(value).catch(e=>emit({type:'notice',message:e.message}));},
  inspect:()=>embodiment?.snapshot()
};
bindStageVisibility(loop,{includeFocus:false});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();loop.setPaused(true);status.textContent='3D 图形上下文已暂停，等待恢复…';});
canvas.addEventListener('webglcontextrestored',()=>{if(ready){status.textContent='';loop.setPaused(false);}});
window.addEventListener('resize',resize);
emit({type:'pageReady'});
loop.sync();

let pointer=null;canvas.addEventListener('pointerdown',e=>{pointer={x:e.clientX,y:e.clientY,at:performance.now()};});canvas.addEventListener('pointerup',e=>{if(!pointer)return;const rect=canvas.getBoundingClientRect(),distance=Math.hypot(e.clientX-pointer.x,e.clientY-pointer.y),elapsed=performance.now()-pointer.at;if(distance<12&&canvas.dataset.snowbreakFrameEdit!=='true'){const hit=embodiment?.touch(e.clientX-rect.left,e.clientY-rect.top,elapsed>500?'长按':'轻触');if(!hit&&elapsed<350)emit({type:'blankTap'});}pointer=null;});canvas.addEventListener('pointercancel',()=>pointer=null);
