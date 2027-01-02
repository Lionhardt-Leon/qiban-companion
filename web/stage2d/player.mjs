import {Skeleton,parseAtlas,clipMesh} from './skeleton.mjs';

const MAX_STAGE2D_DPR = 1.75;
const finiteNum = (v, fb = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
const nonNegInt = (v, fb = 0) => Math.max(0, Math.round(finiteNum(v, fb)));

function clamp2dDpr() {
  const raw = typeof devicePixelRatio === 'number' && Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;
  return Math.min(raw, MAX_STAGE2D_DPR);
}

const cleanURL=(path,base)=>{
  const raw=String(path||'');
  if(!raw||raw.includes('\\')||/(?:^|\/)\.\.(?:\/|$)|%2e/i.test(raw))throw Error('2D 资源路径非法。');
  const b=new URL(base),url=new URL(raw,b);
  const baseDir=b.pathname.replace(/[^/]*$/,'');
  if(url.origin!==b.origin||!url.pathname.startsWith(baseDir))throw Error('2D 资源必须来自本机素材库。');
  return url.href;
};
const json=async url=>{const r=await fetch(url);if(!r.ok)throw Error('2D 资源读取失败（'+r.status+'）');return r.json();};

export function releaseImageResource(img) {
  if (!img || typeof img !== 'object') return;
  if ('onload' in img) img.onload = null;
  if ('onerror' in img) img.onerror = null;
  if (typeof img.close === 'function') {
    try { img.close(); } catch {}
  }
  if (typeof img.src === 'string') {
    if (img.src.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(img.src); } catch {}
    }
    img.src = '';
  }
  if (img.tagName === 'CANVAS') {
    img.width = 0;
    img.height = 0;
  }
}

export function releaseImagesMap(images) {
  if (!images || typeof images.values !== 'function') return;
  for (const img of images.values()) {
    releaseImageResource(img);
  }
  images.clear();
}

export class PortraitPlayer {
  constructor(canvas,{onStatus=()=>{},onReady=()=>{},maxFPS=30}={}){
    this.canvas=canvas;this.onStatus=onStatus;this.onReady=onReady;this.maxFPS=maxFPS;this.ticket=0;this.frame=0;this.speech=0;this.lastLevel=0;this.lastTime=0;this.started=0;this.frames=0;this.lastTriangles=0;this.fps=0;this.renderer='none';this._fpsWinStart=0;this._fpsWinFrames=0;this.gpu=null;
    this._disposed = false;
    this._hostPaused = false;
    this._pageHidden = false;
    this._viewportDirty = false;
    this._lastReportedFrames = 0;
    this.lastDrawCalls = 0;
    this.pixelRatio = clamp2dDpr();
    this.images = new Map();
    this.textures = new Map();
    this.paused = this._isDocumentHidden();
    this.pauseAt = this.paused ? performance.now() : null;
    this.resize=new ResizeObserver(()=>this.size());this.resize.observe(canvas);
    this.lost=e=>{e.preventDefault();this.stop();this.onStatus('2D 图形上下文已暂停，正在恢复…');};
    this.restored = () => {
      this.gpu = null;
      if (this.model && !this._disposed) {
        this.load(this.model, this.base).catch(() => {});
      }
    };
    this._onVisibility = () => this.syncLoopState(performance.now());
    this._onPageHide = () => {
      this._pageHidden = true;
      this.syncLoopState(performance.now());
    };
    this._onPageShow = () => {
      this._pageHidden = false;
      this.syncLoopState(performance.now());
    };
    this._vertBuf=new Float32Array(256*4);this._idxBuf=new Uint16Array(512);this._darkBuf=new Float32Array(3);
    canvas.addEventListener('webglcontextlost',this.lost);canvas.addEventListener('webglcontextrestored',this.restored);
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this._onVisibility);
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('pagehide', this._onPageHide);
      window.addEventListener('pageshow', this._onPageShow);
    }
  }

  _isDocumentHidden() {
    return Boolean(typeof document !== 'undefined' && document.hidden);
  }

  isEffectivePaused() {
    return Boolean(this._disposed || this._hostPaused || this._pageHidden || this._isDocumentHidden());
  }

  syncLoopState(now = performance.now()) {
    if (this.isEffectivePaused()) {
      this.stop();
      if (!this.paused) this._lastReportedFrames = this.frames;
      if (this.pauseAt === null) this.pauseAt = now;
      this.paused = true;
      this.fps = 0;
      this._fpsWinStart = 0;
      this._fpsWinFrames = 0;
      return false;
    }
    if (this.pauseAt !== null) {
      this.animationStart += now - this.pauseAt;
      this.pauseAt = null;
    }
    this.paused = false;
    this.lastTime = 0;
    this._fpsWinStart = 0;
    this._fpsWinFrames = 0;
    if (this.gpu && this.skeleton) {
      this.size({ force: true, skipDraw: true });
    }
    if (!this.frame && this.gpu && this.skeleton) {
      this.tick(now);
    }
    return true;
  }

  async load(model, base) {
    const ticket = ++this.ticket;
    this.stop();
    this.release();
    this.model = model;
    this.base = base;
    this.onStatus('正在加载 ' + model.name + '…');
    const loadedImages = new Map();
    try {
      if (model.renderer !== 'spine-json') throw Error('此版本不支持该 2D 数据格式。');
      const skeletonURL=cleanURL(model.skeleton,base),atlasURL=cleanURL(model.atlas,base);
      const [data,atlasText]=await Promise.all([json(skeletonURL),fetch(atlasURL).then(r=>{if(!r.ok)throw Error('2D 图集缺失');return r.text();})]);
      if (ticket !== this.ticket || this._disposed) return;
      const atlas=parseAtlas(atlasText),skeleton=new Skeleton(data,atlas);
      for (const p of atlas.pages) {
        if (!model.textures?.includes(p.name)) throw Error('图页不在素材清单中：' + p.name);
        const image = new Image();
        image.decoding = 'async';
        image.src = cleanURL(p.name, skeletonURL);
        try {
          await image.decode();
        } catch (err) {
          releaseImageResource(image);
          throw err;
        }
        if (ticket !== this.ticket || this._disposed) {
          releaseImageResource(image);
          releaseImagesMap(loadedImages);
          return;
        }
        if (image.width > 8192 || image.height > 8192 || image.width !== p.width || image.height !== p.height) {
          releaseImageResource(image);
          throw Error('2D 图页尺寸不匹配。');
        }
        loadedImages.set(p.name, image);
      }
      this.skeleton = skeleton;
      this.images = loadedImages;
      this.idle=model.idle||[...skeleton.animations.keys()].find(n=>n.endsWith('_stand'))||skeleton.animations.keys().next().value;
      this.animation=this.idle;this.animationStart=this.pauseAt ?? performance.now();this.oneShot=false;this.elapsed=0;this.smoothSpeech=0;
      skeleton.pose(this.idle,0);
      let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
      for(const m of skeleton.meshes()){
        if(m.color[3]<=.05)continue;
        const pos=m.positions;
        for(let i=0;i+1<pos.length;i+=2){const x=pos[i],y=pos[i+1];if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;}
      }
      this.bounds=Number.isFinite(minX)?[minX,minY,maxX,maxY]:[data.skeleton.x,data.skeleton.y,data.skeleton.x+data.skeleton.width,data.skeleton.y+data.skeleton.height];
      if(this.bounds.some(x=>!Number.isFinite(x))||this.bounds[2]-this.bounds[0]<1||this.bounds[3]-this.bounds[1]<1)throw Error('2D 模型边界无效。');
      this.initGPU();
      this.size({ force: true });
      this.onStatus('');
      this.onReady({id:model.id,animations:[...skeleton.animations.keys()],bounds:this.bounds,renderer:this.renderer});
      this.syncLoopState(performance.now());
    } catch (e) {
      releaseImagesMap(loadedImages);
      if (ticket === this.ticket) {
        this.release();
        this.onStatus('2D 角色加载失败：' + e.message);
        throw e;
      }
    }
  }

  initGPU() {
    const attributes={alpha:true,premultipliedAlpha:true,antialias:false,preserveDrawingBuffer:false,powerPreference:'low-power'};
    const webgl2=this.canvas.getContext('webgl2',attributes);
    const gl=webgl2 || this.canvas.getContext('webgl',attributes);
    if(!gl)throw Error('设备暂时无法创建 2D 图形上下文。');
    this.renderer=webgl2 ? 'webgl2' : 'webgl1';
    this.gpu=gl;const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const err=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(err);}return s;};
    let vs=null,fs=null,program=null;
    try {
      vs=shader(gl.VERTEX_SHADER,'attribute vec2 position;attribute vec2 uv;uniform vec4 camera;varying vec2 vUV;void main(){vUV=uv;gl_Position=vec4((position-camera.xy)*camera.zw,0.,1.);}');
      fs=shader(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D image;uniform vec4 light;uniform vec3 dark;varying vec2 vUV;void main(){vec4 t=texture2D(image,vUV);float a=t.a*light.a;vec3 rgb=t.rgb*light.rgb+(vec3(1.)-t.rgb)*dark;gl_FragColor=vec4(rgb*a,a);}');
      program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);vs=null;fs=null;
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)){gl.deleteProgram(program);program=null;throw Error('2D 着色器链接失败。');}
      gl.useProgram(program);
      this.program=program;this.buffer=gl.createBuffer();this.indices=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);
      for(const [name,offset] of [['position',0],['uv',8]]){const at=gl.getAttribLocation(program,name);gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,16,offset);}
      this.uniforms=Object.fromEntries(['camera','image','light','dark'].map(k=>[k,gl.getUniformLocation(program,k)]));gl.uniform1i(this.uniforms.image,0);gl.enable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);
      this.textures=new Map();for(const [name,img] of this.images){const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);for(const axis of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,axis,gl.CLAMP_TO_EDGE);for(const filter of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);this.textures.set(name,tex);}
      releaseImagesMap(this.images);
    } catch (err) {
      if (vs) gl.deleteShader?.(vs);
      if (fs) gl.deleteShader?.(fs);
      if (program && !this.program) gl.deleteProgram?.(program);
      this.release();
      throw err;
    }
  }

  size({ force = false, skipDraw = false } = {}) {
    if (this._disposed) return;
    const ratio = clamp2dDpr();
    this.pixelRatio = ratio;
    const cssW = Number(this.canvas?.clientWidth) || 0;
    const cssH = Number(this.canvas?.clientHeight) || 0;
    const hasSizedBuffer = (this.canvas?.width || 0) >= 32 && (this.canvas?.height || 0) >= 32;
    if ((cssW < 32 || cssH < 32) && hasSizedBuffer) {
      this._viewportDirty = true;
      return;
    }
    if (this.isEffectivePaused() && !force && (this.canvas?.width || 0) > 0 && (this.canvas?.height || 0) > 0) {
      this._viewportDirty = true;
      return;
    }
    const baseW = cssW > 0 ? cssW : (this.canvas?.width || 1);
    const baseH = cssH > 0 ? cssH : (this.canvas?.height || 1);
    const w = cssW > 0 ? Math.max(1, Math.round(baseW * ratio)) : Math.max(1, Math.round(baseW));
    const h = cssH > 0 ? Math.max(1, Math.round(baseH * ratio)) : Math.max(1, Math.round(baseH));
    this._viewportDirty = false;
    const changed = this.canvas.width !== w || this.canvas.height !== h;
    if (changed) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    if (this.gpu) {
      this.gpu.viewport?.(0, 0, w, h);
      if (!skipDraw && changed && this.skeleton && !this.isEffectivePaused()) {
        this.draw();
      }
    }
  }

  expression(name,oneShot=false){if(!this.skeleton?.animations.has(name))return false;if(this.animation!==name||oneShot){this.animation=name;this.animationStart=this.pauseAt ?? performance.now();this.oneShot=oneShot;}return true;}
  mood(mood){const key=this.model?.expressions?.[mood]||this.model?.expressions?.neutral||this.idle;return this.expression(key);}
  level(v){this.speech=Math.max(0,Math.min(1,Number(v)||0));this.lastLevel=performance.now();}

  pause(value = true) {
    const next = Boolean(value);
    this._hostPaused = next;
    if (next) this.level(0);
    this.syncLoopState(performance.now());
  }

  performance() {
    const effectivePaused = this.isEffectivePaused();
    const currentFrames = nonNegInt(this.frames, 0);
    const frameDelta = Math.max(0, currentFrames - this._lastReportedFrames);
    this._lastReportedFrames = currentFrames;
    return {
      fps: effectivePaused ? 0 : finiteNum(this.fps, 0),
      frames: currentFrames,
      frameDelta,
      lastTriangles: nonNegInt(this.lastTriangles, 0),
      drawCalls: nonNegInt(this.lastDrawCalls, 0),
      textures: nonNegInt(this.textures?.size, 0),
      pixelRatio: Math.round(finiteNum(this.pixelRatio, 1) * 1000) / 1000,
      drawingBufferWidth: nonNegInt(this.gpu?.drawingBufferWidth ?? this.canvas?.width, 0),
      drawingBufferHeight: nonNegInt(this.gpu?.drawingBufferHeight ?? this.canvas?.height, 0),
      renderer: String(this.renderer || 'none'),
      isContextLost: Boolean(this.gpu ? this.gpu.isContextLost?.() : false),
      paused: Boolean(effectivePaused)
    };
  }

  tick(now) {
    this.frame = 0;
    if (this.isEffectivePaused() || !this.gpu || !this.skeleton) {
      this.syncLoopState(now);
      return;
    }
    this.frame=requestAnimationFrame(t=>this.tick(t));if(now-this.lastTime<1000/this.maxFPS)return;
    const dt=this.lastTime?Math.min(.1,(now-this.lastTime)/1000):0;this.lastTime=now;this.elapsed+=dt;
    if(now-this.lastLevel>400)this.speech=0;this.smoothSpeech+=(this.speech-this.smoothSpeech)*(1-Math.exp(-dt*18));
    const animation=this.skeleton.animations.get(this.animation),duration=animation?.duration||1;let time=(now-this.animationStart)/1000;
    if(this.oneShot&&time>=duration){this.expression(this.idle);time=0;}else time%=Math.max(duration,.01);
    try{
      this.skeleton.pose(this.animation,time,this.smoothSpeech);this.draw();this.frames++;
      if(!this._fpsWinStart){this._fpsWinStart=now;this._fpsWinFrames=1;}
      else{this._fpsWinFrames++;const span=now-this._fpsWinStart;if(span>=500){this.fps=Math.round((this._fpsWinFrames*1000/span)*10)/10;this._fpsWinStart=now;this._fpsWinFrames=0;}}
    }catch(e){this.stop();this.onStatus('2D 动画中断：'+e.message);}
  }

  draw(){
    const gl=this.gpu;
    gl.viewport?.(0,0,this.canvas.width,this.canvas.height);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.useProgram(this.program);
    const [x0,y0,x1,y1]=this.bounds,w=x1-x0,h=y1-y0,fit=this.model.fit||{},zoom=Math.max(.5,Math.min(2,fit.zoom||1));
    const scale=Math.min(this.canvas.width/(w*1.04),this.canvas.height/(h*1.04))*zoom,centerX=(x0+x1)/2+(fit.x||0)*w,centerY=(y0+y1)/2+(fit.y||0)*h;
    gl.uniform4f(this.uniforms.camera,centerX,centerY,2*scale/this.canvas.width,2*scale/this.canvas.height);
    let triangles = 0;
    let drawCalls = 0;
    for(const source of this.skeleton.meshes()){
      const m=clipMesh(source);if(!m.triangles.length)continue;const n=m.positions.length/2;if(n>65535)throw Error('裁剪后的网格超过限制。');
      const vLen=n*4;if(this._vertBuf.length<vLen)this._vertBuf=new Float32Array(Math.max(vLen,this._vertBuf.length*2));
      const data=this._vertBuf.subarray(0,vLen);
      for(let i=0;i<n;i++){data[i*4]=m.positions[i*2];data[i*4+1]=m.positions[i*2+1];data[i*4+2]=m.uvs[i*2];data[i*4+3]=m.uvs[i*2+1];}
      const tLen=m.triangles.length;if(this._idxBuf.length<tLen)this._idxBuf=new Uint16Array(Math.max(tLen,this._idxBuf.length*2));
      const idx=this._idxBuf.subarray(0,tLen);idx.set(m.triangles);
      this._darkBuf[0]=m.dark[0];this._darkBuf[1]=m.dark[1];this._darkBuf[2]=m.dark[2];
      gl.bindTexture(gl.TEXTURE_2D,this.textures.get(m.region.page.name));gl.uniform4fv(this.uniforms.light,m.color);gl.uniform3fv(this.uniforms.dark,this._darkBuf);
      if(m.blend==='additive')gl.blendFunc(gl.ONE,gl.ONE);else if(m.blend==='multiply')gl.blendFunc(gl.DST_COLOR,gl.ONE_MINUS_SRC_ALPHA);else if(m.blend==='screen')gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_COLOR);else gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.DYNAMIC_DRAW);gl.drawElements(gl.TRIANGLES,tLen,gl.UNSIGNED_SHORT,0);triangles+=tLen/3;
      drawCalls++;
    }
    this.lastTriangles = triangles;
    this.lastDrawCalls = drawCalls;
  }

  stop() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  release(loseCtx = false) {
    const gl = this.gpu;
    if (gl && !gl.isContextLost?.()) {
      gl.bindTexture?.(gl.TEXTURE_2D, null);
      gl.bindBuffer?.(gl.ARRAY_BUFFER, null);
      gl.bindBuffer?.(gl.ELEMENT_ARRAY_BUFFER, null);
      gl.useProgram?.(null);
      for (const tex of this.textures?.values() || []) {
        gl.deleteTexture?.(tex);
      }
      if (this.program) gl.deleteProgram?.(this.program);
      if (this.buffer) gl.deleteBuffer?.(this.buffer);
      if (this.indices) gl.deleteBuffer?.(this.indices);
      if (loseCtx) gl.getExtension?.('WEBGL_lose_context')?.loseContext?.();
    }
    this.textures?.clear?.();
    this.textures = new Map();
    releaseImagesMap(this.images);
    this.images = new Map();
    this.program = null;
    this.buffer = null;
    this.indices = null;
    this.uniforms = null;
    this.gpu = null;
    this.lastDrawCalls = 0;
    this.lastTriangles = 0;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    ++this.ticket;
    this.stop();
    this.paused = true;
    this.fps = 0;
    this.resize?.disconnect?.();
    this.canvas?.removeEventListener?.('webglcontextlost', this.lost);
    this.canvas?.removeEventListener?.('webglcontextrestored', this.restored);
    this.release(true);
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      document.removeEventListener('visibilitychange', this._onVisibility);
    }
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('pagehide', this._onPageHide);
      window.removeEventListener('pageshow', this._onPageShow);
    }
    if (this.canvas) {
      this.canvas.width = 0;
      this.canvas.height = 0;
    }
    this.skeleton = null;
    this.model = null;
    this.base = null;
    this.bounds = null;
  }

  destroy() {
    this.dispose();
  }
}
