window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var ri=Object.create;var Be=Object.defineProperty;var oi=Object.getOwnPropertyDescriptor;var si=Object.getOwnPropertyNames;var ai=Object.getPrototypeOf,li=Object.prototype.hasOwnProperty;var be=(i=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(i,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):i)(function(i){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+i+'" is not supported')});var ce=(i,e)=>()=>(e||i((e={exports:{}}).exports,e),e.exports),di=(i,e)=>{for(var r in e)Be(i,r,{get:e[r],enumerable:!0})},gt=(i,e,r,n)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of si(e))!li.call(i,o)&&o!==r&&Be(i,o,{get:()=>e[o],enumerable:!(n=oi(e,o))||n.enumerable});return i};var fe=(i,e,r)=>(r=i!=null?ri(ai(i)):{},gt(e||!i||!i.__esModule?Be(r,"default",{value:i,enumerable:!0}):r,i)),ci=i=>gt(Be({},"__esModule",{value:!0}),i);var Nt=ce((sr,At)=>{var Lt={validateDimension:function(i){if(i<=0||i!==(i|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(i){if(i<0||i!==(i|0))throw"YUV plane offsets must be a non-negative integer"},format:function(i){var e=i.width,r=i.height,n=i.chromaWidth||e,o=i.chromaHeight||r,t=i.cropLeft||0,a=i.cropTop||0,f=i.cropWidth||e-t,c=i.cropHeight||r-a,d=i.displayWidth||f,l=i.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(n),this.validateDimension(o),this.validateOffset(t),this.validateOffset(a),this.validateDimension(f),this.validateDimension(c),this.validateDimension(d),this.validateDimension(l),{width:e,height:r,chromaWidth:n,chromaHeight:o,cropLeft:t,cropTop:a,cropWidth:f,cropHeight:c,displayWidth:d,displayHeight:l}},suitableStride:function(i){Lt.validateDimension(i);var e=4,r=i%e;return r==0?i:i+(e-r)},allocPlane:function(i,e,r,n,o){var t,a;if(this.validateDimension(i),this.validateDimension(e),o=o||0,n=n||this.suitableStride(i),this.validateDimension(n),n<i)throw"Invalid input stride for YUV plane; must be larger than width";if(t=n*e,r){if(r.length-o<t)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";a=r.slice(o,o+t)}else a=new Uint8Array(t),n=n||this.suitableStride(i);return{bytes:a,stride:n}},lumaPlane:function(i,e,r,n){return this.allocPlane(i.width,i.height,e,r,n)},chromaPlane:function(i,e,r,n){return this.allocPlane(i.chromaWidth,i.chromaHeight,e,r,n)},frame:function(i,e,r,n){return e=e||this.lumaPlane(i),r=r||this.chromaPlane(i),n=n||this.chromaPlane(i),{format:i,y:e,u:r,v:n}},copyPlane:function(i){return{bytes:i.bytes.slice(),stride:i.stride}},copyFrame:function(i){return{format:i.format,y:this.copyPlane(i.y),u:this.copyPlane(i.u),v:this.copyPlane(i.v)}},transferables:function(i){return[i.y.bytes.buffer,i.u.bytes.buffer,i.v.bytes.buffer]}};At.exports=Lt});var je=ce((ar,Dt)=>{(function(){"use strict";function i(e,r){throw new Error("abstract")}i.prototype.drawFrame=function(e){throw new Error("abstract")},i.prototype.clear=function(){throw new Error("abstract")},Dt.exports=i})()});var Bt=ce((lr,It)=>{(function(){"use strict";function i(e){for(var r=0,n=e>>1;n!=0;)n=n>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}It.exports=i})()});var Ut=ce((dr,Mt)=>{(function(){"use strict";var i=Bt();function e(r,n){var o=r.format.width|0,t=r.format.height|0,a=i(r.format.width/r.format.chromaWidth)|0,f=i(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,d=r.u.bytes,l=r.v.bytes,h=r.y.stride|0,g=r.u.stride|0,u=r.v.stride|0,m=o<<2,x=0,_=0,p=0,w=0,y=0,T=0,S=0,L=0,N=0,A=0,b=0,P=0,v=0,X=0,U=0,M=0,Y=0,j=0;if(a==1&&f==1)for(S=0,L=m,j=0,M=0;M<t;M+=2){for(_=M*h|0,p=_+h|0,w=j*g|0,y=j*u|0,U=0;U<o;U+=2)N=d[w++]|0,A=l[y++]|0,P=(409*A|0)-57088|0,v=(100*N|0)+(208*A|0)-34816|0,X=(516*N|0)-70912|0,b=298*c[_++]|0,n[S]=b+P>>8,n[S+1]=b-v>>8,n[S+2]=b+X>>8,S+=4,b=298*c[_++]|0,n[S]=b+P>>8,n[S+1]=b-v>>8,n[S+2]=b+X>>8,S+=4,b=298*c[p++]|0,n[L]=b+P>>8,n[L+1]=b-v>>8,n[L+2]=b+X>>8,L+=4,b=298*c[p++]|0,n[L]=b+P>>8,n[L+1]=b-v>>8,n[L+2]=b+X>>8,L+=4;S+=m,L+=m,j++}else for(T=0,M=0;M<t;M++)for(Y=0,j=M>>f,x=M*h|0,w=j*g|0,y=j*u|0,U=0;U<o;U++)Y=U>>a,N=d[w+Y]|0,A=l[y+Y]|0,P=(409*A|0)-57088|0,v=(100*N|0)+(208*A|0)-34816|0,X=(516*N|0)-70912|0,b=298*c[x++]|0,n[T]=b+P>>8,n[T+1]=b-v>>8,n[T+2]=b+X>>8,T+=4}Mt.exports={convertYCbCr:e}})()});var Gt=ce((cr,Rt)=>{(function(){"use strict";var i=je(),e=Ut();function r(n){var o=this,t=n.getContext("2d"),a=null,f=null,c=null;function d(h,g){a=t.createImageData(h,g);for(var u=a.data,m=h*g*4,x=0;x<m;x+=4)u[x+3]=255}function l(h,g){f=document.createElement("canvas"),f.width=h,f.height=g,c=f.getContext("2d")}return o.drawFrame=function(g){var u=g.format;(n.width!==u.displayWidth||n.height!==u.displayHeight)&&(n.width=u.displayWidth,n.height=u.displayHeight),(a===null||a.width!=u.width||a.height!=u.height)&&d(u.width,u.height),e.convertYCbCr(g,a.data);var m=u.cropWidth!=u.displayWidth||u.cropHeight!=u.displayHeight,x;m?(f||l(u.cropWidth,u.cropHeight),x=c):x=t,x.putImageData(a,-u.cropLeft,-u.cropTop,u.cropLeft,u.cropTop,u.cropWidth,u.cropHeight),m&&t.drawImage(f,0,0,u.displayWidth,u.displayHeight)},o.clear=function(){t.clearRect(0,0,n.width,n.height)},o}r.prototype=Object.create(i.prototype),Rt.exports=r})()});var Ht=ce((ur,Ft)=>{Ft.exports={vertex:`precision mediump float;

attribute vec2 aPosition;
attribute vec2 aLumaPosition;
attribute vec2 aChromaPosition;
varying vec2 vLumaPosition;
varying vec2 vChromaPosition;
void main() {
    gl_Position = vec4(aPosition, 0, 1);
    vLumaPosition = aLumaPosition;
    vChromaPosition = aChromaPosition;
}
`,fragment:`// inspired by https://github.com/mbebenita/Broadway/blob/master/Player/canvas.js

precision mediump float;

uniform sampler2D uTextureY;
uniform sampler2D uTextureCb;
uniform sampler2D uTextureCr;
varying vec2 vLumaPosition;
varying vec2 vChromaPosition;
void main() {
   // Y, Cb, and Cr planes are uploaded as ALPHA textures.
   float fY = texture2D(uTextureY, vLumaPosition).w;
   float fCb = texture2D(uTextureCb, vChromaPosition).w;
   float fCr = texture2D(uTextureCr, vChromaPosition).w;

   // Premultipy the Y...
   float fYmul = fY * 1.1643828125;

   // And convert that to RGB!
   gl_FragColor = vec4(
     fYmul + 1.59602734375 * fCr - 0.87078515625,
     fYmul - 0.39176171875 * fCb - 0.81296875 * fCr + 0.52959375,
     fYmul + 2.017234375   * fCb - 1.081390625,
     1
   );
}
`,vertexStripe:`precision mediump float;

attribute vec2 aPosition;
attribute vec2 aTexturePosition;
varying vec2 vTexturePosition;

void main() {
    gl_Position = vec4(aPosition, 0, 1);
    vTexturePosition = aTexturePosition;
}
`,fragmentStripe:`// extra 'stripe' texture fiddling to work around IE 11's poor performance on gl.LUMINANCE and gl.ALPHA textures

precision mediump float;

uniform sampler2D uStripe;
uniform sampler2D uTexture;
varying vec2 vTexturePosition;
void main() {
   // Y, Cb, and Cr planes are mapped into a pseudo-RGBA texture
   // so we can upload them without expanding the bytes on IE 11
   // which doesn't allow LUMINANCE or ALPHA textures
   // The stripe textures mark which channel to keep for each pixel.
   // Each texture extraction will contain the relevant value in one
   // channel only.

   float fLuminance = dot(
      texture2D(uStripe, vTexturePosition),
      texture2D(uTexture, vTexturePosition)
   );

   gl_FragColor = vec4(0, 0, 0, fLuminance);
}
`}});var Ot=ce((pr,Wt)=>{(function(){"use strict";var i=je(),e=Ht();function r(n){var o=this,t=r.contextForCanvas(n),a=!1;if(t===null)throw new Error("WebGL unavailable");function f(){if(a&&(h=t.getError(),h!==0))throw new Error("GL error "+h)}function c(C,D){var B=t.createShader(C);if(t.shaderSource(B,D),t.compileShader(B),!t.getShaderParameter(B,t.COMPILE_STATUS)){var G=t.getShaderInfoLog(B);throw t.deleteShader(B),new Error("GL shader compilation for "+C+" failed: "+G)}return B}var d,l,h,g=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),u={},m={},x={},_,p,w,y,T,S,L,N,A,b,P;function v(C,D){return(!u[C]||D)&&(u[C]=t.createTexture()),u[C]}function X(C,D,B,G,z){var q=!u[C]||D,Q=v(C,D);if(t.activeTexture(t.TEXTURE0),r.stripe){var s=!u[C+"_temp"]||D,k=v(C+"_temp",D);t.bindTexture(t.TEXTURE_2D,k),s?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B/4,G,0,t.RGBA,t.UNSIGNED_BYTE,z)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B/4,G,t.RGBA,t.UNSIGNED_BYTE,z);var H=u[C+"_stripe"],W=!H||D;W&&(H=v(C+"_stripe",D)),t.bindTexture(t.TEXTURE_2D,H),W&&(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,1,0,t.RGBA,t.UNSIGNED_BYTE,Y(B,1)))}else t.bindTexture(t.TEXTURE_2D,Q),q?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.ALPHA,B,G,0,t.ALPHA,t.UNSIGNED_BYTE,z)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B,G,t.ALPHA,t.UNSIGNED_BYTE,z)}function U(C,D,B,G){var z=u[C];t.useProgram(l);var q=m[C];(!q||D)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,z),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,G,0,t.RGBA,t.UNSIGNED_BYTE,null),q=m[C]=t.createFramebuffer()),t.bindFramebuffer(t.FRAMEBUFFER,q),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,z,0);var Q=u[C+"_temp"];t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,Q),t.uniform1i(L,1);var s=u[C+"_stripe"];t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,s),t.uniform1i(S,2),t.bindBuffer(t.ARRAY_BUFFER,_),t.enableVertexAttribArray(p),t.vertexAttribPointer(p,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,y),t.enableVertexAttribArray(T),t.vertexAttribPointer(T,2,t.FLOAT,!1,0,0),t.viewport(0,0,B,G),t.drawArrays(t.TRIANGLES,0,g.length/2),t.bindFramebuffer(t.FRAMEBUFFER,null)}function M(C,D,B){t.activeTexture(D),t.bindTexture(t.TEXTURE_2D,u[C]),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.uniform1i(t.getUniformLocation(d,C),B)}function Y(C){if(x[C])return x[C];for(var D=C,B=new Uint32Array(D),G=0;G<D;G+=4)B[G]=255,B[G+1]=65280,B[G+2]=16711680,B[G+3]=4278190080;return x[C]=new Uint8Array(B.buffer)}function j(C,D){var B=c(t.VERTEX_SHADER,C),G=c(t.FRAGMENT_SHADER,D),z=t.createProgram();if(t.attachShader(z,B),t.attachShader(z,G),t.linkProgram(z),!t.getProgramParameter(z,t.LINK_STATUS)){var q=t.getProgramInfoLog(z);throw t.deleteProgram(z),new Error("GL program linking failed: "+q)}return z}function $(){if(r.stripe){l=j(e.vertexStripe,e.fragmentStripe),w=t.getAttribLocation(l,"aPosition"),y=t.createBuffer();var C=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);t.bindBuffer(t.ARRAY_BUFFER,y),t.bufferData(t.ARRAY_BUFFER,C,t.STATIC_DRAW),T=t.getAttribLocation(l,"aTexturePosition"),S=t.getUniformLocation(l,"uStripe"),L=t.getUniformLocation(l,"uTexture")}d=j(e.vertex,e.fragment),_=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,_),t.bufferData(t.ARRAY_BUFFER,g,t.STATIC_DRAW),p=t.getAttribLocation(d,"aPosition"),N=t.createBuffer(),A=t.getAttribLocation(d,"aLumaPosition"),b=t.createBuffer(),P=t.getAttribLocation(d,"aChromaPosition")}return o.drawFrame=function(C){var D=C.format,B=!d||n.width!==D.displayWidth||n.height!==D.displayHeight;if(B&&(n.width=D.displayWidth,n.height=D.displayHeight,o.clear()),d||$(),B){var G=function(z,q,Q){var s=D.cropLeft/Q,k=(D.cropLeft+D.cropWidth)/Q,H=(D.cropTop+D.cropHeight)/D.height,W=D.cropTop/D.height,O=new Float32Array([s,H,k,H,s,W,s,W,k,H,k,W]);t.bindBuffer(t.ARRAY_BUFFER,z),t.bufferData(t.ARRAY_BUFFER,O,t.STATIC_DRAW)};G(N,A,C.y.stride),G(b,P,C.u.stride*D.width/D.chromaWidth)}X("uTextureY",B,C.y.stride,D.height,C.y.bytes),X("uTextureCb",B,C.u.stride,D.chromaHeight,C.u.bytes),X("uTextureCr",B,C.v.stride,D.chromaHeight,C.v.bytes),r.stripe&&(U("uTextureY",B,C.y.stride,D.height),U("uTextureCb",B,C.u.stride,D.chromaHeight),U("uTextureCr",B,C.v.stride,D.chromaHeight)),t.useProgram(d),t.viewport(0,0,n.width,n.height),M("uTextureY",t.TEXTURE0,0),M("uTextureCb",t.TEXTURE1,1),M("uTextureCr",t.TEXTURE2,2),t.bindBuffer(t.ARRAY_BUFFER,_),t.enableVertexAttribArray(p),t.vertexAttribPointer(p,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,N),t.enableVertexAttribArray(A),t.vertexAttribPointer(A,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,b),t.enableVertexAttribArray(P),t.vertexAttribPointer(P,2,t.FLOAT,!1,0,0),t.drawArrays(t.TRIANGLES,0,g.length/2)},o.clear=function(){t.viewport(0,0,n.width,n.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(n){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return n.getContext("webgl",o)||n.getContext("experimental-webgl",o)},r.isAvailable=function(){var n=document.createElement("canvas"),o;n.width=1,n.height=1;try{o=r.contextForCanvas(n)}catch{return!1}if(o){var t=o.TEXTURE0,a=4,f=4,c=o.createTexture(),d=new Uint8Array(a*f),l=r.stripe?a/4:a,h=r.stripe?o.RGBA:o.ALPHA,g=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(t),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,g),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,g),o.texImage2D(o.TEXTURE_2D,0,h,l,f,0,h,o.UNSIGNED_BYTE,d);var u=o.getError();return!u}else return!1},r.prototype=Object.create(i.prototype),Wt.exports=r})()});var Xt=ce((fr,zt)=>{(function(){"use strict";var i=je(),e=Gt(),r=Ot(),n={FrameSink:i,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,t){t=t||{};var a="webGL"in t?t.webGL:r.isAvailable();return a?new r(o,t):new e(o,t)}};zt.exports=n})()});var Ji={};di(Ji,{apply:()=>ni,default:()=>Qi,installDshGoModelFilter:()=>ft,name:()=>ti});var de=fe(be("react"),1);var E=fe(be("react"),1);var ui=`
.dshgb-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  font-size: 13px;
  line-height: 1.45;
  box-sizing: border-box;
}
.dshgb-panel *,
.dshgb-panel *::before,
.dshgb-panel *::after,
.dshgb-settings *,
.dshgb-settings *::before,
.dshgb-settings *::after {
  box-sizing: border-box;
}

.dshgb-topbar {
  height: 40px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}

.dshgb-status-pill {
  display: inline-flex;
  align-items: center;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  white-space: nowrap;
  flex-shrink: 0;
}
.dshgb-status-pill.ready {
  background: rgba(16, 163, 127, 0.12);
  color: #0e8a6c;
}
.dshgb-status-pill.connecting {
  background: rgba(65, 118, 230, 0.12);
  color: var(--dsw-alias-state-business-primary, #4176e6);
}
.dshgb-status-pill.idle {
  background: var(--dsw-alias-bg-layer-1, #f3f4f6);
  color: var(--dsw-alias-label-tertiary, #61666b);
}

.dshgb-quality-select {
  height: 26px;
  padding: 0 6px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
}

.dshgb-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 7px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 120ms ease, color 120ms ease;
}
.dshgb-ghost-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dshgb-ghost-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.dshgb-ghost-btn.active {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 11%, transparent);
  color: var(--dsw-alias-state-business-primary, #4176e6);
}

.dshgb-popover {
  position: absolute;
  top: 44px;
  left: 10px;
  z-index: 50;
  width: 240px;
  max-width: calc(100% - 20px);
  padding: 6px;
  border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.14));
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dshgb-menu-section {
  padding: 4px 8px 3px;
  font-size: 11px;
  font-weight: 500;
  color: var(--dsw-alias-label-caption, #81858c);
}
.dshgb-menu-divider {
  height: 1px;
  margin: 4px 6px;
  background: var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}
.dshgb-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
}
.dshgb-menu-item:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}

.dshgb-stage-wrap {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  padding: 10px 12px 6px;
  display: flex;
  flex-direction: column;
}
.dshgb-screen-stage {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  width: 100%;
  border-radius: 14px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #0d0f14;
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.dshgb-screen-stage.takeover {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 1.5px var(--dsw-alias-state-business-primary, #4176e6);
}

.dshgb-display-capsule {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 12;
  display: inline-flex;
  padding: 2px;
  border-radius: 999px;
  background: rgba(15, 17, 21, 0.68);
  backdrop-filter: blur(8px);
  gap: 2px;
}
.dshgb-capsule-btn {
  height: 22px;
  padding: 0 9px;
  border: none;
  border-radius: 999px;
  background: transparent;
  color: rgba(255, 255, 255, 0.78);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}
.dshgb-capsule-btn.active {
  background: #ffffff;
  color: #0f1115;
  font-weight: 500;
}

.dshgb-help-dot {
  position: absolute;
  bottom: 10px;
  right: 10px;
  z-index: 10;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(15, 17, 21, 0.56);
  color: #f5f7fa;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  opacity: 0;
  transition: opacity 150ms ease;
}
.dshgb-screen-stage:hover .dshgb-help-dot {
  opacity: 1;
}

.dshgb-stage-overlay {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 15;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 7px 10px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.14));
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #0f1115);
}

.dshgb-bottombar {
  height: 36px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 0 10px;
  border-top: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
}
.dshgb-bottom-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.dshgb-bottom-btn:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
  color: var(--dsw-alias-label-primary, #0f1115);
}

/* Onboarding Wizard */
.dshgb-onboarding {
  flex: 1 1 auto;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 8px 2px 12px;
}
.dshgb-onboarding-header {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dshgb-onboarding-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dshgb-onboarding-sub {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, #61666b);
}
.dshgb-error-banner {
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: rgba(236, 19, 19, 0.08);
  color: var(--dsw-alias-state-error-primary, #ec1313);
  font-size: 12px;
}
.dshgb-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1, #f9fafb);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}
.dshgb-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dshgb-card-title {
  font-size: 13.5px;
  font-weight: 600;
}
.dshgb-badge-rec {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 12%, transparent);
  color: var(--dsw-alias-state-business-primary, #4176e6);
}
.dshgb-card-desc {
  margin: 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #4f5562);
}
.dshgb-checkbox-row {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #4f5562);
  cursor: pointer;
}
.dshgb-diag-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dshgb-diag-box {
  padding: 8px 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-bg-layer-1, #f5f6f7);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08));
  font-size: 11.5px;
  color: var(--dsw-alias-label-tertiary, #61666b);
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* Shared controls */
.dshgb-input {
  width: 100%;
  min-width: 0;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm, 8px);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12.5px;
  outline: none;
}
.dshgb-input:focus {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
}
.dshgb-btn-primary {
  height: 32px;
  padding: 0 12px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: var(--dsw-alias-state-business-primary, #4176e6);
  color: #ffffff;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}
.dshgb-btn-primary:disabled {
  opacity: 0.45;
  cursor: default;
}
.dshgb-btn-outline {
  height: 32px;
  padding: 0 10px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
  white-space: nowrap;
}
.dshgb-btn-outline:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}
.dshgb-btn-outline:disabled {
  opacity: 0.45;
  cursor: default;
}
.dshgb-btn-danger {
  height: 28px;
  padding: 0 10px;
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 35%, transparent);
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-state-error-primary, #ec1313);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
  white-space: nowrap;
}
.dshgb-btn-danger:disabled {
  opacity: 0.45;
  cursor: default;
}

/* Settings tab */
.dshgb-settings {
  display: flex;
  flex-direction: column;
  gap: 18px;
  max-width: 720px;
  padding: 6px 0 24px;
  color: var(--dsw-alias-label-primary, #0f1115);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  font-size: 13px;
  line-height: 1.5;
}
.dshgb-settings-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}
.dshgb-settings-section:last-child {
  border-bottom: none;
}
.dshgb-settings-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}
.dshgb-settings-desc {
  margin: 0;
  font-size: 12.5px;
  color: var(--dsw-alias-label-tertiary, #61666b);
}
.dshgb-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1, #f5f6f7);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  gap: 2px;
  align-self: flex-start;
}
.dshgb-segmented-btn {
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: calc(var(--dsw-radius-md, 12px) - 3px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 12.5px;
  cursor: pointer;
}
.dshgb-segmented-btn.active {
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font-weight: 500;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.dshgb-row-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-1, #f9fafb);
  border: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}
`;function _e(){if(typeof document>"u")return;let i="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${i}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=i,e.textContent=ui,document.head.appendChild(e)}var F=fe(be("react"),1);function bt(i){let{state:e,devices:r,errorMessage:n,statusDetail:o,scrcpyAvailable:t,busy:a,onPairUsb:f,onPairWireless:c,onRefresh:d}=i,[l,h]=(0,F.useState)(!0),[g,u]=(0,F.useState)(""),[m,x]=(0,F.useState)(""),[_,p]=(0,F.useState)(!1),y=r.filter(T=>T.state==="device"&&T.transport==="usb")[0];return F.default.createElement("div",{className:"dshgb-onboarding"},F.default.createElement("div",{className:"dshgb-onboarding-header"},F.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),F.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),n&&F.default.createElement("div",{className:"dshgb-error-banner"},n),F.default.createElement("div",{className:"dshgb-card"},F.default.createElement("div",{className:"dshgb-card-head"},F.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),F.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),F.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),F.default.createElement("label",{className:"dshgb-checkbox-row"},F.default.createElement("input",{type:"checkbox",checked:l,onChange:T=>h(T.target.checked)}),F.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),F.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},F.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:a,onClick:()=>void f(y?.serial,l)},y?`\u4E00\u952E\u914D\u5BF9 ${y.model||y.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),F.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:a,onClick:()=>void d()},"\u5237\u65B0"))),F.default.createElement("div",{className:"dshgb-card"},F.default.createElement("div",{className:"dshgb-card-head"},F.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),F.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),F.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:T=>{T.preventDefault(),!(!g.trim()||!m.trim()||a)&&c(g,m)}},F.default.createElement("div",{style:{display:"flex",gap:6}},F.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:g,onChange:T=>u(T.target.value)}),F.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:m,onChange:T=>x(T.target.value)})),F.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:a||!g.trim()||!m.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),F.default.createElement("div",{className:"dshgb-diag-wrap"},F.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>p(T=>!T)},_?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),_&&F.default.createElement("div",{className:"dshgb-diag-box"},F.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&F.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),F.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),F.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",t?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var R=fe(be("react"),1);var ve={H264:1748121140,H265:1748121141,AV1:6387249};var he=class{#e;get promise(){return this.#e}#t;#n;#i="running";get state(){return this.#i}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#n=r})}resolve=e=>{this.#t(e),this.#i="resolved"};reject=e=>{this.#n(e),this.#i="rejected"}};function _t(i,e){return(i[e]|i[e+1]<<8|i[e+2]<<16|i[e+3]<<24)>>>0}var{AbortController:yn}=globalThis;var{WritableStream:Me,TransformStream:wn}=globalThis;var Tn={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},it=class{#e;#t;#n=0;#i=7;get byteAligned(){return this.#i===7}get ended(){return this.#n>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#i;return this.#i-=1,this.#i<0&&(this.#n+=1,this.#i=7,this.#t=this.#e[this.#n]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#i+1){this.#n+=1,this.#i=7,this.#t=this.#e[this.#n];return}e-=this.#i+1,this.#n+=1;let r=e/8|0;r>0&&(this.#n+=r,e-=r*8),this.#i=7-e,this.#t=this.#e[this.#n]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#n,this.#n+e);return this.#n+=e,this.#t=this.#e[this.#n],r}getPosition(){return[this.#n,this.#i]}setPosition([e,r]){this.#n=e,this.#i=r,this.#t=this.#e[e]}},pi={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},fi={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},hi={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},mi={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},me=class i extends it{static ObuType=pi;static ColorPrimaries=fi;static TransferCharacteristics=hi;static MatrixCoefficients=mi;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let n=this.f(8);if(e|=BigInt(n&127)<<7n*r,this.#e+=1,(n&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let n=this.openBitstreamUnit(r);n&&(yield n),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),n;if(r.obu_has_size_field)n=this.leb128();else if(e!==void 0)n=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==i.ObuType.SequenceHeader&&r.obu_type!==i.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),d=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!d){this.skip(Number(n));return}}let t;switch(r.obu_type){case i.ObuType.SequenceHeader:t=this.sequenceHeaderObu();break}let a=this.getPosition(),f=(a[0]-o[0])*8+(o[1]-a[1]);return n>0&&this.skip(Number(n)*8-f),{obu_header:r,obu_size:n,sequence_header_obu:t}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),n=!!this.f1(),o=!!this.f1();this.f1();let t;return n&&(t=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:n,obu_has_size_field:o,obu_extension_header:t}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),n=!!this.f1(),o=!1,t,a=!1,f,c=!1,d=0,l=[],h=[],g=[],u=[],m=[],x,_;if(n)l[0]=0,h[0]=this.f(5),g[0]=0,u[0]=!1,m[0]=!1;else{o=!!this.f1(),o&&(t=this.timingInfo(),a=!!this.f1(),a&&(f=this.decoderModelInfo(),x=[])),c=!!this.f1(),c&&(_=[]),d=this.f(5);for(let O=0;O<=d;O+=1)l[O]=this.f(12),h[O]=this.f(5),h[O]>7?g[O]=this.f1():g[O]=0,a?(u[O]=!!this.f1(),u[O]&&(x[O]=this.operatingParametersInfo(f))):u[O]=!1,c&&(m[O]=!!this.f1(),m[O]&&(_[O]=this.f(4)))}let p=this.chooseOperatingPoint();this.#t=l[p];let w=this.f(4),y=this.f(4),T=this.f(w+1),S=this.f(y+1),L=!1,N,A;n||(L=!!this.f1(),L&&(N=this.f(4),A=this.f(3)));let b=!!this.f1(),P=!!this.f1(),v=!!this.f1(),X=!1,U=!1,M=!1,Y=!1,j=!1,$=!1,C=!1,D=!1,B=i.SelectScreenContentTools,G=!1,z=i.SelectIntegerMv,q;n||(X=!!this.f1(),U=!!this.f1(),M=!!this.f1(),Y=!!this.f1(),j=!!this.f1(),j&&($=!!this.f1(),C=!!this.f1()),D=!!this.f1(),D||(B=this.f1()),B>0&&(G=!!this.f1(),G||(z=this.f1())),j&&(q=this.f(3)));let Q=!!this.f1(),s=!!this.f1(),k=!!this.f1(),H=this.colorConfig(e),W=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:n,timing_info_present_flag:o,timing_info:t,decoder_model_info_present_flag:a,decoder_model_info:f,initial_display_delay_present_flag:c,initial_display_delay_minus_1:_,operating_points_cnt_minus_1:d,operating_point_idc:l,seq_level_idx:h,seq_tier:g,decoder_model_present_for_this_op:u,operating_parameters_info:x,initial_display_delay_present_for_this_op:m,frame_width_bits_minus_1:w,frame_height_bits_minus_1:y,max_frame_width_minus_1:T,max_frame_height_minus_1:S,frame_id_numbers_present_flag:L,delta_frame_id_length_minus_2:N,additional_frame_id_length_minus_1:A,use_128x128_superblock:b,enable_filter_intra:P,enable_intra_edge_filter:v,enable_interintra_compound:X,enable_masked_compound:U,enable_warped_motion:M,enable_dual_filter:Y,enable_order_hint:j,enable_jnt_comp:$,enable_ref_frame_mvs:C,seq_choose_screen_content_tools:D,seq_force_screen_content_tools:B,seq_choose_integer_mv:G,seq_force_integer_mv:z,order_hint_bits_minus_1:q,enable_superres:Q,enable_cdef:s,enable_restoration:k,color_config:H,film_grain_params_present:W}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),n=!!this.f1(),o;return n&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:n,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),n=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:n,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,n=this.f(r),o=this.f(r),t=!!this.f1();return{decoder_buffer_delay:n,encoder_buffer_delay:o,low_delay_mode_flag:t}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),n=!1,o=8;e===2&&r?(n=!!this.f1(),o=n?12:10):e<=2&&(o=r?10:8);let t=!1;e===1&&(t=!!this.f1());let a=!!this.f1(),f=i.ColorPrimaries.Unspecified,c=i.TransferCharacteristics.Unspecified,d=i.MatrixCoefficients.Unspecified;a&&(f=this.f(8),c=this.f(8),d=this.f(8));let l=!1,h,g,u=0,m=!1;if(t)l=!!this.f1(),h=!0,g=!0;else{if(f===i.ColorPrimaries.Bt709&&c===i.TransferCharacteristics.Srgb&&d===i.MatrixCoefficients.Identity)l=!0,h=!1,g=!1;else{switch(l=!!this.f1(),e){case 0:h=!0,g=!0;break;case 1:h=!1,g=!1;break;default:o==12?(h=!!this.f1(),h?g=!!this.f1():g=!1):(h=!0,g=!1);break}h&&g&&(u=this.f(2))}m=!!this.f1()}return{high_bitdepth:r,twelve_bit:n,BitDepth:o,mono_chrome:t,color_description_present_flag:a,color_primaries:f,transfer_characteristics:c,matrix_coefficients:d,color_range:l,subsampling_x:h,subsampling_y:g,chroma_sample_position:u,separate_uv_delta_q:m}}};function*Ue(i){let e=-1,r=0,n=!1;for(let o=0;o<i.length;o+=1){let t=i[o];if(n){if(t>3)throw new Error("Invalid data");n=!1;continue}if(t===0){r+=1;continue}let a=r;if(r=0,e===-1){if(a>=2&&t===1){e=o+1;continue}throw new Error("Invalid data")}if(!(a<2)){if(t===1){yield i.subarray(e,o-a),e=o+1;continue}if(a>2)throw new Error("Invalid data");switch(t){case 2:throw new Error("Invalid data");case 3:n=!0;break;default:break}}}if(n)throw new Error("Invalid data");yield i.subarray(e,i.length)}var ue=class{#e;#t;#n;#i=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#n}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#n}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let n=e[r];for(let o=0;o<8;o+=1)if((n>>o&1)===1){this.#t=r,this.#n=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#i===2&&this.#l===3){this.#i=0,this.#o+=1,this.#s();return}this.#l===0?this.#i+=1:this.#i=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let n=0;n<e;n+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#n)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#d(){return{zeroCount:this.#i,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#i=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#d(),n=this.read(e);return this.#p(r),n}readBytes(e){let r=new Uint8Array(e);for(let n=0;n<e;n+=1)r[n]=this.read(8);return r}peekBytes(e){let r=this.#d(),n=this.readBytes(e);return this.#p(r),n}};var vt={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},xt={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function gi(i){let e=new ue(i);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),t=e.peek(8),a=!!e.next(),f=!!e.next(),c=!!e.next(),d=!!e.next(),l=!!e.next(),h=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let g=e.read(8),u=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let A=e.decodeExponentialGolombNumber();if(A===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let P=[];for(let v=0;v<(A!==3?8:12);v+=1)P[v]=!!e.next(),P[v]&&v<6}}e.decodeExponentialGolombNumber();let m=e.decodeExponentialGolombNumber();if(m===0)e.decodeExponentialGolombNumber();else if(m===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let A=e.decodeExponentialGolombNumber(),b=[];for(let P=0;P<A;P+=1)b[P]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let x=e.decodeExponentialGolombNumber(),_=e.decodeExponentialGolombNumber(),p=e.next();p||e.next(),e.next();let w=!!e.next(),y,T,S,L;w?(y=e.decodeExponentialGolombNumber(),T=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber(),L=e.decodeExponentialGolombNumber()):(y=0,T=0,S=0,L=0);let N=!!e.next();return{profile_idc:o,constraint_set:t,constraint_set0_flag:a,constraint_set1_flag:f,constraint_set2_flag:c,constraint_set3_flag:d,constraint_set4_flag:l,constraint_set5_flag:h,level_idc:g,seq_parameter_set_id:u,pic_width_in_mbs_minus1:x,pic_height_in_map_units_minus1:_,frame_mbs_only_flag:p,frame_cropping_flag:w,frame_crop_left_offset:y,frame_crop_right_offset:T,frame_crop_top_offset:S,frame_crop_bottom_offset:L}}function bi(i){let e,r;for(let n of Ue(i))switch(n[0]&31){case 7:if(e=n,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=n,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function Re(i){let{sequenceParameterSet:e,pictureParameterSet:r}=bi(i),{profile_idc:n,constraint_set:o,level_idc:t,pic_width_in_mbs_minus1:a,pic_height_in_map_units_minus1:f,frame_mbs_only_flag:c,frame_crop_left_offset:d,frame_crop_right_offset:l,frame_crop_top_offset:h,frame_crop_bottom_offset:g}=gi(e),u=(a+1)*16,m=(f+1)*(2-c)*16,x=d*2,_=l*2,p=h*2,w=g*2,y=u-x-_,T=m-p-w;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:n,constraintSet:o,levelIndex:t,encodedWidth:u,encodedHeight:m,cropLeft:x,cropRight:_,cropTop:p,cropBottom:w,croppedWidth:y,croppedHeight:T}}var Nn={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function _i(i){switch(i){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function vi(i){switch(i){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function xi(i){let e=new ue(i);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),n=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:n,nuh_temporal_id_plus1:o}}function yi(i){let e=new ue(i),r=e.read(4),n=!!e.next(),o=!!e.next(),t=e.read(6),a=e.read(3),f=!!e.next();e.skip(16);let c=Et(e,!0,a),d=!!e.next(),l=[],h=[],g=[];for(let P=d?0:a;P<=a;P+=1)l[P]=e.decodeExponentialGolombNumber(),h[P]=e.decodeExponentialGolombNumber(),g[P]=e.decodeExponentialGolombNumber();let u=e.read(6),m=e.decodeExponentialGolombNumber(),x=[];for(let P=1;P<=m;P+=1){x[P]=[];for(let v=0;v<=u;v+=1)x[P][v]=!!e.next()}let _=!!e.next(),p,w,y,T,S,L,N,A;if(_){p=e.read(32),w=e.read(32),y=!!e.next(),y&&(T=e.decodeExponentialGolombNumber()),S=e.decodeExponentialGolombNumber(),L=[],N=[!0],A=[];for(let P=0;P<S;P+=1)L[P]=e.decodeExponentialGolombNumber(),P>0&&(N[P]=!!e.next()),A[P]=Tt(e,N[P],a)}let b=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:n,vps_base_layer_available_flag:o,vps_max_layers_minus1:t,vps_max_sub_layers_minus1:a,vps_temporal_id_nesting_flag:f,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:d,vps_max_dec_pic_buffering_minus1:l,vps_max_num_reorder_pics:h,vps_max_latency_increase_plus1:g,vps_max_layer_id:u,vps_num_layer_sets_minus1:m,layer_id_included_flag:x,vps_timing_info_present_flag:_,vps_num_units_in_tick:p,vps_time_scale:w,vps_poc_proportional_to_timing_flag:y,vps_num_ticks_poc_diff_one_minus1:T,vps_num_hrd_parameters:S,hrd_layer_set_idx:L,cprms_present_flag:N,hrdParameters:A,vps_extension_flag:b}}function wi(i){let e=new ue(i),r=e.read(4),n=e.read(3),o=!!e.next(),t=Et(e,!0,n),a=e.decodeExponentialGolombNumber(),f=e.decodeExponentialGolombNumber(),c;f===3&&(c=!!e.next());let d=e.decodeExponentialGolombNumber(),l=e.decodeExponentialGolombNumber(),h=!!e.next(),g,u,m,x;h&&(g=e.decodeExponentialGolombNumber(),u=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),x=e.decodeExponentialGolombNumber());let _=e.decodeExponentialGolombNumber(),p=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber(),y=[],T=[],S=[],L=!!e.next();for(let J=L?0:n;J<=n;J+=1)y[J]=e.decodeExponentialGolombNumber(),T[J]=e.decodeExponentialGolombNumber(),S[J]=e.decodeExponentialGolombNumber();let N=e.decodeExponentialGolombNumber(),A=e.decodeExponentialGolombNumber(),b=e.decodeExponentialGolombNumber(),P=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber(),X=e.decodeExponentialGolombNumber(),U=!!e.next(),M,Y;U&&(M=!!e.next(),M&&(Y=Si(e)));let j=!!e.next(),$=!!e.next(),C=!!e.next(),D,B,G,z,q;C&&(D=e.read(4),B=e.read(4),G=e.decodeExponentialGolombNumber(),z=e.decodeExponentialGolombNumber(),q=!!e.next());let Q=e.decodeExponentialGolombNumber(),s=[];for(let J=0;J<Q;J+=1)s[J]=Ei(e,J,Q,s);let k=!!e.next(),H,W,O;if(k){H=e.decodeExponentialGolombNumber(),W=[],O=[];for(let J=0;J<H;J+=1)W[J]=e.read(w+4),O[J]=!!e.next()}let te=!!e.next(),ee=!!e.next(),re=!!e.next(),oe;re&&(oe=ki(e,n));let se=!!e.next(),V,ae,ie,Ze,et;if(se&&(V=!!e.next(),ae=!!e.next(),ie=!!e.next(),Ze=!!e.next(),et=e.read(4)),V)throw new Error("Not implemented");let ht;ae&&(ht=Ci(e));let mt;if(ie&&(mt=Li(e)),Ze)throw new Error("Not implemented");let tt;if(et){tt=[];let J=0;for(;!e.ended;)tt[J]=!!e.next(),J+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:n,sps_temporal_id_nesting_flag:o,profileTierLevel:t,sps_seq_parameter_set_id:a,chroma_format_idc:f,separate_colour_plane_flag:c,pic_width_in_luma_samples:d,pic_height_in_luma_samples:l,conformance_window_flag:h,conf_win_left_offset:g,conf_win_right_offset:u,conf_win_top_offset:m,conf_win_bottom_offset:x,bit_depth_luma_minus8:_,bit_depth_chroma_minus8:p,log2_max_pic_order_cnt_lsb_minus4:w,sps_sub_layer_ordering_info_present_flag:L,sps_max_dec_pic_buffering_minus1:y,sps_max_num_reorder_pics:T,sps_max_latency_increase_plus1:S,log2_min_luma_coding_block_size_minus3:N,log2_diff_max_min_luma_coding_block_size:A,log2_min_luma_transform_block_size_minus2:b,log2_diff_max_min_luma_transform_block_size:P,max_transform_hierarchy_depth_inter:v,max_transform_hierarchy_depth_intra:X,scaling_list_enabled_flag:U,sps_scaling_list_data_present_flag:M,scalingListData:Y,amp_enabled_flag:j,sample_adaptive_offset_enabled_flag:$,pcm_enabled_flag:C,pcm_sample_bit_depth_luma_minus1:D,pcm_sample_bit_depth_chroma_minus1:B,log2_min_pcm_luma_coding_block_size_minus3:G,log2_diff_max_min_pcm_luma_coding_block_size:z,pcm_loop_filter_disabled_flag:q,num_short_term_ref_pic_sets:Q,shortTermRefPicSets:s,long_term_ref_pics_present_flag:k,num_long_term_ref_pics_sps:H,lt_ref_pic_poc_lsb_sps:W,used_by_curr_pic_lt_sps_flag:O,sps_temporal_mvp_enabled_flag:te,strong_intra_smoothing_enabled_flag:ee,vui_parameters_present_flag:re,vuiParameters:oe,sps_extension_present_flag:se,sps_range_extension_flag:V,sps_multilayer_extension_flag:ae,sps_3d_extension_flag:ie,sps_scc_extension_flag:Ze,sps_extension_4bits:et,spsMultilayerExtension:ht,sps3dExtension:mt,sps_extension_data_flag:tt}}function yt(i){let e=i.read(2),r=!!i.next(),n=i.read(5),o=i.peekBytes(4),t=[];for(let L=0;L<32;L+=1)t[L]=!!i.next();let a=i.peekBytes(6),f=!!i.next(),c=!!i.next(),d=!!i.next(),l=!!i.next(),h,g,u,m,x,_,p,w,y,T;n===4||t[4]||n===5||t[5]||n===6||t[6]||n===7||t[7]||n===8||t[8]||n===9||t[9]||n===10||t[10]||n===11||t[11]?(h=!!i.next(),g=!!i.next(),u=!!i.next(),m=!!i.next(),x=!!i.next(),_=!!i.next(),p=!!i.next(),w=!!i.next(),y=!!i.next(),n===5||t[5]||n===9||t[9]||n===10||t[10]||n===11||t[11]?(T=!!i.next(),i.skip(33)):i.skip(34)):n===2||t[2]?(i.skip(7),w=!!i.next(),i.skip(35)):i.skip(43);let S;return n===1||t[1]||n===2||t[2]||n===3||t[3]||n===4||t[4]||n===5||t[5]||n===9||t[9]||n===11||t[11]?S=!!i.next():i.skip(1),{profile_space:e,tier_flag:r,profile_idc:n,profileCompatibilitySet:o,profile_compatibility_flag:t,constraintSet:a,progressive_source_flag:f,interlaced_source_flag:c,non_packed_constraint_flag:d,frame_only_constraint_flag:l,max_12bit_constraint_flag:h,max_10bit_constraint_flag:g,max_8bit_constraint_flag:u,max_422chroma_constraint_flag:m,max_420chroma_constraint_flag:x,max_monochrome_constraint_flag:_,intra_constraint_flag:p,one_picture_only_constraint_flag:w,lower_bit_rate_constraint_flag:y,max_14bit_constraint_flag:T,inbld_flag:S}}function Et(i,e,r){let n;e&&(n=yt(i));let o=i.read(8),t=[],a=[];for(let d=0;d<r;d+=1)t[d]=!!i.next(),a[d]=!!i.next();if(r>0)for(let d=r;d<8;d+=1)i.read(2);let f=[],c=[];for(let d=0;d<r;d+=1)t[d]&&(f[d]=yt(i)),a[d]&&(c[d]=i.read(8));return{generalProfileTier:n,general_level_idc:o,sub_layer_profile_present_flag:t,sub_layer_level_present_flag:a,subLayerProfileTier:f,sub_layer_level_idc:c}}function Si(i){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let n=0;n<6;n+=r===3?3:1)if(!!!i.next())i.decodeExponentialGolombNumber();else{let t=8,a=Math.min(64,1<<4+(r<<1));r>1&&(t=i.decodeExponentialGolombNumber()+8),e[r][n]=[];for(let f=0;f<a;f+=1){let c=i.decodeExponentialGolombNumber();t=(t+c+256)%256,e[r][n][f]=t}}}return e}function Ei(i,e,r,n){let o=!1;e!==0&&(o=!!i.next());let t=0,a=!1,f=0,c=[],d=[],l=0,h=0,g=[],u=[],m=[],x=[];if(o){e===r&&(t=i.decodeExponentialGolombNumber()),a=!!i.next(),f=i.decodeExponentialGolombNumber();let _=e-(t+1),p=n[_],w=p.num_negative_pics+p.num_positive_pics;for(let v=0;v<=w;v+=1)c[v]=!!i.next(),c[v]?d[v]=!0:d[v]=!!i.next();let y=(1-2*Number(a))*(f+1),T=[],S=[],L=[],N=[],A=0;for(let v=0;v<p.num_negative_pics;v+=1)A-=p.delta_poc_s0_minus1[v]+1,T[v]=A;A=0;for(let v=0;v<p.num_positive_pics;v+=1)A+=p.delta_poc_s1_minus1[v]+1,S[v]=A;let b=0;if(p.num_positive_pics>0)for(let v=p.num_positive_pics-1;v>=0;v-=1)A=S[v]+y,A<0&&d[p.num_negative_pics+v]&&(L[b]=A,u[b]=c[p.num_negative_pics+v],b+=1);y<0&&d[w]&&(L[b]=y,u[b]=c[w],b+=1);for(let v=0;v<p.num_negative_pics;v+=1)A=T[v]+y,A<0&&d[v]&&(L[b]=A,u[b]=c[v],b+=1);l=b;let P=0;for(b=0;b<l;b+=1){let v=L[b];g[b]=-(v-P-1),P=v}if(b=0,p.num_negative_pics>0)for(let v=p.num_negative_pics-1;v>=0;v-=1)A=T[v]+y,A>0&&d[v]&&(N[b]=A,x[b]=c[v],b+=1);y>0&&d[w]&&(N[b]=y,x[b]=c[w],b+=1);for(let v=0;v<p.num_positive_pics;v+=1)A=S[v]+y,A>0&&d[p.num_negative_pics+v]&&(N[b]=A,x[b]=c[p.num_negative_pics+v],b+=1);for(h=b,P=0,b=0;b<h;b+=1){let v=N[b];m[b]=v-P-1,P=v}}else{l=i.decodeExponentialGolombNumber(),h=i.decodeExponentialGolombNumber();for(let _=0;_<l;_+=1)g[_]=i.decodeExponentialGolombNumber(),u[_]=!!i.next();for(let _=0;_<h;_+=1)m[_]=i.decodeExponentialGolombNumber(),x[_]=!!i.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:t,delta_rps_sign:a,abs_delta_rps_minus1:f,used_by_curr_pic_flag:c,use_delta_flag:d,num_negative_pics:l,num_positive_pics:h,delta_poc_s0_minus1:g,used_by_curr_pic_s0_flag:u,delta_poc_s1_minus1:m,used_by_curr_pic_s1_flag:x}}var Ti={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function ki(i,e){let r=!!i.next(),n,o,t;r&&(n=i.read(8),n===Ti.Extended&&(o=i.read(16),t=i.read(16)));let a=!!i.next(),f;a&&(f=!!i.next());let c=!!i.next(),d,l,h,g,u,m;c&&(d=i.read(3),l=!!i.next(),h=!!i.next(),h&&(g=i.read(8),u=i.read(8),m=i.read(8)));let x=!!i.next(),_,p;x&&(_=i.decodeExponentialGolombNumber(),p=i.decodeExponentialGolombNumber());let w=!!i.next(),y=!!i.next(),T=!!i.next(),S=!!i.next(),L,N,A,b;S&&(L=i.decodeExponentialGolombNumber(),N=i.decodeExponentialGolombNumber(),A=i.decodeExponentialGolombNumber(),b=i.decodeExponentialGolombNumber());let P=!!i.next(),v,X,U,M,Y,j;P&&(v=i.read(32),X=i.read(32),U=!!i.next(),U&&(M=i.decodeExponentialGolombNumber()),Y=!!i.next(),Y&&(j=Tt(i,!0,e)));let $=!!i.next(),C,D,B,G,z,q,Q,s;return $&&(C=!!i.next(),D=!!i.next(),B=!!i.next(),G=i.decodeExponentialGolombNumber(),z=i.decodeExponentialGolombNumber(),q=i.decodeExponentialGolombNumber(),Q=i.decodeExponentialGolombNumber(),s=i.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:n,sar_width:o,sar_height:t,overscan_info_present_flag:a,overscan_appropriate_flag:f,video_signal_type_present_flag:c,video_format:d,video_full_range_flag:l,colour_description_present_flag:h,colour_primaries:g,transfer_characteristics:u,matrix_coeffs:m,chroma_loc_info_present_flag:x,chroma_sample_loc_type_top_field:_,chroma_sample_loc_type_bottom_field:p,neutral_chroma_indication_flag:w,field_seq_flag:y,frame_field_info_present_flag:T,default_display_window_flag:S,def_disp_win_left_offset:L,def_disp_win_right_offset:N,def_disp_win_top_offset:A,def_disp_win_bottom_offset:b,vui_timing_info_present_flag:P,vui_num_units_in_tick:v,vui_time_scale:X,vui_poc_proportional_to_timing_flag:U,vui_num_ticks_poc_diff_one_minus1:M,vui_hrd_parameters_present_flag:Y,vui_hrd_parameters:j,bitstream_restriction_flag:$,tiles_fixed_structure_flag:C,motion_vectors_over_pic_boundaries_flag:D,restricted_ref_pic_lists_flag:B,min_spatial_segmentation_idc:G,max_bytes_per_pic_denom:z,max_bits_per_min_cu_denom:q,log2_max_mv_length_horizontal:Q,log2_max_mv_length_vertical:s}}function Tt(i,e,r){let n,o,t,a,f,c,d,l,h,g,u,m,x;e&&(n=!!i.next(),o=!!i.next(),(n||o)&&(t=!!i.next(),t&&(a=i.read(8),f=i.read(5),c=!!i.next(),d=i.read(5)),l=i.read(4),h=i.read(4),t&&(g=i.read(4)),u=i.read(5),m=i.read(5),x=i.read(5)));let _=[],p=[],w=[],y=[],T=[],S=[],L=[];for(let N=0;N<=r;N+=1)_[N]=!!i.next(),_[N]||(p[N]=!!i.next()),p[N]?w[N]=i.decodeExponentialGolombNumber():y[N]=!!i.next(),y[N]||(T[N]=i.decodeExponentialGolombNumber()),n&&(S[N]=wt(i,N,St(T[N]))),o&&(L[N]=wt(i,N,St(T[N])));return{nal_hrd_parameters_present_flag:n,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:t,tick_divisor_minus2:a,du_cpb_removal_delay_increment_length_minus1:f,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:d,bit_rate_scale:l,cpb_size_scale:h,cpb_size_du_scale:g,initial_cpb_removal_delay_length_minus1:u,au_cpb_removal_delay_length_minus1:m,dpb_output_delay_length_minus1:x,fixed_pic_rate_general_flag:_,fixed_pic_rate_within_cvs_flag:p,elemental_duration_in_tc_minus1:w,low_delay_hrd_flag:y,cpb_cnt_minus1:T,nalHrdParameters:S,vclHrdParameters:L}}function wt(i,e,r){let n=[],o=[],t=[],a=[],f=[];for(let c=0;c<r;c+=1)n[c]=i.decodeExponentialGolombNumber(),o[c]=i.decodeExponentialGolombNumber(),e>0&&(f[c]=!!i.next());return{bit_rate_value_minus1:n,cpb_size_value_minus1:o,cpb_size_du_value_minus1:t,bit_rate_du_value_minus1:a,cbr_flag:f}}function St(i){return i+1}function Pi(i){let e,r,n,o=0;for(let t of Ue(i)){let a=xi(t),f={...a,data:t,rbsp:t.subarray(2)};switch(a.nal_unit_type){case 32:e=f;break;case 33:r=f;break;case 34:n=f;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:n}}throw new Error("Invalid data")}function Ci(i){return{inter_view_mv_vert_constraint_flag:!!i.next()}}function Li(i){let e=[],r=[];e[0]=!!i.next(),r[0]=!!i.next();let n=i.decodeExponentialGolombNumber(),o=!!i.next(),t=!!i.next(),a=!!i.next(),f=!!i.next();e[1]=!!i.next(),r[1]=!!i.next();let c=!!i.next(),d=i.decodeExponentialGolombNumber(),l=!!i.next(),h=!!i.next(),g=!!i.next(),u=!!i.next(),m=!!i.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:n,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:t,vsp_mc_enabled_flag:a,dbbp_enabled_flag:f,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:d,intra_contour_enabled_flag:l,intra_dc_only_wedge_enabled_flag:h,cqt_cu_part_pred_enabled_flag:g,inter_dc_only_enabled_flag:u,skip_intra_enabled_flag:m}}function kt(i){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:n}=Pi(i),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:t,profile_idc:a,profileCompatibilitySet:f,constraintSet:c},general_level_idc:d}}=yi(e.rbsp),{chroma_format_idc:l,pic_width_in_luma_samples:h,pic_height_in_luma_samples:g,conf_win_left_offset:u=0,conf_win_right_offset:m=0,conf_win_top_offset:x=0,conf_win_bottom_offset:_=0}=wi(r.rbsp),p=_i(l),w=vi(l),y=h-p*(u+m),T=g-w*(x+_);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:n,generalProfileSpace:o,generalProfileIndex:a,generalProfileCompatibilitySet:f,generalTierFlag:t,generalLevelIndex:d,generalConstraintSet:c,encodedWidth:h,encodedHeight:g,cropLeft:u,cropRight:m,cropTop:x,cropBottom:_,croppedWidth:y,croppedHeight:T}}function nt(i){return i.toString(16).toUpperCase()}function Ge(i){return i.toString(16).toUpperCase().padStart(2,"0")}function xe(i){return i.toString(10).padStart(2,"0")}var Fe=class{#e;#t;#n;#i;#o=!1;constructor(e,r,n){this.#e=e,this.#t=r,this.#n=n}#r(e){let n=new me(e).searchSequenceHeaderObu();if(!n)return;let{seq_profile:o,seq_level_idx:[t=0],max_frame_width_minus_1:a,max_frame_height_minus_1:f,color_config:{BitDepth:c,mono_chrome:d,subsampling_x:l,subsampling_y:h,chroma_sample_position:g,color_description_present_flag:u}}=n,m,x,_,p;u?{color_primaries:m,transfer_characteristics:x,matrix_coefficients:_,color_range:p}=n.color_config:(m=me.ColorPrimaries.Bt709,x=me.TransferCharacteristics.Bt709,_=me.MatrixCoefficients.Bt709,p=!1);let w=a+1,y=f+1;this.#t(w,y);let T=["av01",o.toString(16),xe(t)+(n.seq_tier[0]?"H":"M"),xe(c),d?"1":"0",(l?"1":"0")+(h?"1":"0")+g.toString(),xe(m),xe(x),xe(_),p?"1":"0"].join(".");this.#i={codec:T,hardwareAcceleration:this.#n?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#i)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#i),this.#o=!0):this.#o||(this.#e.configure(this.#i),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var ye=class{#e;#t;#n=!1;constructor(e){this.#e=e}#i(e,r){this.#e.configure(e),this.#n=!0;let{raw:n}=e,o=new Uint8Array(n.length+r.data.length);o.set(n,0),o.set(r.data,n.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#n=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#i(this.#t,e);return}if(!this.#n){this.#i(this.#t,e);return}}if(!this.#n){if(e.keyframe===void 0){this.#i(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var He=class extends ye{#e;#t;constructor(e,r,n){super(e),this.#e=r,this.#t=n}configure(e){let{profileIndex:r,constraintSet:n,levelIndex:o,croppedWidth:t,croppedHeight:a}=Re(e);return this.#e(t,a),{codec:"avc1."+Ge(r)+Ge(n)+Ge(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var We=class extends ye{#e;#t;constructor(e,r,n){super(e),this.#e=r,this.#t=n}configure(e){let{generalProfileSpace:r,generalProfileIndex:n,generalProfileCompatibilitySet:o,generalTierFlag:t,generalLevelIndex:a,generalConstraintSet:f,croppedWidth:c,croppedHeight:d}=kt(e);return this.#e(c,d),{codec:["hev1",["","A","B","C"][r]+n.toString(),nt(_t(o,0)),(t?"H":"L")+a.toString(),...Array.from(f,nt)].join("."),codedWidth:c,codedHeight:d,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Oe=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var we=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let n=this.listeners.indexOf(e);n!==-1&&this.listeners.splice(n,1)};return r.dispose=r,r}event=(e,r,...n)=>{let o={listener:e,thisArg:r,args:n};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var Pt=Symbol("undefined"),Se=class extends we{#e=Pt;addEventListener(e){return this.#e!==Pt&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var ze=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#i())}},{highWaterMark:0});#n=this.#t.getReader();#i;#o=0;#r;constructor(e,r){this.#i=e,this.#r=r}async borrow(){return(await this.#n.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var Xe=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((n,o)=>{this.#e.toBlob(t=>{t?n(t):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var Ct=new ze(()=>new Xe,4),Ce=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#n;#i;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#d=0;get framesSkipped(){return this.#d}#p=new Se;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#c;#f;#_=0;constructor({codec:e,renderer:r,...n}){switch(this.#e=e,this.#t=r,this.#n=n,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#c&&(this.#c.close(),this.#d+=1),this.#c=o;return}this.#x(o)},error:o=>{this.#v(o)}}),this.#e){case ve.H264:this.#i=new He(this.#u,this.#h,this.#n);break;case ve.H265:this.#i=new We(this.#u,this.#h,this.#n);break;case ve.AV1:this.#i=new Fe(this.#u,this.#h,this.#n);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new Me({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#i.decode(o)}}),this.#y()}#v(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#x(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#c){let r=this.#c;this.#c=void 0,await this.#x(r)}this.#m=!1}catch(r){this.#v(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#y=()=>{this.#s>0&&(this.#a+=1,this.#d+=this.#s-1,this.#s=0),this.#_=requestAnimationFrame(this.#y)};async snapshot(){let e=this.#f;if(!e)return;let r=await Ct.borrow(),n=await r.capture(e);return Ct.return(r),n}dispose(){cancelAnimationFrame(this.#_),this.#u.state!=="closed"&&this.#u.close(),this.#c?.close(),this.#f?.close()}};var Ee=fe(Nt(),1),Vt=fe(Xt(),1);var Ni={},Le,jt=!1,rt=[],Ye=0,ot=new Map;function Ai(i,e){return ot.set(i,e),{dispose(){ot.delete(i)}}}var qe=class extends Oe{streamId;#e=new we;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(Ai(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){Le.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),Le.postMessage({type:"release",renderStateId:this.streamId})}};function Yt(){if(Le||(Le=new Worker(new URL("./worker.js",Ni.url),{type:"module"}),Le.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":jt=!0;for(let r of rt)r.resolve(new qe(Ye)),Ye+=1;rt.length=0;break;case"pictureReady":ot.get(e.renderStateId)?.(e);break}})),!jt){let e=new he;return rt.push(e),e.promise}let i=new qe(Ye);return Ye+=1,Promise.resolve(i)}var Di=()=>{};function Te(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var qt=class{static capabilities={h264:{maxProfile:vt.Baseline,maxLevel:xt.Level4}};#e;get renderer(){return this.#e}#t=new Se;get sizeChanged(){return this.#t.event}#n=0;get width(){return this.#n}#i=0;get height(){return this.#i}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=Te(),this.#l=new Me({write:async r=>{switch(r.type){case"configuration":await this.#d(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#d(e){if(this.dispose(),this.#a=new he,!this.#s){let m=Te(),x={failIfMajorPerformanceCaveat:!0},_=m.getContext("webgl2",x)||m.getContext("webgl",x);this.#s=Vt.default.attach(this.#e,{webGL:!!_})}let{encodedWidth:r,encodedHeight:n,croppedWidth:o,croppedHeight:t,cropLeft:a,cropTop:f}=Re(e);this.#n=o,this.#i=t,this.#t.fire({width:o,height:t});let c=r/2,d=n/2,l=Ee.default.format({width:r,height:n,chromaWidth:c,chromaHeight:d,cropLeft:a,cropTop:f,cropWidth:o,cropHeight:t,displayWidth:o,displayHeight:t}),h=await Yt();this.#a.resolve(h);let g=r*n,u=g+c*d;h.onPictureReady(({data:m})=>{this.#o+=1;let x=new Uint8Array(m),_=Ee.default.frame(l,Ee.default.lumaPlane(l,x,r,0),Ee.default.chromaPlane(l,x,c,g),Ee.default.chromaPlane(l,x,c,u));this.#s.drawFrame(_)}),h.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Di),this.#a=void 0}};var ke=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=Te()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var Ve=class extends ke{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var Ii=Promise.resolve();function $t(i,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return i.getContext("webgl2",r)||i.getContext("webgl",r)}var Ae=class i extends ke{static vertexShaderSource=`
        attribute vec2 xy;

        varying highp vec2 uv;

        void main(void) {
            gl_Position = vec4(xy, 0.0, 1.0);
            // Map vertex coordinates (-1 to +1) to UV coordinates (0 to 1).
            // UV coordinates are Y-flipped relative to vertex coordinates.
            uv = vec2((1.0 + xy.x) / 2.0, (1.0 - xy.y) / 2.0);
        }
`;static fragmentShaderSource=`
        varying highp vec2 uv;

        uniform sampler2D texture;

        void main(void) {
            gl_FragColor = texture2D(texture, uv);
        }
`;static get isSupported(){let e=Te();return!!$t(e)}#e;constructor(e,r){super(e);let n=$t(this.canvas,r);if(!n)throw new Error("WebGL not supported");this.#e=n;let o=n.createShader(n.VERTEX_SHADER);if(n.shaderSource(o,i.vertexShaderSource),n.compileShader(o),!n.getShaderParameter(o,n.COMPILE_STATUS))throw new Error(n.getShaderInfoLog(o));let t=n.createShader(n.FRAGMENT_SHADER);if(n.shaderSource(t,i.fragmentShaderSource),n.compileShader(t),!n.getShaderParameter(t,n.COMPILE_STATUS))throw new Error(n.getShaderInfoLog(t));let a=n.createProgram();if(n.attachShader(a,o),n.attachShader(a,t),n.linkProgram(a),!n.getProgramParameter(a,n.LINK_STATUS))throw new Error(n.getProgramInfoLog(a));n.useProgram(a);let f=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,f),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),n.STATIC_DRAW);let c=n.getAttribLocation(a,"xy");n.vertexAttribPointer(c,2,n.FLOAT,!1,0,0),n.enableVertexAttribArray(c);let d=n.createTexture();n.bindTexture(n.TEXTURE_2D,d),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),Ii}};var Bi=4,Mi=1e3,Ui=4e3;function Kt(i){let{registerFrameHandler:e,controlMode:r,onSendControl:n,onRequestTakeover:o,onRequestKeyframe:t,onSoftReconnect:a,onFpsChange:f,state:c,activeDisplayId:d,statusDetail:l}=i,h=(0,R.useRef)(null),g=(0,R.useRef)(null),u=(0,R.useRef)(null),m=(0,R.useRef)(null),x=(0,R.useRef)({width:1080,height:2400}),_=(0,R.useRef)(null),p=(0,R.useRef)(0),w=(0,R.useRef)(0),y=(0,R.useRef)({count:0,lastMark:performance.now()}),T=(0,R.useRef)(null),S=(0,R.useRef)(!1),[L,N]=(0,R.useState)(!1),[A,b]=(0,R.useState)(!1),[P,v]=(0,R.useState)(!1),[X,U]=(0,R.useState)({width:1080,height:2400}),M=(0,R.useCallback)(()=>{let s=u.current;if(u.current=null,!!s){try{s.disposeSizeListener?.()}catch{}try{s.writer.releaseLock()}catch{}try{s.decoder.dispose()}catch{}}},[]),Y=(0,R.useCallback)(()=>{let s=g.current;if(!s||!Ce.isSupported)return null;try{let k=Ae.isSupported?new Ae(s,!1):new Ve(s),H=new Ce({codec:ve.H264,renderer:k}),W=H.sizeChanged(({width:ee,height:re})=>{ee>0&&re>0&&(x.current={width:ee,height:re},U(oe=>oe.width===ee&&oe.height===re?oe:{width:ee,height:re}))}),O=H.writable.getWriter(),te={decoder:H,writer:O,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof W=="function"?W:void 0};return u.current=te,te}catch{return null}},[]),j=(0,R.useCallback)(()=>{if(!S.current){S.current=!0;try{M();let s=Y(),k=m.current;s&&k&&k.byteLength>0&&(s.configured=!0,s.waitingForKeyframe=!0,s.writer.write({type:"configuration",data:k.slice()}).catch(()=>{M()})),t()}finally{S.current=!1}}},[Y,M,t]);(0,R.useEffect)(()=>{let s=e(k=>{if(k.byteLength===0)return;let H=performance.now(),W=new DataView(k),O=W.getUint8(0);if(k.byteLength===1&&O===Bi){w.current=H;return}if(k.byteLength<=14)return;w.current=H;let te=W.getUint32(1,!1),ee=W.getUint32(5,!1),re=W.getUint8(13),oe=new Uint8Array(k,14);if(O===1){let se=x.current,V=te>0&&ee>0&&(te!==se.width||ee!==se.height);te>0&&ee>0&&(x.current={width:te,height:ee},U({width:te,height:ee}));let ae=oe.slice();m.current=ae,(V||!u.current)&&(M(),Y());let ie=u.current;if(!ie)return;ie.configured=!0,ie.waitingForKeyframe=!0,N(!0),ie.writer.write({type:"configuration",data:ae}).catch(()=>{j()});return}if(O===2){let se=(re&1)!==0,V=u.current;if(!V){if(V=Y(),!V)return;if(m.current)V.configured=!0,V.waitingForKeyframe=!0,V.writer.write({type:"configuration",data:m.current.slice()}).catch(()=>{j()});else{t();return}}if(!V.configured)if(m.current)V.configured=!0,V.waitingForKeyframe=!0,V.writer.write({type:"configuration",data:m.current.slice()}).catch(()=>{j()});else{t();return}if(V.waitingForKeyframe){if(!se)return;V.waitingForKeyframe=!1}N(!0);let ae=BigInt(Math.round(H))*1000n;if(V.writer.write({type:"data",keyframe:se,pts:ae,data:oe.slice()}).catch(()=>{j()}),y.current.count+=1,H-y.current.lastMark>=1e3){let ie=Math.round(y.current.count*1e3/(H-y.current.lastMark));f?.(ie),y.current={count:0,lastMark:H}}}});return()=>{s(),M(),T.current!==null&&window.clearTimeout(T.current)}},[Y,M,f,t,j,e]),(0,R.useEffect)(()=>{if(c!=="ready"){f?.(0),(c==="unpaired"||c==="revoked")&&(M(),m.current=null,N(!1));return}w.current=performance.now();let s=window.setInterval(()=>{performance.now()-w.current>=Ui&&(w.current=performance.now(),f?.(0),t(),a?.())},Mi);return()=>window.clearInterval(s)},[M,f,t,a,c]),(0,R.useEffect)(()=>{r==="view-only"&&(_.current=null)},[r]);let $=(s,k)=>{let H=h.current;if(!H)return null;let W=H.getBoundingClientRect(),{width:O,height:te}=x.current;if(W.width<=0||W.height<=0||O<=0||te<=0)return null;let ee=Math.min(W.width/O,W.height/te),re=O*ee,oe=te*ee,se=W.left+(W.width-re)/2,V=W.top+(W.height-oe)/2,ae=Math.max(0,Math.min(O-1,Math.round((s-se)/ee))),ie=Math.max(0,Math.min(te-1,Math.round((k-V)/ee)));return{x:ae,y:ie,width:O,height:te}},C=()=>{b(!0),T.current!==null&&window.clearTimeout(T.current),T.current=window.setTimeout(()=>b(!1),2200)},D=s=>{if(!L)return;if(h.current?.focus(),s.button===2){r==="takeover"&&(s.preventDefault(),n({type:"key",keyCode:4}));return}if(s.button!==0)return;if(r!=="takeover"){C();return}let k=$(s.clientX,s.clientY);k&&(s.currentTarget.setPointerCapture(s.pointerId),_.current=s.pointerId,n({type:"touch-down",pointerId:s.pointerId,...k}))},B=s=>{if(r!=="takeover"||_.current!==s.pointerId)return;let k=performance.now();if(k-p.current<14)return;p.current=k;let H=$(s.clientX,s.clientY);H&&n({type:"touch-move",pointerId:s.pointerId,...H})},G=s=>{if(_.current!==s.pointerId)return;if(_.current=null,s.currentTarget.hasPointerCapture(s.pointerId))try{s.currentTarget.releasePointerCapture(s.pointerId)}catch{}if(r!=="takeover")return;let k=$(s.clientX,s.clientY);k&&n({type:"touch-up",pointerId:s.pointerId,...k})},z=s=>{if(!L||r!=="takeover")return;let k=$(s.clientX,s.clientY);k&&(s.preventDefault(),n({type:"scroll",...k,deltaX:Math.max(-1,Math.min(1,-s.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-s.deltaY/120))}))},q=s=>{!L||r!=="takeover"||s.ctrlKey&&s.shiftKey&&s.key.toLowerCase()==="t"||s.nativeEvent.isComposing||(s.key==="Backspace"?(s.preventDefault(),n({type:"key",keyCode:67})):s.key==="Enter"?(s.preventDefault(),n({type:"key",keyCode:66})):s.key==="Escape"?(s.preventDefault(),n({type:"key",keyCode:4})):s.key==="ArrowUp"?(s.preventDefault(),n({type:"key",keyCode:19})):s.key==="ArrowDown"?(s.preventDefault(),n({type:"key",keyCode:20})):s.key==="ArrowLeft"?(s.preventDefault(),n({type:"key",keyCode:21})):s.key==="ArrowRight"?(s.preventDefault(),n({type:"key",keyCode:22})):s.key.length===1&&!s.ctrlKey&&!s.metaKey&&!s.altKey&&(s.preventDefault(),n({type:"text",text:s.key})))},Q=s=>{if(!L||r!=="takeover")return;let k=s.clipboardData.getData("text");k&&(s.preventDefault(),n({type:"clipboard-set",text:k,paste:!0}))};return R.default.createElement("div",{ref:h,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":X.width,"data-video-height":X.height,style:{cursor:L&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:s=>{r==="takeover"&&s.preventDefault()},onPointerDown:D,onPointerMove:B,onPointerUp:G,onPointerCancel:G,onWheel:z,onKeyDown:q,onPaste:Q},R.default.createElement("canvas",{ref:g,"data-testid":"dshgb-screen-canvas",style:{display:L?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),!L&&R.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:280,color:"var(--dsw-alias-label-secondary, #4f5562)"}},R.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},c==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),R.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},l||(d===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${d}`))),L&&R.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:s=>{s.stopPropagation(),v(k=>!k)}},"?"),P&&R.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:s=>s.stopPropagation()},R.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},R.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),R.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>v(!1)},"\u5173\u95ED")),R.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",R.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),A&&r==="view-only"&&L&&R.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},R.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&R.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:s=>{s.stopPropagation(),b(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var Z=be("react"),$e="/dsh-go-bridge/api",Ri="/dsh-go-bridge/ws";async function Qt(i){let e=await fetch(`${$e}${i}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function pe(i,e={}){let r=await fetch(`${$e}${i}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),n=await r.json().catch(()=>({}));if(!r.ok)throw new Error(n?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return n}var ne=null,De=!1,K=null,Pe=null,ge=0,st=new Set,at=new Set,lt=new Set;function Ne(){for(let i of st)i()}function le(i){ne=i,Ne()}function dt(){if(typeof window>"u"||ge<=0||K&&(K.readyState===WebSocket.OPEN||K.readyState===WebSocket.CONNECTING))return;let i=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${i}//${location.host}${Ri}`);e.binaryType="arraybuffer",K=e,e.onopen=()=>{De=!0,Ne()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let n of at)n(r.data);return}if(typeof r.data=="string")try{let n=JSON.parse(r.data);if(n.type==="state"&&n.state)ne=n.state,Ne();else if(n.type==="control-rejected"&&n.message)for(let o of lt)o(n.message)}catch{}},e.onclose=()=>{K===e&&(K=null),De=!1,Ne(),ge>0&&Pe===null&&(Pe=window.setTimeout(()=>{Pe=null,dt()},1200))},e.onerror=()=>{e.close()}}function Gi(){if(K){try{K.close()}catch{}K=null}dt()}function Fi(){return ge+=1,ge===1&&(Qt("/state").then(i=>{ne=i,Ne()}).catch(()=>{}),dt()),()=>{ge=Math.max(0,ge-1),ge===0&&(Pe!==null&&(window.clearTimeout(Pe),Pe=null),K?.close(),K=null,De=!1)}}function Hi(i){return at.add(i),()=>{at.delete(i)}}function Ke(i={}){let[e,r]=(0,Z.useState)(ne),[n,o]=(0,Z.useState)(De),{onControlRejected:t}=i;(0,Z.useEffect)(()=>{let p=()=>{r(ne),o(De)};st.add(p),p();let w=Fi();return()=>{st.delete(p),w()}},[]),(0,Z.useEffect)(()=>{if(t)return lt.add(t),()=>{lt.delete(t)}},[t]);let a=(0,Z.useCallback)(async()=>{let p=await Qt("/state");return le(p),p},[]),f=(0,Z.useCallback)(async()=>{let p=await pe("/reconnect");return le(p),p},[]),c=(0,Z.useCallback)(async(p,w=!0)=>{let y=await pe("/pair/usb",{...p?{serial:p}:{},enableWireless:w});return le(y),y},[]),d=(0,Z.useCallback)(async(p,w)=>{let y=await pe("/pair/wireless",{pairAddress:p.trim(),pairingCode:w.trim()});return le(y),y},[]),l=(0,Z.useCallback)(async(p={})=>{let w=await pe("/unpair",{revokeOnPhone:p.revokeOnPhone??!0,...p.bridgeInstanceId?{bridgeInstanceId:p.bridgeInstanceId}:{}});return le(w),w},[]),h=(0,Z.useCallback)(p=>{K&&K.readyState===WebSocket.OPEN&&K.send(JSON.stringify({type:"control",command:p}))},[]),g=(0,Z.useCallback)(()=>{K&&K.readyState===WebSocket.OPEN&&K.send(JSON.stringify({type:"request-keyframe"}))},[]),u=(0,Z.useCallback)(async p=>{ne&&le({...ne,controlMode:p,handoffAlert:p==="takeover"?null:ne.handoffAlert}),K&&K.readyState===WebSocket.OPEN?K.send(JSON.stringify({type:"set-control-mode",mode:p})):await pe("/control-mode",{mode:p})},[]),m=(0,Z.useCallback)(async p=>{let w=await pe("/tool-scope",{scope:p});w.state?le(w.state):ne&&le({...ne,toolScope:p})},[]),x=(0,Z.useCallback)(async p=>{let w=await pe("/quality",{preset:p});w.state&&le(w.state)},[]),_=(0,Z.useCallback)(async p=>{await pe("/display",{displayId:p}),ne&&le({...ne,activeDisplayId:p,displayFallbackAlert:null})},[]);return{state:e,wsConnected:n,registerFrameHandler:Hi,refreshState:a,reconnect:f,pairUsb:c,pairWireless:d,unpair:l,sendControl:h,requestKeyframe:g,softReconnectWs:Gi,switchControlMode:u,setToolScope:m,setQualityPreset:x,setActiveDisplay:_}}var Wi=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}];function Oi({size:i=14}){return E.default.createElement("svg",{width:i,height:i,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},E.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),E.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function zi({size:i=13}){return E.default.createElement("svg",{width:i,height:i,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},E.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function Jt(){return E.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},E.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function Zt(i){let[e,r]=(0,E.useState)(null),n=(0,E.useRef)(null),o=(0,E.useCallback)(s=>{r(s),n.current!==null&&window.clearTimeout(n.current),n.current=window.setTimeout(()=>r(null),3200)},[]),{state:t,registerFrameHandler:a,reconnect:f,pairUsb:c,pairWireless:d,unpair:l,sendControl:h,requestKeyframe:g,softReconnectWs:u,switchControlMode:m,setToolScope:x,setQualityPreset:_,setActiveDisplay:p}=Ke({onControlRejected:o}),[w,y]=(0,E.useState)(!1),[T,S]=(0,E.useState)(!1),[L,N]=(0,E.useState)(0),[A,b]=(0,E.useState)(!0),P=(0,E.useRef)(null),v=(0,E.useRef)(null),X=(0,E.useRef)(0);(0,E.useEffect)(()=>(_e(),()=>{n.current!==null&&window.clearTimeout(n.current)}),[]),(0,E.useEffect)(()=>{let s=t?.displayFallbackAlert;s&&s.at>X.current&&(X.current=s.at,o(s.reason))},[t?.displayFallbackAlert,o]);let U=t?.state??"unpaired",M=t?.controlMode??"view-only",Y=t?.toolScope??"phone-only",j=t?.qualityPreset??"balanced",$=t?.activeDisplayId??0;(0,E.useEffect)(()=>{let s=k=>{k.ctrlKey&&k.shiftKey&&k.key.toLowerCase()==="t"?(k.preventDefault(),m(M==="takeover"?"view-only":"takeover").catch(W=>{o(W instanceof Error?W.message:String(W))})):k.key==="Escape"&&y(!1)};return window.addEventListener("keydown",s),()=>window.removeEventListener("keydown",s)},[M,m,o]),(0,E.useEffect)(()=>{if(!w)return;let s=k=>{let H=k.target;P.current?.contains(H)||v.current?.contains(H)||y(!1)};return document.addEventListener("mousedown",s),()=>document.removeEventListener("mousedown",s)},[w]);let C=(0,E.useCallback)(async s=>{S(!0);try{await s()}catch(k){o(k instanceof Error?k.message:String(k))}finally{S(!1)}},[o]),D=t?.health?.deviceName||t?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",G=(t?.displays??[]).find(s=>s.id!==0&&s.isDshBackground),z=U==="ready"?`${L>0?L:t?.qualityProfile?.maxFps??30}fps${t?.rttMs!==null&&t?.rttMs!==void 0?` \xB7 ${t.rttMs}ms`:""}`:U==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":U==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",q=U==="ready"?"ready":U==="connecting"?"connecting":"idle",Q=(0,E.useCallback)(()=>{let s=`${$e}/screenshot.png?displayId=${$}&t=${Date.now()}`,k=document.createElement("a");k.href=s,k.download=`phone-screen-${Date.now()}.png`,k.target="_blank",k.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[$,o]);return E.default.createElement("div",{className:"dshgb-panel"},E.default.createElement("div",{className:"dshgb-topbar"},E.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},E.default.createElement("button",{ref:v,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":w,onClick:()=>y(s=>!s),style:{minWidth:0,maxWidth:"58%"}},E.default.createElement(Oi,{size:14}),E.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},D)),E.default.createElement("span",{className:`dshgb-status-pill ${q}`},z)),E.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,flexShrink:0}},U==="ready"&&E.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:j,disabled:T,onChange:s=>{let k=s.target.value;C(()=>_(k))}},Wi.map(s=>E.default.createElement("option",{key:s.id,value:s.id},s.label))),E.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${M==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:U!=="ready",onClick:()=>{m(M==="takeover"?"view-only":"takeover").catch(k=>{o(k instanceof Error?k.message:String(k))})}},E.default.createElement(zi,{size:13}),E.default.createElement("span",null,M==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),w&&E.default.createElement("div",{ref:P,className:"dshgb-popover",role:"menu"},E.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),E.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{C(()=>x("phone-only")),y(!1)}},E.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),Y==="phone-only"&&E.default.createElement(Jt,null)),E.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{C(()=>x("collaborate")),y(!1)}},E.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),Y==="collaborate"&&E.default.createElement(Jt,null)),E.default.createElement("div",{className:"dshgb-menu-divider"}),E.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:T,onClick:()=>{C(async()=>{await f(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),y(!1)}},E.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),U!=="unpaired"&&E.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:T,onClick:()=>{C(async()=>{await l({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),y(!1)}},E.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),E.default.createElement("div",{className:"dshgb-stage-wrap"},U==="unpaired"||U==="revoked"?E.default.createElement(bt,{state:U,devices:t?.devices??[],errorMessage:t?.errorMessage??null,statusDetail:t?.statusDetail??null,scrcpyAvailable:t?.scrcpyAvailable??!0,busy:T,onPairUsb:async(s,k)=>{await C(async()=>{await c(s,k)})},onPairWireless:async(s,k)=>{await C(async()=>{await d(s,k)})},onRefresh:async()=>{await C(async()=>{await f()})}}):E.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},E.default.createElement(Kt,{registerFrameHandler:a,controlMode:M,onSendControl:h,onRequestTakeover:()=>void m("takeover"),onRequestKeyframe:g,onSoftReconnect:u,onFpsChange:N,state:U,activeDisplayId:$,statusDetail:t?.statusDetail??null}),G&&E.default.createElement("div",{className:"dshgb-display-capsule"},E.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${$===0?"active":""}`,onClick:()=>void C(()=>p(0))},"\u4E3B\u5C4F"),E.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${$===G.id?"active":""}`,onClick:()=>void C(()=>p(G.id))},"AI \u540E\u53F0\u5C4F"))),t?.handoffAlert&&E.default.createElement("div",{className:"dshgb-stage-overlay"},E.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",t.handoffAlert.reason?` \xB7 ${t.handoffAlert.reason}`:""),E.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void m("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!t?.handoffAlert&&e&&E.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},E.default.createElement("span",null,e))),U==="ready"&&E.default.createElement("div",{className:"dshgb-bottombar"},E.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(M!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}h({type:"key",keyCode:4})}},"\u8FD4\u56DE"),E.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(M!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}h({type:"key",keyCode:3})}},"\u4E3B\u9875"),E.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(M!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}h({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),E.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(M!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let s=!A;b(s),h({type:"screen-power",on:s})}},A?"\u606F\u5C4F":"\u5524\u9192"),E.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:Q},"\u622A\u56FE")))}var I=fe(be("react"),1);var Xi={unpaired:"\u672A\u914D\u5BF9",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function ei(){let{state:i,reconnect:e,pairUsb:r,pairWireless:n,unpair:o,setToolScope:t,setQualityPreset:a}=Ke(),[f,c]=(0,I.useState)(""),[d,l]=(0,I.useState)(""),[h,g]=(0,I.useState)(!1),[u,m]=(0,I.useState)(!1),[x,_]=(0,I.useState)(null);(0,I.useEffect)(()=>{_e()},[]);let p=async S=>{m(!0),_(null);try{await S()}catch(L){_({kind:"error",text:L instanceof Error?L.message:String(L)})}finally{m(!1)}},w=i?.toolScope??"phone-only",y=i?.qualityPreset??"balanced",T=i?.pairedDevices??[];return I.default.createElement("div",{className:"dshgb-settings"},x&&I.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:x.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},I.default.createElement("span",null,x.text)),I.default.createElement("section",{className:"dshgb-settings-section"},I.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),I.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),I.default.createElement("div",{className:"dshgb-row-card"},I.default.createElement("div",null,I.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",Xi[i?.state??"unpaired"]??i?.state),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},i?.health?.deviceName?`${i.health.deviceName} \xB7 ${i.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${i.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:i?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),I.default.createElement("div",{style:{display:"flex",gap:6}},I.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:u,onClick:()=>void p(async()=>{await r(void 0,!0),_({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),I.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:u,onClick:()=>void p(async()=>{await e(),_({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),I.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:S=>{S.preventDefault(),!(!f.trim()||!d.trim()||u)&&p(async()=>{await n(f,d),c(""),l(""),_({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},I.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:f,onChange:S=>c(S.target.value)}),I.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:d,onChange:S=>l(S.target.value)}),I.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:u||!f.trim()||!d.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),I.default.createElement("section",{className:"dshgb-settings-section"},I.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),I.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(S=>I.default.createElement("button",{key:S.id,type:"button",role:"radio","aria-checked":y===S.id,className:`dshgb-segmented-btn ${y===S.id?"active":""}`,disabled:u,onClick:()=>void p(async()=>{await a(S.id),_({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${S.label}\u300D`})})},S.label)))),I.default.createElement("section",{className:"dshgb-settings-section"},I.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),I.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0D\u4F1A\u6302\u8F7D\u624B\u673A\u5DE5\u5177\u3002"),I.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},I.default.createElement("button",{type:"button",role:"radio","aria-checked":w==="phone-only",className:`dshgb-segmented-btn ${w==="phone-only"?"active":""}`,disabled:u,onClick:()=>void p(async()=>{await t("phone-only"),_({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),I.default.createElement("button",{type:"button",role:"radio","aria-checked":w==="collaborate",className:`dshgb-segmented-btn ${w==="collaborate"?"active":""}`,disabled:u,onClick:()=>void p(async()=>{await t("collaborate"),_({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),I.default.createElement("section",{className:"dshgb-settings-section"},I.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u8BBE\u5907"),T.length===0?I.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):T.map(S=>I.default.createElement("div",{key:S.bridgeInstanceId,className:"dshgb-row-card"},I.default.createElement("div",{style:{minWidth:0}},I.default.createElement("div",{style:{fontWeight:500}},S.deviceName),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},S.lastWirelessEndpoint||S.lastWlanIp||S.lastSerial||S.bridgeInstanceId)),I.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:u,onClick:()=>void p(async()=>{await o({revokeOnPhone:!0,bridgeInstanceId:S.bridgeInstanceId}),_({kind:"info",text:`\u5DF2\u89E3\u9664 ${S.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9")))),I.default.createElement("section",{className:"dshgb-settings-section"},I.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>g(S=>!S)},h?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),h&&I.default.createElement("div",{className:"dshgb-diag-box"},I.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",i?.activeSerial||"\u65E0"),I.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",i?.localBridgePort??"\u672A\u5EFA\u7ACB"),I.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",i?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",i?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),I.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",i?.rttMs!==null&&i?.rttMs!==void 0?`${i.rttMs}ms`:"-"),I.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",i?.syncedTools?.length??0))))}var ti="dsh-go-bridge",Qe="dsh-go-bridge",pt="dsh-go-bridge",Je="dsh-go-phone",ji="dsh-go";function ii({size:i=15}){return de.default.createElement("svg",{width:i,height:i,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},de.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),de.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Yi({size:i=22}){return de.default.createElement(ii,{size:i})}function qi(){return de.default.createElement(Zt,{layout:"sidebar"})}function Vi(){return de.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},de.default.createElement(ii,{size:14}),de.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function Ie(i,e){return i?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===ji}function $i(i,e){if(e)return i;let r=i.groups.filter(o=>o.id!==Je).map(o=>o.models.some(a=>a.provider===Je)?{...o,models:o.models.filter(a=>a.provider!==Je)}:o).filter(o=>o.models.length>0||i.groups.some(t=>t.id===o.id&&t.models.length===0)),n=i.routable===null?null:i.current!==null&&r.some(o=>o.id===i.current.provider&&o.models.some(t=>t.id===i.current.model));return{...i,groups:r,routable:n}}var ct=new WeakSet,ut=new WeakSet;function ft(i){let e=[],r=(n,o)=>{if(!n||typeof n.directoryFor!="function"||ct.has(n))return;ct.add(n);let t=n.directoryFor.bind(n),a=new Set,f=(d,l)=>{if(!l||!l.store||ut.has(l))return l;ut.add(l);let h=l.store.getSnapshot.bind(l.store),g=l.store.subscribe.bind(l.store),u=Object.prototype.hasOwnProperty.call(l,"load"),m=typeof l.load=="function"?l.load.bind(l):void 0,x=new Set,_,p,w,y=()=>{let b=h(),P=Ie(o,d);return w!==void 0&&_===b&&p===P||(_=b,p=P,w=$i(b,P)),w},T=()=>{if(!o.list?.getSnapshot?.().byId?.[d]?.blank||Ie(o,d))return;let P=h();if(P.current?.provider!==Je)return;let X=y().groups.find(Y=>Y.models.length>0),U=X?.models[0];if(!X||!U||typeof l.select!="function")return;let M=`${d}:${P.current.provider}/${P.current.model}`;a.has(M)||(a.add(M),l.select({provider:X.id,model:U.id}).catch(()=>{}))};l.store.getSnapshot=y,l.store.subscribe=b=>{x.add(b);let P=g(b);return()=>{x.delete(b),P()}},m&&(l.load=async()=>(await m(),y()));let S=Ie(o,d),L=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let b=Ie(o,d);if(b!==S)if(S=b,T(),typeof l.syncInputs=="function"&&!l.disposed)l.syncInputs();else for(let P of x)P()}):()=>{},N=Object.prototype.hasOwnProperty.call(l,"dispose"),A=typeof l.dispose=="function"?l.dispose.bind(l):void 0;return A&&(l.dispose=()=>{L(),A()}),e.push(()=>{L(),l.store.getSnapshot=h,l.store.subscribe=g,m&&(u?l.load=m:delete l.load),A&&(N?l.dispose=A:delete l.dispose),ut.delete(l),typeof l.syncInputs=="function"&&!l.disposed&&l.syncInputs()}),l},c=n.live?.directories?.values;if(c&&typeof c[Symbol.iterator]=="function")for(let d of c)d&&typeof d.sessionId=="string"&&(f(d.sessionId,d),typeof d.syncInputs=="function"&&!d.disposed&&d.syncInputs());n.directoryFor=d=>{let l=t(d);return f(d,l)},e.push(()=>{n.directoryFor=t,ct.delete(n)})};if(typeof i.inject=="function")i.inject(["modelDirectories","sessions"],n=>{n.modelDirectories&&n.sessions&&r(n.modelDirectories,n.sessions)});else{let n=i.get?.("modelDirectories")??i.modelDirectories,o=i.get?.("sessions")??i.sessions;n&&o&&r(n,o)}return()=>{for(let n of e)try{n()}catch{}e.length=0}}function Ki(i){let e=[],r=new Set,n=(o,t)=>{let a=()=>i.get?.("uiSession")??i.uiSession,f=()=>{let l=a()?.adapter?.current?.getSnapshot?.()?.key;if(l)return l;let h=t.list?.getSnapshot?.().byId??{};return Object.values(h).find(g=>g&&(g.retainedBy?.mainView??0)>0)?.id},c=()=>{let l=f();if(!l||!Ie(t,l)||r.has(l)||o.mounted&&o.mounted.getSnapshot()!==l)return;if((o.tabsIn?.(l)??[]).some(u=>u.kind===pt)&&(o.isExpanded?o.isExpanded():!0)){r.add(l);return}if(typeof o.openTab=="function")try{o.openTab(pt),r.add(l)}catch{}};typeof t.list?.subscribe=="function"&&e.push(t.list.subscribe(c));let d=a()?.adapter?.current;d&&typeof d.subscribe=="function"&&e.push(d.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof i.inject=="function")i.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&n(o.sidebarRight,o.sessions)});else{let o=i.get?.("sidebarRight")??i.sidebarRight,t=i.get?.("sessions")??i.sessions;o&&t&&n(o,t)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function ni(i){_e();let e=[],r=t=>{typeof t=="function"&&e.push(t)},n=t=>{typeof t.register=="function"&&r(t.register({id:Qe,kind:pt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:Yi}]}))},o=t=>{if(typeof t.inject!="function")return;let a=(f,c,d)=>{typeof t.register=="function"?r(t.inject(f,()=>t.register({name:f,...c},d))):r(t.inject(f,{...c,render:()=>de.default.createElement(d,null)}))};a("sidebar.right.pane.tab",{key:Qe},qi),a("sidebar.right.pane.tab.title",{key:Qe},Vi),a("settings.plugins.tab",{id:Qe,order:60,label:()=>"DSH Go"},ei)};typeof i.inject=="function"?(i.inject(["sidebarRightTabs"],t=>{t.sidebarRightTabs&&n(t.sidebarRightTabs)}),i.inject(["slots"],t=>{t.slots&&o(t.slots)})):(i.sidebarRightTabs&&n(i.sidebarRightTabs),i.slots&&o(i.slots)),r(ft(i)),r(Ki(i)),i.effect?.(()=>()=>{for(let t of e)try{t()}catch{}e.length=0},"dsh-go-bridge: web client")}var Qi={name:ti,apply:ni,installDshGoModelFilter:ft};return ci(Ji);})();
/*! Bundled license information:

yuv-canvas/src/depower.js:
  (**
   * Convert a ratio into a bit-shift count; for instance a ratio of 2
   * becomes a bit-shift of 1, while a ratio of 1 is a bit-shift of 0.
   *
   * @author Brooke Vibber <bvibber@pobox.com>
   * @copyright 2016-2024
   * @license MIT-style
   *
   * @param {number} ratio - the integer ratio to convert.
   * @returns {number} - number of bits to shift to multiply/divide by the ratio.
   * @throws exception if given a non-power-of-two
   *)

yuv-canvas/src/YCbCr.js:
  (**
   * Basic YCbCr->RGB conversion
   *
   * @author Brooke Vibber <bvibber@pobox.com>
   * @copyright 2014-2024
   * @license MIT-style
   *
   * @param {YUVFrame} buffer - input frame buffer
   * @param {Uint8ClampedArray} output - array to draw RGBA into
   * Assumes that the output array already has alpha channel set to opaque.
   *)
*/

    if (typeof __DshGoBridgeClientBundle === "object" && __DshGoBridgeClientBundle !== null) {
      Object.assign(exports, __DshGoBridgeClientBundle);
    }
    return module.exports;
  },
});
