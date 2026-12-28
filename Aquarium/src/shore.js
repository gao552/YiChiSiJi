'use strict';
Pond.Shore=(()=>{
 class Shore {
   constructor(gl,link,tex,noise){
     this.gl=gl;this.tex=tex;this.noise=noise;
     this.mapProgram=link(gl,Pond.siteVertex,Pond.siteShader);
     this.changeProgram=link(gl,Pond.siteVertex,Pond.growingSeason);
     this.fbo=gl.createFramebuffer();
     this.serial=-1;this.ready=false;this.time=0;
   }
   buffer(w,h,mono=false){
     const gl=this.gl,t=gl.createTexture();
     gl.bindTexture(gl.TEXTURE_2D,t);
     gl.texStorage2D(gl.TEXTURE_2D,1,mono?gl.R8:gl.RGBA8,w,h);
     for(const filter of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.LINEAR);
     for(const wrap of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,wrap,gl.CLAMP_TO_EDGE);
     return t;
   }
   async load(k){
     const img=new Image();
     img.src=window.embeddedScenes?.[k]||Pond.painting.src(k);
     await img.decode();
     if(img.naturalWidth!==Pond.painting.width||img.naturalHeight!==Pond.painting.height){
       throw Error('四季原画尺寸不匹配 · '+k);
     }
     return this.tex(this.gl,img);
   }
   pass(program,output,inputs){
     const g=this.gl;
     g.bindFramebuffer(g.FRAMEBUFFER,this.fbo);
     g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,output,0);
     g.viewport(0,0,this.w,this.h);
     // Retain a thin overlap on either side of the painted wave. The deep
     // basin always comes from the same stone and sand beneath all four skies.
     g.enable(g.SCISSOR_TEST);g.scissor(0,0,this.w,Pond.painting.line+23);
     g.disable(g.DEPTH_TEST);g.disable(g.BLEND);
     g.bindVertexArray(null);g.useProgram(program.p);
     let i=0;
     for(const [name,tex] of Object.entries(inputs)){
       g.activeTexture(g.TEXTURE0+i);g.bindTexture(g.TEXTURE_2D,tex);
       g.uniform1i(program[name],i++);
     }
     g.drawArrays(g.TRIANGLES,0,3);
     g.disable(g.SCISSOR_TEST);
   }
   init(climate){
     return this.loading??=this.prepare(climate);
   }
   async prepare(climate){
     const g=this.gl;
     this.plates=await Promise.all(Pond.seasons.map(s=>this.load(s)));
     const {width:w,height:h,line}=Pond.painting;this.w=w;this.h=h;
     this.pool=this.plates[1];
     this.sites=this.buffer(w,h);
     this.working=this.buffer(w,h);this.spare=this.buffer(w,h);
     this.impact=this.buffer(climate.mapWidth,climate.mapHeight,true);
     this.pass(this.mapProgram,this.sites,{frost:this.plates[3],garden:this.pool,springInk:this.plates[0],autumnInk:this.plates[2],randomTex:this.noise});
     const raw=new Uint8Array(w*line*4);
     g.readPixels(0,0,w,line,g.RGBA,g.UNSIGNED_BYTE,raw);g.bindFramebuffer(g.FRAMEBUFFER,null);
     climate.connectSites(raw,w,line);
     this.surface=this.plates[climate.target];this.serial=climate.serial;
     this.ready=true;
   }
   update(climate){
     const g=this.gl;
     if(climate.serial!==this.serial){
       // Freeze only the pigment when the viewer changes their mind mid-season.
       // No older season can restart, and existing flakes remain in flight.
       this.base=this.surface;
       if(this.base===this.working)[this.working,this.spare]=[this.spare,this.working];
       this.serial=climate.serial;this.time=-10;
     }
     if(!climate.changing){
       this.surface=this.plates[climate.target];return;
     }
     if(climate.t-this.time<1/24-.0005)return;
     this.time=climate.t;
     g.activeTexture(g.TEXTURE4);g.bindTexture(g.TEXTURE_2D,this.impact);
     g.texSubImage2D(g.TEXTURE_2D,0,0,0,climate.mapWidth,climate.mapHeight,g.RED,g.UNSIGNED_BYTE,climate.map);
     const prog=this.changeProgram;
     g.useProgram(prog.p);
     g.uniform4f(prog.path,climate.p,climate.startSnow,climate.snow,climate.target);
     g.uniform2f(prog.wind,climate.t,climate.cloud);
     this.pass(prog,this.working,{fromScene:this.base,toScene:this.plates[climate.target],
        sites:this.sites,impacts:this.impact,randomTex:this.noise});
     this.surface=this.working;
     g.bindFramebuffer(g.FRAMEBUFFER,null);
   }
 }
 return Shore;
})();
