'use strict';
Pond.Renderer=(()=>{
 const {randomSeed}=Pond;
 const sun=[[1,.943,.809],[1,.923,.686],[1,.814,.48],[.80,.91,1]];
 const fog=[[.54,.718,.545],[.45,.657,.539],[.615,.653,.485],[.375,.60,.673]];
 const tint=(set,weights)=>[0,1,2].map(i=>weights.reduce((v,w,k)=>v+w*set[k][i],0));
 function link(gl,v,f) {
   const p=gl.createProgram();
   for(const [type,src] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
     let sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);
     if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh));
     gl.attachShader(p,sh);gl.deleteShader(sh);
   }
   gl.linkProgram(p); if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   const result={p};
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
     const name=gl.getActiveUniform(p,i).name;
     result[name.replace('[0]','')]=gl.getUniformLocation(p,name);
   }
   return result;
 }
 function loadMesh(gl,family){
   const data=Pond.mesh(family),vao=gl.createVertexArray();gl.bindVertexArray(vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,data.v,gl.STATIC_DRAW);
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.i,gl.STATIC_DRAW);
   let off=0;
   [3,3,2,3].forEach((size,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,44,off);off+=size*4;});
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,Pond.ink.coordinates(family,data),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(4);gl.vertexAttribPointer(4,3,gl.FLOAT,false,12,0);
   let x0=1,x1=-1,y0=1,y1=-1;
   for(let i=0;i<data.v.length;i+=11){
     const x=data.v[i],y=data.v[i+1];
     x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
   }
   gl.bindVertexArray(null);
   return {vao,count:data.i.length,solid:data.solid,cx:(x0+x1)*.5,cy:(y0+y1)*.5,width:x1-x0,height:y1-y0};
 }
 function tex(gl,img) {
   const texture=gl.createTexture();
   gl.bindTexture(gl.TEXTURE_2D,texture);
   if(img){
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
     gl.generateMipmap(gl.TEXTURE_2D);
   }else{
     const data=new Uint8Array(256*256*2),rand=randomSeed(77);
     for(let i=0;i<data.length;i++)data[i]=rand()*256;
     gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,256,256,0,gl.RG,gl.UNSIGNED_BYTE,data);
   }
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,img?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,img?gl.CLAMP_TO_EDGE:gl.REPEAT);
   return texture;
 }
 return class Renderer{
   constructor(canvas){
     this.canvas=canvas;
     const gl=this.gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'low-power',depth:true,preserveDrawingBuffer:false});
     if(!gl)throw Error('当前未能创建 WebGL 2 画面，请开启硬件加速后重新打开。');
     this.w=link(gl,Pond.vertexWater,Pond.fragmentWater);
     this.f=link(gl,Pond.vertexFish,Pond.fragmentFish);
     this.meshes=Array.from({length:1+Math.max(...Pond.types.map(t=>t.mesh))},(_,i)=>loadMesh(gl,i));
     this.cards=new Map();this.heroes=new Map();
     this.noise=tex(gl);
     this.garden=new Pond.Shore(gl,link,tex,this.noise);this.rings=new Float32Array(20);
     this.reset=true;this.ready=false;
     gl.useProgram(this.w.p);
     ['shore','randomTex','pool'].forEach((k,i)=>gl.uniform1i(this.w[k],i));
     gl.useProgram(this.f.p);
     gl.uniform1i(this.f.pearlMap,0);gl.uniform1i(this.f.studies,1);gl.uniform1i(this.f.terrapin,2);
     gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
     gl.clearColor(.051,.149,.158,1);
   }
   async init(climate){
     this.ink??=Promise.all(['pearl','studies','terrapin'].map(async k=>{
       const img=new Image();
       img.src=window.embeddedScenes?.[k]||Pond.painting.src(k);
       await img.decode();
       return tex(this.gl,img);
     }));
     [this.skin]=await Promise.all([this.ink,this.garden.init(climate)]);
     this.ready=this.garden.ready;
   }
   draw(world,climate) {
     if(!this.ready)return;
     this.garden.update(climate);
     const gl=this.gl,w=this.w;
     const {width,height,time,prefs,view}=world;
     gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
     gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
     gl.bindVertexArray(null);gl.useProgram(w.p);
     const textures=[this.garden.surface,this.noise,this.garden.pool];
     for(let i=0;i<textures.length;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);}
     gl.uniform4f(w.params,time%24000,climate.target,prefs.light,prefs.water);
     gl.uniform3f(w.frame,view.span,view.bend,view.top);
     gl.uniform2f(w.scene,width/height,climate.p);
     gl.uniform3fv(w.sunlight,tint(sun,climate.water));
     gl.uniform1f(w.sharpness,prefs.sharpness);
     gl.uniform3fv(w.skyLight,tint(sun,climate.air));
     gl.uniform4fv(w.waterStart,climate.startWater);
     gl.uniform4fv(w.waterGoal,[0,1,2,3].map(i=>+(i===climate.target)));
     gl.uniform4f(w.weather,climate.cloud,climate.temp,climate.thaw,climate.rain);
     let count=0;for(let i=world.rings.length-1;i>=0&&count<5;i--){
       let r=world.rings[i];if(r.flat)continue;
       this.rings.set([r.x/width,r.y/height,r.t,r.force],4*count++);
     }
     gl.uniform1i(w.hits,count);
     if(count>0) gl.uniform4fv(w.ripples,this.rings);
     gl.drawArrays(gl.TRIANGLES,0,3);
     this.drawFish(world.fish,width,height,time,2+climate.water[3],prefs.light,prefs.water,tint(fog,climate.water),view);
   }
   drawFish(fish,width,height,time,season,light,water,mist,view){
     const gl=this.gl,p=this.f;
     gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
     gl.useProgram(p.p);
     for(let i=0;i<this.skin.length;i++){
       gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.skin[i]);
     }
     gl.uniform2f(p.viewport,width,height);
     gl.uniform3f(p.frame,view?.span??1,view?.bend??0,view?.top??0);
     gl.uniform4f(p.params,time%24000,season,light,water);gl.uniform3fv(p.fog,mist);
     gl.disable(gl.BLEND);
     const sorted=fish.slice().sort((a,b)=>a.z-b.z);
     for(let pass=-1;pass<2;pass++){
       gl.uniform1f(p.outline,pass<0?1:0);
       if(pass===0)gl.disable(gl.BLEND);else gl.enable(gl.BLEND);
       gl.depthMask(pass===0);
       for(const f of sorted){
         let m=this.meshes[f.type.mesh];
         if(pass===1 && m.solid===m.count)continue;
         gl.bindVertexArray(m.vao);
         gl.uniform4f(p.body,f.x,f.y,f.z,f.len);
         gl.uniform4f(p.motion,f.yaw,f.pitch,f.phase,f.stroke);
         gl.uniform4f(p.info,f.type.kind,f.genes.ink,f.bend,1);
         gl.uniform4f(p.genes,f.genes.tone,f.genes.pattern,f.genes.luster,f.displayGrowth??f.growth);
         gl.drawElements(gl.TRIANGLES,pass===1?m.count-m.solid:m.solid,gl.UNSIGNED_SHORT,pass===1?m.solid*2:0);
       }
     }
     gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);
   }
   // Draw the actual individuals on a transparent framebuffer. The wallpaper
   // canvas never changes size when a visitor opens the market or a profile.
   portraits(entries,large=false){
     if(!entries.length)return [];
     const cache=large?this.heroes:this.cards;
     const list=entries.map(({record,growth=1})=>{
       const age=Math.round(growth*20)/20;
       return {record,age,key:[record.kind,record.seed,age].join('.')};
     });
     const pending=list.filter(item=>!cache.has(item.key));
     if(pending.length){
       const gl=this.gl,iw=large?704:304,ih=large?416:180;
       const cols=Math.min(6,pending.length),rows=Math.ceil(pending.length/cols);
       const w=cols*iw,h=rows*ih;
       const fb=gl.createFramebuffer(),color=gl.createRenderbuffer(),depth=gl.createRenderbuffer();
       gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
       gl.bindRenderbuffer(gl.RENDERBUFFER,color);
       gl.renderbufferStorage(gl.RENDERBUFFER,gl.RGBA8,w,h);
       gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.RENDERBUFFER,color);
       gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
       gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,w,h);
       gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
       if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('无法绘制鱼谱');
       gl.viewport(0,0,w,h);gl.clearColor(0.,0.,0.,0.);gl.clear(gl.COLOR_BUFFER_BIT);
       const pixels=new Uint8Array(w*h*4);
       try{
         const group=pending.map(({record,age},i)=>{
           const type=Pond.types[record.kind],m=this.meshes[type.mesh];
           const scale=large?.71+.29*age:.91+.09*age;
           const len=Math.min(iw*.91/m.width,ih*.91/m.height)*scale;
           return {type,record,genes:Pond.traits(record),yaw:0,pitch:0,x:iw*((i%cols)+.5)-m.cx*len,
             y:ih*(.5+Math.floor(i/cols))+m.cy*len,z:.954,len,phase:1.26,stroke:.25,bend:0,growth:age};
         });
         gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
         this.drawFish(group,w,h,0,1,.9,.5,[.2,.3,.25]);
         gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
       }finally{
         gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindRenderbuffer(gl.RENDERBUFFER,null);
         gl.deleteFramebuffer(fb);gl.deleteRenderbuffer(color);gl.deleteRenderbuffer(depth);
         gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
         gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
       }
       const cv=document.createElement('canvas');cv.width=iw;cv.height=ih;
       const ctx=cv.getContext('2d',{willReadFrequently:true}),image=ctx.createImageData(iw,ih),dst=image.data;
       pending.forEach(({key},i)=>{
         const ox=iw*(i%cols),oy=h-1-ih*Math.floor(i/cols);
         for(let y=0;y<ih;y++){
           let k=4*(w*(oy-y)+ox);
           for(let j=4*iw*y,end=j+4*iw;j<end;j+=4,k+=4){
             const alpha=pixels[k+3],inv=alpha?255/alpha:0;
             dst[j]=pixels[k]*inv;dst[j+1]=pixels[k+1]*inv;dst[j+2]=pixels[k+2]*inv;dst[j+3]=alpha;
           }
         }
         ctx.putImageData(image,0,0);cache.set(key,cv.toDataURL());
       });
     }
     const result=list.map(({key})=>cache.get(key));
     while(cache.size>(large?5:104))cache.delete(cache.keys().next().value);
     return result;
   }
 };
})();
