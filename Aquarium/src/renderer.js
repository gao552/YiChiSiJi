'use strict';
Pond.Renderer=(()=>{
 const {seasons,clamp,mix,randomSeed}=Pond;
 const sun=[[1,.864,.720],[1,.971,.699],[1,.785,.39],[.66,.85,1]];
 const fog=[[.26,.57,.50],[.087,.407,.39],[.14,.36,.28],[.08,.31,.47]];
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
   gl.bindVertexArray(null);return {vao,count:data.i.length,solid:data.solid};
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
     this.meshes=Array.from({length:6},(_,i)=>loadMesh(gl,i));
     this.noise=tex(gl);
     this.garden=new Pond.Shore(gl,link,tex,this.noise);this.rings=new Float32Array(20);
     this.reset=true;this.ready=false;
     gl.useProgram(this.w.p);
     ['shore','randomTex','springWater','summerWater','autumnWater','winterWater'].forEach((k,i)=>gl.uniform1i(this.w[k],i));
     gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
     gl.clearColor(.051,.149,.158,1);
   }
   async init(climate,tall){
     await this.garden.init(climate,tall);
     this.ready=this.garden.ready;
   }
   draw(world,climate) {
     if(!this.ready)return;
     this.garden.update(climate);
     const gl=this.gl,w=this.w;
     const {width,height,time,prefs}=world;
     gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
     gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
     gl.bindVertexArray(null);gl.useProgram(w.p);
     const textures=[this.garden.surface,this.noise,...this.garden.submerged];
     for(let i=0;i<textures.length;i++){gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[i]);}
     gl.uniform4f(w.params,time%24000,climate.target,prefs.light,prefs.water);
     gl.uniform4f(w.scene,world.tall?1:0,width,height,climate.p);
     gl.uniform3fv(w.sunlight,tint(sun,climate.water));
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
     this.drawFish(world.fish,width,height,time,2+climate.water[3],prefs.light,prefs.water,tint(fog,climate.water));
   }
   drawFish(fish,width,height,time,season,light,water,mist){
     const gl=this.gl,p=this.f;
     gl.depthMask(true);gl.enable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
     gl.useProgram(p.p);
     gl.uniform2f(p.viewport,width,height);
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
         gl.uniform4f(p.info,f.type.kind,(f.record.seed%512)*.1,f.bend,1);
         gl.drawElements(gl.TRIANGLES,pass===1?m.count-m.solid:m.solid,gl.UNSIGNED_SHORT,pass===1?m.solid*2:0);
       }
     }
     gl.bindVertexArray(null);gl.depthMask(true);gl.disable(gl.BLEND);
   }
   // One off-screen atlas for the gallery using the same fish and lighting.
   portraits(){
     const gl=this.gl,oldW=this.canvas.width,oldH=this.canvas.height;
     const iw=238,ih=136,cols=4;
     this.canvas.width=iw*cols;this.canvas.height=ih*3;
     gl.viewport(0,0,this.canvas.width,this.canvas.height);
     gl.clearColor(0.,0.,0.,0.);gl.clear(gl.COLOR_BUFFER_BIT);
     this.drawFish(Pond.types.map((type,i)=>({
       type,record:{seed:(i+3)*317},yaw:0,pitch:-.08,x:iw*((i%4)+(i===10?.5:.615)),y:ih*(.51+Math.floor(i/4)),
       z:.87,len:([1,4].includes(type.mesh)?162:type.mesh===5?155:193),phase:1.1,stroke:.27,bend:0
     })),iw*cols,ih*3,0,1,1,.5,[.2,.3,.25]);
     const list=[];
     let cv=document.createElement('canvas');cv.width=iw;cv.height=ih;
     let ctx=cv.getContext('2d',{willReadFrequently:true});
     for(let i=0;i<Pond.types.length;i++){
       ctx.drawImage(this.canvas,iw*(i%4),ih*Math.floor(i/4),iw,ih,0,0,iw,ih);
       let d=ctx.getImageData(0,0,iw,ih),a=d.data;
       for(let j=0;j<a.length;j+=4)if(a[j]+a[j+1]+a[j+2]<14)a[j+3]=0;
       ctx.putImageData(d,0,0);list.push(cv.toDataURL());
     }
     this.canvas.width=oldW;this.canvas.height=oldH;
     return list;
   }
 };
})();
