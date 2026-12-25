'use strict';
(() => {
  const root = find('#arsenal'), canvas = find('#gun'), image = find('#fallback');
  const picker = find('#weapons'), pattern = find('#pattern'), colors = find('.colors');
  let index=0, tone=4, yaw=-.32, tilt=.19, renderer;
  const hex = n => '#' + n.toString(16).padStart(6,'0');
  const rgb = n => [(n>>16)/255, ((n>>8)&255)/255, (n&255)/255];
  picker.replaceChildren(...weapons.map((item,i) => new Option(item.name,String(i))));
  const swatches = finishes.map(([name,base],i) => {
    const button = document.createElement('button');
    button.type='button';
    button.title=name;
    button.setAttribute('aria-label',name);
    button.style.setProperty('--tone',hex(base));
    button.onclick=() => {tone=i; recolor()};
    colors.append(button);
    return button;
  });
  function recolor() {
    const id=pattern.selectedIndex*16+tone;
    const tier=id<32?0:id<52?1:[54,56,59].includes(id)?3:2;
    const name=find('.finish');
    name.style.setProperty('--tier',['#56a2ff','#b089ff','#ff72ce','#ff554f'][tier]);
    name.textContent=finishes[tone][0]+' / '+pattern.value;
    swatches.forEach((s,i)=>s.setAttribute('aria-pressed',String(i===tone)));
    renderer?.draw();
  }
  function select(i) {
    index=(i+weapons.length)%weapons.length;
    const item=weapons[index];
    picker.selectedIndex=index;
    find('.counter b',root).textContent=pad(index+1);
    find('#kind').textContent=item.kind;
    find('#power').textContent=item.power+(item.count>1?' × '+item.count:'');
    const knife = !item.ammo;
    find('#cap').textContent=knife?'Дальность':'Магазин';
    find('#ammo').textContent=knife?'2,25 м':item.ammo;
    find('#speed').textContent=knife?'Уд. / мин':'Выстр. / мин';
    find('#rate').textContent=item.rate;
    yaw=-.32;
    tilt=.19;
    if (renderer) {
      renderer.load();
      renderer.draw();
    } else {
      image.src='images/weapon-'+index+'.webp';
      image.alt=item.name;
    }
    if (motion.matches) (renderer?canvas:image).animate([
      {opacity:.15,transform:'translateX(16px)'},{opacity:1,transform:'translateX(0)'}
    ],{duration:390,easing:ease});
  }
  picker.onchange=()=>select(picker.selectedIndex);
  pattern.onchange=recolor;
  controls(root, step=>select(index+step));
  swipe(image,step=>select(index+step));
  recolor();

  // Each face contains four signed 16-bit points, its normal and three colour bytes.
  // Geometry is packed separately so the initial view never needs a graphics context.
  function init(gl) {
    const program=gl.createProgram();
    function shader(kind,src){
      const s=gl.createShader(kind);
      gl.shaderSource(s,src); gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program,s);
    }
    shader(gl.VERTEX_SHADER,`
      attribute vec3 position,normal,paint;
      varying vec3 N,C,P;
      varying vec2 U;
      uniform vec3 origin;
      uniform vec2 angle,scale;
      mat2 rotation(float a) {
        float c=cos(a),s=sin(a);
        return mat2(c,s,-s,c);
      }
      vec3 turn(vec3 v) {
        v.yz=rotation(angle.y)*v.yz;
        v.xz=rotation(-angle.x)*v.xz;
        v.xy=rotation(-.135)*v.xy;
        return v;
      }
      void main(){
        P=turn(position-origin);
        gl_Position=vec4(P.xy*scale,-P.z,1.);
        N=turn(normal);
        U=position.xy+position.z*vec2(.44,.26);
        C=paint;
      }
    `);
    shader(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec3 N,C,P;
      varying vec2 U;
      uniform vec3 base,ink,trim;
      uniform float style;
      float hash(vec2 p){
        vec3 v=fract(p.xyx*.1031);
        v+=dot(v,v.yzx+33.33);
        return fract((v.x+v.y)*v.z);
      }
      float noise(vec2 uv){
        vec2 p=floor(uv),f=fract(uv);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+1.),f.x),f.y);
      }
      vec3 finish(vec2 p){
        float t;
        if(style<.5){
          t=fract(p.x*5.-p.y*3.1+.19*floor(p.y*23.));
          if(fract(p.x*7.-p.y*4.)<.057)return trim;
        }else if(style<1.5){
          vec2 q=p*29.,r=vec2(1.73205,1.);
          vec2 a=mod(q,r)-r*.5,b=mod(q-r*.5,r)-r*.5;
          vec2 h=abs(dot(a,a)<dot(b,b)?a:b);
          t=max(h.y,dot(h,vec2(.866,.5)))*2.;
          if(t>.94)return trim;
          t=1.-t*t;
        }else if(style<2.5)t=fract(6.*noise(p*6.)+p.x*3.);
        else t=hash(floor(p*55.))*.45+.55*hash(floor(p*21.));
        return t<.13?trim:(t<.42?ink:base*(.84+.22*t));
      }
      void main(){
        vec3 n=normalize(N),v=normalize(vec3(0.,0.,3.)-P);
        vec3 c=C;
        if (C.x<.008)c=finish(U);
        else if (C.y>.98)c=trim;
        else if (C.y>.76)c=base;
        float diffuse=max(dot(n,normalize(vec3(-.3,.8,.65))),0.);
        float rim=pow(max(0.,1.-abs(dot(n,v))),3.);
        float shine=pow(max(dot(n,normalize(v+vec3(-.4,.65,.45))),0.),14.);
        c=c*(.64+.62*diffuse)+vec3(.68,.88,1.)*(.15*rim+.24*shine+.065*max(n.y,0.));
        gl_FragColor=vec4(c*(.98+.04*hash(floor(U*1470.))),1.);
      }
    `);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enable(gl.DEPTH_TEST);
    const u=name=>gl.getUniformLocation(program,name);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    ['position','normal','paint'].forEach((name,i)=>{
      const a=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);
    });
    let count,span,tall;
    function load() {
      const bytes=Uint8Array.from(atob(window.weaponModels[index]),c=>c.charCodeAt(0));
      const data=new DataView(bytes.buffer),points=new Float32Array(bytes.length/30*6*9);
      const low=[1,1,1], high=[-1,-1,-1];
      let offset=0;
      for(let start=0;start<data.byteLength;start+=30){
        for(const point of [0,1,2,0,2,3]){
          for(let i=0;i<3;i++){
            const v=data.getInt16(start+point*6+i*2,true)/30000;
            points[offset++]=v;
            low[i]=Math.min(v,low[i]);high[i]=Math.max(v,high[i]);
          }
          for(let i=0;i<3;i++)points[offset++]=data.getInt8(start+24+i)/127;
          for(let i=0;i<3;i++)points[offset++]=data.getUint8(start+27+i)/255;
        }
      }
      count=offset/9;
      gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
      gl.uniform3fv(u('origin'),low.map((v,i)=>(high[i]+v)*.5));
      span=high[0]-low[0]; tall=high[1]-low[1];
    }
    function draw(){
      const {width,height}=canvas;
      if(!width || !height)return;
      const fit=Math.min(1.69/span,1.27*height/width/tall);
      gl.viewport(0,0,width,height);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform2f(u('scale'),fit,fit*width/height);
      gl.uniform2f(u('angle'),yaw,tilt);
      gl.uniform1f(u('style'),pattern.selectedIndex);
      ['base','ink','trim'].forEach((key,i)=>gl.uniform3fv(u(key),rgb(finishes[tone][i+1])));
      gl.drawArrays(gl.TRIANGLES,0,count);
    }
    return {load,draw};
  }
  function resize(){
    const size=Math.min(2,devicePixelRatio||1);
    canvas.width=Math.round(canvas.clientWidth*size);
    canvas.height=Math.round(canvas.clientHeight*size);
    renderer?.draw();
  }
  function fallback(){
    renderer=null;
    canvas.hidden=true;
    find('.paint').hidden=find('.hint').hidden=true;
    image.hidden=false;
    tone=4; pattern.selectedIndex=0;recolor(); select(index);
  }
  function start(gl) {
    try {
      renderer=init(gl);
      renderer.load();
      canvas.hidden=false;image.hidden=true;
      find('.paint').hidden=find('.hint').hidden=false;
      resize();
    } catch (error) {
      fallback();
    }
  }
  let drag;
  canvas.onpointerdown=e=>{
    if(!e.isPrimary)return;
    canvas.setPointerCapture(e.pointerId);
    drag={x:e.clientX,y:e.clientY,yaw,tilt};
  };
  canvas.onpointermove=e=>{
    if(!drag || !e.isPrimary)return;
    yaw=drag.yaw+(e.clientX-drag.x)*.013;
    tilt=Math.max(-1.45,Math.min(1.45,drag.tilt+(e.clientY-drag.y)*.01));
    renderer?.draw();
  };
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.ondblclick=()=>{yaw=-.32;tilt=.19;renderer?.draw()};
  canvas.onkeydown=e=>{
    if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(e.key))return;
    e.preventDefault();
    if(e.key==='Home'){yaw=-.32;tilt=.19}
    if(e.key==='ArrowRight')yaw+=.2;
    if(e.key==='ArrowLeft')yaw-=.2;
    if(e.key==='ArrowUp')tilt-=.15;
    if(e.key==='ArrowDown')tilt+=.15;
    renderer?.draw();
  };
  const observer=new IntersectionObserver(entries=>{
    if (!entries[0].isIntersecting)return;
    observer.disconnect();
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
    if(!gl)return;
    const script=document.createElement('script');
    script.src='geometry.js';
    script.onload=()=>start(gl);
    canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
    canvas.addEventListener('webglcontextrestored',()=>start(gl));
    new ResizeObserver(resize).observe(find('#model'));
    document.head.append(script);
  },{rootMargin:'300px'});
  observer.observe(root);
})();
