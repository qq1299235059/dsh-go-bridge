window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var ci=Object.create;var xt=Object.defineProperty;var ui=Object.getOwnPropertyDescriptor;var pi=Object.getOwnPropertyNames;var fi=Object.getPrototypeOf,hi=Object.prototype.hasOwnProperty;var et=(n=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(n,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):n)(function(n){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+n+'" is not supported')});var Ge=(n,e)=>()=>(e||n((e={exports:{}}).exports,e),e.exports),gi=(n,e)=>{for(var r in e)xt(n,r,{get:e[r],enumerable:!0})},un=(n,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of pi(e))!hi.call(n,o)&&o!==r&&xt(n,o,{get:()=>e[o],enumerable:!(i=ui(e,o))||i.enumerable});return n};var $e=(n,e,r)=>(r=n!=null?ci(fi(n)):{},un(e||!n||!n.__esModule?xt(r,"default",{value:n,enumerable:!0}):r,n)),mi=n=>un(xt({},"__esModule",{value:!0}),n);var kn=Ge((yo,Tn)=>{var En={validateDimension:function(n){if(n<=0||n!==(n|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(n){if(n<0||n!==(n|0))throw"YUV plane offsets must be a non-negative integer"},format:function(n){var e=n.width,r=n.height,i=n.chromaWidth||e,o=n.chromaHeight||r,t=n.cropLeft||0,l=n.cropTop||0,u=n.cropWidth||e-t,c=n.cropHeight||r-l,h=n.displayWidth||u,m=n.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(t),this.validateOffset(l),this.validateDimension(u),this.validateDimension(c),this.validateDimension(h),this.validateDimension(m),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:t,cropTop:l,cropWidth:u,cropHeight:c,displayWidth:h,displayHeight:m}},suitableStride:function(n){En.validateDimension(n);var e=4,r=n%e;return r==0?n:n+(e-r)},allocPlane:function(n,e,r,i,o){var t,l;if(this.validateDimension(n),this.validateDimension(e),o=o||0,i=i||this.suitableStride(n),this.validateDimension(i),i<n)throw"Invalid input stride for YUV plane; must be larger than width";if(t=i*e,r){if(r.length-o<t)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";l=r.slice(o,o+t)}else l=new Uint8Array(t),i=i||this.suitableStride(n);return{bytes:l,stride:i}},lumaPlane:function(n,e,r,i){return this.allocPlane(n.width,n.height,e,r,i)},chromaPlane:function(n,e,r,i){return this.allocPlane(n.chromaWidth,n.chromaHeight,e,r,i)},frame:function(n,e,r,i){return e=e||this.lumaPlane(n),r=r||this.chromaPlane(n),i=i||this.chromaPlane(n),{format:n,y:e,u:r,v:i}},copyPlane:function(n){return{bytes:n.bytes.slice(),stride:n.stride}},copyFrame:function(n){return{format:n.format,y:this.copyPlane(n.y),u:this.copyPlane(n.u),v:this.copyPlane(n.v)}},transferables:function(n){return[n.y.bytes.buffer,n.u.bytes.buffer,n.v.bytes.buffer]}};Tn.exports=En});var It=Ge((xo,Cn)=>{(function(){"use strict";function n(e,r){throw new Error("abstract")}n.prototype.drawFrame=function(e){throw new Error("abstract")},n.prototype.clear=function(){throw new Error("abstract")},Cn.exports=n})()});var An=Ge((wo,Pn)=>{(function(){"use strict";function n(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}Pn.exports=n})()});var Nn=Ge((So,Ln)=>{(function(){"use strict";var n=An();function e(r,i){var o=r.format.width|0,t=r.format.height|0,l=n(r.format.width/r.format.chromaWidth)|0,u=n(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,h=r.u.bytes,m=r.v.bytes,y=r.y.stride|0,w=r.u.stride|0,g=r.v.stride|0,T=o<<2,C=0,P=0,S=0,F=0,L=0,E=0,N=0,M=0,p=0,x=0,v=0,_=0,f=0,R=0,V=0,Y=0,oe=0,$=0;if(l==1&&u==1)for(N=0,M=T,$=0,Y=0;Y<t;Y+=2){for(P=Y*y|0,S=P+y|0,F=$*w|0,L=$*g|0,V=0;V<o;V+=2)p=h[F++]|0,x=m[L++]|0,_=(409*x|0)-57088|0,f=(100*p|0)+(208*x|0)-34816|0,R=(516*p|0)-70912|0,v=298*c[P++]|0,i[N]=v+_>>8,i[N+1]=v-f>>8,i[N+2]=v+R>>8,N+=4,v=298*c[P++]|0,i[N]=v+_>>8,i[N+1]=v-f>>8,i[N+2]=v+R>>8,N+=4,v=298*c[S++]|0,i[M]=v+_>>8,i[M+1]=v-f>>8,i[M+2]=v+R>>8,M+=4,v=298*c[S++]|0,i[M]=v+_>>8,i[M+1]=v-f>>8,i[M+2]=v+R>>8,M+=4;N+=T,M+=T,$++}else for(E=0,Y=0;Y<t;Y++)for(oe=0,$=Y>>u,C=Y*y|0,F=$*w|0,L=$*g|0,V=0;V<o;V++)oe=V>>l,p=h[F+oe]|0,x=m[L+oe]|0,_=(409*x|0)-57088|0,f=(100*p|0)+(208*x|0)-34816|0,R=(516*p|0)-70912|0,v=298*c[C++]|0,i[E]=v+_>>8,i[E+1]=v-f>>8,i[E+2]=v+R>>8,E+=4}Ln.exports={convertYCbCr:e}})()});var Mn=Ge((Eo,Dn)=>{(function(){"use strict";var n=It(),e=Nn();function r(i){var o=this,t=i.getContext("2d"),l=null,u=null,c=null;function h(y,w){l=t.createImageData(y,w);for(var g=l.data,T=y*w*4,C=0;C<T;C+=4)g[C+3]=255}function m(y,w){u=document.createElement("canvas"),u.width=y,u.height=w,c=u.getContext("2d")}return o.drawFrame=function(w){var g=w.format;(i.width!==g.displayWidth||i.height!==g.displayHeight)&&(i.width=g.displayWidth,i.height=g.displayHeight),(l===null||l.width!=g.width||l.height!=g.height)&&h(g.width,g.height),e.convertYCbCr(w,l.data);var T=g.cropWidth!=g.displayWidth||g.cropHeight!=g.displayHeight,C;T?(u||m(g.cropWidth,g.cropHeight),C=c):C=t,C.putImageData(l,-g.cropLeft,-g.cropTop,g.cropLeft,g.cropTop,g.cropWidth,g.cropHeight),T&&t.drawImage(u,0,0,g.displayWidth,g.displayHeight)},o.clear=function(){t.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(n.prototype),Dn.exports=r})()});var Un=Ge((To,In)=>{In.exports={vertex:`precision mediump float;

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
`}});var Hn=Ge((ko,Bn)=>{(function(){"use strict";var n=It(),e=Un();function r(i){var o=this,t=r.contextForCanvas(i),l=!1;if(t===null)throw new Error("WebGL unavailable");function u(){if(l&&(y=t.getError(),y!==0))throw new Error("GL error "+y)}function c(B,I){var A=t.createShader(B);if(t.shaderSource(A,I),t.compileShader(A),!t.getShaderParameter(A,t.COMPILE_STATUS)){var G=t.getShaderInfoLog(A);throw t.deleteShader(A),new Error("GL shader compilation for "+B+" failed: "+G)}return A}var h,m,y,w=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g={},T={},C={},P,S,F,L,E,N,M,p,x,v,_;function f(B,I){return(!g[B]||I)&&(g[B]=t.createTexture()),g[B]}function R(B,I,A,G,j){var le=!g[B]||I,se=f(B,I);if(t.activeTexture(t.TEXTURE0),r.stripe){var ae=!g[B+"_temp"]||I,O=f(B+"_temp",I);t.bindTexture(t.TEXTURE_2D,O),ae?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,A/4,G,0,t.RGBA,t.UNSIGNED_BYTE,j)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,A/4,G,t.RGBA,t.UNSIGNED_BYTE,j);var ie=g[B+"_stripe"],Z=!ie||I;Z&&(ie=f(B+"_stripe",I)),t.bindTexture(t.TEXTURE_2D,ie),Z&&(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,A,1,0,t.RGBA,t.UNSIGNED_BYTE,oe(A,1)))}else t.bindTexture(t.TEXTURE_2D,se),le?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.ALPHA,A,G,0,t.ALPHA,t.UNSIGNED_BYTE,j)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,A,G,t.ALPHA,t.UNSIGNED_BYTE,j)}function V(B,I,A,G){var j=g[B];t.useProgram(m);var le=T[B];(!le||I)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,j),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,A,G,0,t.RGBA,t.UNSIGNED_BYTE,null),le=T[B]=t.createFramebuffer()),t.bindFramebuffer(t.FRAMEBUFFER,le),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,j,0);var se=g[B+"_temp"];t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,se),t.uniform1i(M,1);var ae=g[B+"_stripe"];t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,ae),t.uniform1i(N,2),t.bindBuffer(t.ARRAY_BUFFER,P),t.enableVertexAttribArray(S),t.vertexAttribPointer(S,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,L),t.enableVertexAttribArray(E),t.vertexAttribPointer(E,2,t.FLOAT,!1,0,0),t.viewport(0,0,A,G),t.drawArrays(t.TRIANGLES,0,w.length/2),t.bindFramebuffer(t.FRAMEBUFFER,null)}function Y(B,I,A){t.activeTexture(I),t.bindTexture(t.TEXTURE_2D,g[B]),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.uniform1i(t.getUniformLocation(h,B),A)}function oe(B){if(C[B])return C[B];for(var I=B,A=new Uint32Array(I),G=0;G<I;G+=4)A[G]=255,A[G+1]=65280,A[G+2]=16711680,A[G+3]=4278190080;return C[B]=new Uint8Array(A.buffer)}function $(B,I){var A=c(t.VERTEX_SHADER,B),G=c(t.FRAGMENT_SHADER,I),j=t.createProgram();if(t.attachShader(j,A),t.attachShader(j,G),t.linkProgram(j),!t.getProgramParameter(j,t.LINK_STATUS)){var le=t.getProgramInfoLog(j);throw t.deleteProgram(j),new Error("GL program linking failed: "+le)}return j}function he(){if(r.stripe){m=$(e.vertexStripe,e.fragmentStripe),F=t.getAttribLocation(m,"aPosition"),L=t.createBuffer();var B=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);t.bindBuffer(t.ARRAY_BUFFER,L),t.bufferData(t.ARRAY_BUFFER,B,t.STATIC_DRAW),E=t.getAttribLocation(m,"aTexturePosition"),N=t.getUniformLocation(m,"uStripe"),M=t.getUniformLocation(m,"uTexture")}h=$(e.vertex,e.fragment),P=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,P),t.bufferData(t.ARRAY_BUFFER,w,t.STATIC_DRAW),S=t.getAttribLocation(h,"aPosition"),p=t.createBuffer(),x=t.getAttribLocation(h,"aLumaPosition"),v=t.createBuffer(),_=t.getAttribLocation(h,"aChromaPosition")}return o.drawFrame=function(B){var I=B.format,A=!h||i.width!==I.displayWidth||i.height!==I.displayHeight;if(A&&(i.width=I.displayWidth,i.height=I.displayHeight,o.clear()),h||he(),A){var G=function(j,le,se){var ae=I.cropLeft/se,O=(I.cropLeft+I.cropWidth)/se,ie=(I.cropTop+I.cropHeight)/I.height,Z=I.cropTop/I.height,ee=new Float32Array([ae,ie,O,ie,ae,Z,ae,Z,O,ie,O,Z]);t.bindBuffer(t.ARRAY_BUFFER,j),t.bufferData(t.ARRAY_BUFFER,ee,t.STATIC_DRAW)};G(p,x,B.y.stride),G(v,_,B.u.stride*I.width/I.chromaWidth)}R("uTextureY",A,B.y.stride,I.height,B.y.bytes),R("uTextureCb",A,B.u.stride,I.chromaHeight,B.u.bytes),R("uTextureCr",A,B.v.stride,I.chromaHeight,B.v.bytes),r.stripe&&(V("uTextureY",A,B.y.stride,I.height),V("uTextureCb",A,B.u.stride,I.chromaHeight),V("uTextureCr",A,B.v.stride,I.chromaHeight)),t.useProgram(h),t.viewport(0,0,i.width,i.height),Y("uTextureY",t.TEXTURE0,0),Y("uTextureCb",t.TEXTURE1,1),Y("uTextureCr",t.TEXTURE2,2),t.bindBuffer(t.ARRAY_BUFFER,P),t.enableVertexAttribArray(S),t.vertexAttribPointer(S,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,p),t.enableVertexAttribArray(x),t.vertexAttribPointer(x,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,v),t.enableVertexAttribArray(_),t.vertexAttribPointer(_,2,t.FLOAT,!1,0,0),t.drawArrays(t.TRIANGLES,0,w.length/2)},o.clear=function(){t.viewport(0,0,i.width,i.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var t=o.TEXTURE0,l=4,u=4,c=o.createTexture(),h=new Uint8Array(l*u),m=r.stripe?l/4:l,y=r.stripe?o.RGBA:o.ALPHA,w=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(t),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,w),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,w),o.texImage2D(o.TEXTURE_2D,0,y,m,u,0,y,o.UNSIGNED_BYTE,h);var g=o.getError();return!g}else return!1},r.prototype=Object.create(n.prototype),Bn.exports=r})()});var Wn=Ge((Co,Fn)=>{(function(){"use strict";var n=It(),e=Mn(),r=Hn(),i={FrameSink:n,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,t){t=t||{};var l="webGL"in t?t.webGL:r.isAvailable();return l?new r(o,t):new e(o,t)}};Fn.exports=i})()});var cr={};gi(cr,{apply:()=>ti,default:()=>dr,isDshGoPresetId:()=>nn,name:()=>Zn});var Be=$e(et("react"),1);var s=$e(et("react"),1);var wt=`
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
  width: 248px;
  max-width: calc(100% - 20px);
  padding: 6px;
  border-radius: var(--dsw-radius-lg, 14px);
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.14));
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dshgb-popover.right {
  left: auto;
  right: 10px;
  width: 256px;
}
.dshgb-menu-item-col {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.dshgb-menu-item-sub {
  font-size: 11px;
  color: var(--dsw-alias-label-caption, #81858c);
}
.dshgb-audio-error {
  margin: 4px 6px 2px;
  padding: 6px 8px;
  border-radius: var(--dsw-radius-sm, 8px);
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 10%, transparent);
  color: var(--dsw-alias-state-warning-primary, #b45309);
  font-size: 11px;
  line-height: 1.45;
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

/* Floating in-page window (Top-Layer popover="manual" with fixed fallback) */
.dshgb-floating-window {
  position: fixed;
  margin: 0;
  padding: 0;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 14px;
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.16));
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28), 0 2px 10px rgba(0, 0, 0, 0.14);
  font-family: var(--dsw-font-family, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif);
  font-size: 13px;
  line-height: 1.45;
  box-sizing: border-box;
}
.dshgb-floating-window *,
.dshgb-floating-window *::before,
.dshgb-floating-window *::after {
  box-sizing: border-box;
}
.dshgb-floating-window::backdrop {
  background: transparent;
  pointer-events: none;
}
.dshgb-floating-header {
  height: 38px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 0 8px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
  background: var(--dsw-alias-bg-layer-1, #f7f8fa);
}
.dshgb-drag-handle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 6px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  flex-shrink: 0;
}
.dshgb-drag-handle:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.08));
  color: var(--dsw-alias-label-primary, #0f1115);
}
.dshgb-drag-handle.dragging,
.dshgb-floating-header.dragging {
  cursor: grabbing;
}
.dshgb-resize-grip {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 18px;
  height: 18px;
  cursor: nwse-resize;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 3px;
  color: var(--dsw-alias-label-caption, #81858c);
  opacity: 0.72;
}
.dshgb-resize-grip:hover {
  opacity: 1;
}
.dshgb-landscape-hint {
  position: absolute;
  top: 10px;
  left: 10px;
  z-index: 16;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 4px 10px;
  border-radius: 999px;
  background: rgba(15, 17, 21, 0.78);
  backdrop-filter: blur(8px);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #f5f7fa;
  font-size: 11.5px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
}
.dshgb-landscape-hint-action {
  border: none;
  border-radius: 999px;
  padding: 2px 9px;
  background: var(--dsw-alias-state-business-primary, #4176e6);
  color: #ffffff;
  font: inherit;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}
.dshgb-landscape-hint-close {
  border: none;
  background: transparent;
  color: rgba(255, 255, 255, 0.72);
  font-size: 13px;
  line-height: 1;
  padding: 0 4px;
  cursor: pointer;
}
.dshgb-docked-placeholder {
  flex: 1 1 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 28px 20px;
  gap: 10px;
}
.dshgb-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
`;function tt(){if(typeof document>"u")return;let n="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${n}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=n,e.textContent=wt,document.head.appendChild(e)}var q=$e(et("react"),1);function pn(n){let{state:e,devices:r,errorMessage:i,statusDetail:o,scrcpyAvailable:t,busy:l,onPairUsb:u,onPairWireless:c,onRefresh:h}=n,[m,y]=(0,q.useState)(!0),[w,g]=(0,q.useState)(""),[T,C]=(0,q.useState)(""),[P,S]=(0,q.useState)(!1),L=r.filter(E=>E.state==="device"&&E.transport==="usb")[0];return q.default.createElement("div",{className:"dshgb-onboarding"},q.default.createElement("div",{className:"dshgb-onboarding-header"},q.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),q.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),i&&q.default.createElement("div",{className:"dshgb-error-banner"},i),q.default.createElement("div",{className:"dshgb-card"},q.default.createElement("div",{className:"dshgb-card-head"},q.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),q.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),q.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),q.default.createElement("label",{className:"dshgb-checkbox-row"},q.default.createElement("input",{type:"checkbox",checked:m,onChange:E=>y(E.target.checked)}),q.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),q.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},q.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:l,onClick:()=>void u(L?.serial,m)},L?`\u4E00\u952E\u914D\u5BF9 ${L.model||L.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),q.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:l,onClick:()=>void h()},"\u5237\u65B0"))),q.default.createElement("div",{className:"dshgb-card"},q.default.createElement("div",{className:"dshgb-card-head"},q.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),q.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),q.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:E=>{E.preventDefault(),!(!w.trim()||!T.trim()||l)&&c(w,T)}},q.default.createElement("div",{style:{display:"flex",gap:6}},q.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:w,onChange:E=>g(E.target.value)}),q.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:T,onChange:E=>C(E.target.value)})),q.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:l||!w.trim()||!T.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),q.default.createElement("div",{className:"dshgb-diag-wrap"},q.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>S(E=>!E)},P?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),P&&q.default.createElement("div",{className:"dshgb-diag-box"},q.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&q.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),q.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),q.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",t?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var St=class{ctx=null;gain=null;nextPlayTime=0;enabled=!1;needsUnlock=!1;disposed=!1;onNeedsUnlockChange;constructor(e={}){this.onNeedsUnlockChange=e.onNeedsUnlockChange}setNeedsUnlock(e){this.needsUnlock!==e&&(this.needsUnlock=e,this.onNeedsUnlockChange?.(e))}ensureContext(e=48e3){if(this.disposed||typeof window>"u")return null;if(this.ctx&&this.ctx.state!=="closed")return this.ctx;let r=window.AudioContext||window.webkitAudioContext;if(!r)return null;try{let i=new r({sampleRate:e,latencyHint:"interactive"}),o=i.createGain();return o.gain.value=this.enabled?1:0,o.connect(i.destination),i.addEventListener("statechange",()=>{this.disposed||this.setNeedsUnlock(this.enabled&&i.state==="suspended")}),this.ctx=i,this.gain=o,this.nextPlayTime=0,i}catch{return null}}setEnabled(e){if(this.enabled=e,!e){if(this.nextPlayTime=0,this.gain&&this.ctx&&this.ctx.state!=="closed")try{this.gain.gain.setValueAtTime(0,this.ctx.currentTime)}catch{this.gain.gain.value=0}this.setNeedsUnlock(!1);return}if(this.gain&&this.ctx&&this.ctx.state!=="closed"){try{this.gain.gain.setValueAtTime(1,this.ctx.currentTime)}catch{this.gain.gain.value=1}this.ctx.state==="suspended"&&this.setNeedsUnlock(!0)}}async unlock(){if(this.disposed)return!1;let e=this.ensureContext(48e3);if(!e)return!1;if(e.state==="suspended")try{await e.resume()}catch{}let r=e.state==="running";return this.setNeedsUnlock(this.enabled&&!r),r}feedFrame(e){if(this.disposed||!this.enabled||e.byteLength<=14)return;let r=new DataView(e);if(r.getUint8(0)!==5)return;let i=r.getUint32(1,!1)||48e3,o=Math.max(1,Math.min(2,r.getUint32(5,!1)||2)),t=e.byteLength-14,l=o*2,u=Math.floor(t/l);if(u<=0)return;let c=this.ensureContext(i);if(!c||!this.gain)return;if(c.state==="suspended"){this.setNeedsUnlock(!0);return}let h=c.currentTime;if(this.nextPlayTime>h+.25)return;this.nextPlayTime<h+.005&&(this.nextPlayTime=h+.04);let m=c.createBuffer(o,u,i);if(o===2){let w=m.getChannelData(0),g=m.getChannelData(1),T=14;for(let C=0;C<u;C++)w[C]=r.getInt16(T,!0)/32768,g[C]=r.getInt16(T+2,!0)/32768,T+=4}else{let w=m.getChannelData(0),g=14;for(let T=0;T<u;T++)w[T]=r.getInt16(g,!0)/32768,g+=2}let y=c.createBufferSource();y.buffer=m,y.connect(this.gain);try{y.start(this.nextPlayTime),this.nextPlayTime+=u/i}catch{this.nextPlayTime=0}}dispose(){this.disposed=!0,this.enabled=!1,this.nextPlayTime=0,this.setNeedsUnlock(!1);let e=this.ctx;this.ctx=null,this.gain=null,e&&e.state!=="closed"&&e.close().catch(()=>{})}};var ze={H264:1748121140,H265:1748121141,AV1:6387249};var Ke=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function fn(n,e){return(n[e]|n[e+1]<<8|n[e+2]<<16|n[e+3]<<24)>>>0}var{AbortController:Ir}=globalThis;var{WritableStream:Et,TransformStream:Ur}=globalThis;var Fr={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},Yt=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},bi={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},vi={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},_i={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},yi={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},Ve=class n extends Yt{static ObuType=bi;static ColorPrimaries=vi;static TransferCharacteristics=_i;static MatrixCoefficients=yi;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==n.ObuType.SequenceHeader&&r.obu_type!==n.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),h=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!h){this.skip(Number(i));return}}let t;switch(r.obu_type){case n.ObuType.SequenceHeader:t=this.sequenceHeaderObu();break}let l=this.getPosition(),u=(l[0]-o[0])*8+(o[1]-l[1]);return i>0&&this.skip(Number(i)*8-u),{obu_header:r,obu_size:i,sequence_header_obu:t}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let t;return i&&(t=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:t}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,t,l=!1,u,c=!1,h=0,m=[],y=[],w=[],g=[],T=[],C,P;if(i)m[0]=0,y[0]=this.f(5),w[0]=0,g[0]=!1,T[0]=!1;else{o=!!this.f1(),o&&(t=this.timingInfo(),l=!!this.f1(),l&&(u=this.decoderModelInfo(),C=[])),c=!!this.f1(),c&&(P=[]),h=this.f(5);for(let ee=0;ee<=h;ee+=1)m[ee]=this.f(12),y[ee]=this.f(5),y[ee]>7?w[ee]=this.f1():w[ee]=0,l?(g[ee]=!!this.f1(),g[ee]&&(C[ee]=this.operatingParametersInfo(u))):g[ee]=!1,c&&(T[ee]=!!this.f1(),T[ee]&&(P[ee]=this.f(4)))}let S=this.chooseOperatingPoint();this.#t=m[S];let F=this.f(4),L=this.f(4),E=this.f(F+1),N=this.f(L+1),M=!1,p,x;i||(M=!!this.f1(),M&&(p=this.f(4),x=this.f(3)));let v=!!this.f1(),_=!!this.f1(),f=!!this.f1(),R=!1,V=!1,Y=!1,oe=!1,$=!1,he=!1,B=!1,I=!1,A=n.SelectScreenContentTools,G=!1,j=n.SelectIntegerMv,le;i||(R=!!this.f1(),V=!!this.f1(),Y=!!this.f1(),oe=!!this.f1(),$=!!this.f1(),$&&(he=!!this.f1(),B=!!this.f1()),I=!!this.f1(),I||(A=this.f1()),A>0&&(G=!!this.f1(),G||(j=this.f1())),$&&(le=this.f(3)));let se=!!this.f1(),ae=!!this.f1(),O=!!this.f1(),ie=this.colorConfig(e),Z=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:t,decoder_model_info_present_flag:l,decoder_model_info:u,initial_display_delay_present_flag:c,initial_display_delay_minus_1:P,operating_points_cnt_minus_1:h,operating_point_idc:m,seq_level_idx:y,seq_tier:w,decoder_model_present_for_this_op:g,operating_parameters_info:C,initial_display_delay_present_for_this_op:T,frame_width_bits_minus_1:F,frame_height_bits_minus_1:L,max_frame_width_minus_1:E,max_frame_height_minus_1:N,frame_id_numbers_present_flag:M,delta_frame_id_length_minus_2:p,additional_frame_id_length_minus_1:x,use_128x128_superblock:v,enable_filter_intra:_,enable_intra_edge_filter:f,enable_interintra_compound:R,enable_masked_compound:V,enable_warped_motion:Y,enable_dual_filter:oe,enable_order_hint:$,enable_jnt_comp:he,enable_ref_frame_mvs:B,seq_choose_screen_content_tools:I,seq_force_screen_content_tools:A,seq_choose_integer_mv:G,seq_force_integer_mv:j,order_hint_bits_minus_1:le,enable_superres:se,enable_cdef:ae,enable_restoration:O,color_config:ie,film_grain_params_present:Z}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),t=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:t}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let t=!1;e===1&&(t=!!this.f1());let l=!!this.f1(),u=n.ColorPrimaries.Unspecified,c=n.TransferCharacteristics.Unspecified,h=n.MatrixCoefficients.Unspecified;l&&(u=this.f(8),c=this.f(8),h=this.f(8));let m=!1,y,w,g=0,T=!1;if(t)m=!!this.f1(),y=!0,w=!0;else{if(u===n.ColorPrimaries.Bt709&&c===n.TransferCharacteristics.Srgb&&h===n.MatrixCoefficients.Identity)m=!0,y=!1,w=!1;else{switch(m=!!this.f1(),e){case 0:y=!0,w=!0;break;case 1:y=!1,w=!1;break;default:o==12?(y=!!this.f1(),y?w=!!this.f1():w=!1):(y=!0,w=!1);break}y&&w&&(g=this.f(2))}T=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:t,color_description_present_flag:l,color_primaries:u,transfer_characteristics:c,matrix_coefficients:h,color_range:m,subsampling_x:y,subsampling_y:w,chroma_sample_position:g,separate_uv_delta_q:T}}};function*Tt(n){let e=-1,r=0,i=!1;for(let o=0;o<n.length;o+=1){let t=n[o];if(i){if(t>3)throw new Error("Invalid data");i=!1;continue}if(t===0){r+=1;continue}let l=r;if(r=0,e===-1){if(l>=2&&t===1){e=o+1;continue}throw new Error("Invalid data")}if(!(l<2)){if(t===1){yield n.subarray(e,o-l),e=o+1;continue}if(l>2)throw new Error("Invalid data");switch(t){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield n.subarray(e,n.length)}var Oe=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#d(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#d(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#d(),i=this.readBytes(e);return this.#p(r),i}};var hn={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},gn={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function xi(n){let e=new Oe(n);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),t=e.peek(8),l=!!e.next(),u=!!e.next(),c=!!e.next(),h=!!e.next(),m=!!e.next(),y=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let w=e.read(8),g=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let x=e.decodeExponentialGolombNumber();if(x===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let _=[];for(let f=0;f<(x!==3?8:12);f+=1)_[f]=!!e.next(),_[f]&&f<6}}e.decodeExponentialGolombNumber();let T=e.decodeExponentialGolombNumber();if(T===0)e.decodeExponentialGolombNumber();else if(T===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let x=e.decodeExponentialGolombNumber(),v=[];for(let _=0;_<x;_+=1)v[_]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let C=e.decodeExponentialGolombNumber(),P=e.decodeExponentialGolombNumber(),S=e.next();S||e.next(),e.next();let F=!!e.next(),L,E,N,M;F?(L=e.decodeExponentialGolombNumber(),E=e.decodeExponentialGolombNumber(),N=e.decodeExponentialGolombNumber(),M=e.decodeExponentialGolombNumber()):(L=0,E=0,N=0,M=0);let p=!!e.next();return{profile_idc:o,constraint_set:t,constraint_set0_flag:l,constraint_set1_flag:u,constraint_set2_flag:c,constraint_set3_flag:h,constraint_set4_flag:m,constraint_set5_flag:y,level_idc:w,seq_parameter_set_id:g,pic_width_in_mbs_minus1:C,pic_height_in_map_units_minus1:P,frame_mbs_only_flag:S,frame_cropping_flag:F,frame_crop_left_offset:L,frame_crop_right_offset:E,frame_crop_top_offset:N,frame_crop_bottom_offset:M}}function wi(n){let e,r;for(let i of Tt(n))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function kt(n){let{sequenceParameterSet:e,pictureParameterSet:r}=wi(n),{profile_idc:i,constraint_set:o,level_idc:t,pic_width_in_mbs_minus1:l,pic_height_in_map_units_minus1:u,frame_mbs_only_flag:c,frame_crop_left_offset:h,frame_crop_right_offset:m,frame_crop_top_offset:y,frame_crop_bottom_offset:w}=xi(e),g=(l+1)*16,T=(u+1)*(2-c)*16,C=h*2,P=m*2,S=y*2,F=w*2,L=g-C-P,E=T-S-F;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:t,encodedWidth:g,encodedHeight:T,cropLeft:C,cropRight:P,cropTop:S,cropBottom:F,croppedWidth:L,croppedHeight:E}}var Yr={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function Si(n){switch(n){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Ei(n){switch(n){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Ti(n){let e=new Oe(n);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function ki(n){let e=new Oe(n),r=e.read(4),i=!!e.next(),o=!!e.next(),t=e.read(6),l=e.read(3),u=!!e.next();e.skip(16);let c=_n(e,!0,l),h=!!e.next(),m=[],y=[],w=[];for(let _=h?0:l;_<=l;_+=1)m[_]=e.decodeExponentialGolombNumber(),y[_]=e.decodeExponentialGolombNumber(),w[_]=e.decodeExponentialGolombNumber();let g=e.read(6),T=e.decodeExponentialGolombNumber(),C=[];for(let _=1;_<=T;_+=1){C[_]=[];for(let f=0;f<=g;f+=1)C[_][f]=!!e.next()}let P=!!e.next(),S,F,L,E,N,M,p,x;if(P){S=e.read(32),F=e.read(32),L=!!e.next(),L&&(E=e.decodeExponentialGolombNumber()),N=e.decodeExponentialGolombNumber(),M=[],p=[!0],x=[];for(let _=0;_<N;_+=1)M[_]=e.decodeExponentialGolombNumber(),_>0&&(p[_]=!!e.next()),x[_]=yn(e,p[_],l)}let v=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:t,vps_max_sub_layers_minus1:l,vps_temporal_id_nesting_flag:u,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:h,vps_max_dec_pic_buffering_minus1:m,vps_max_num_reorder_pics:y,vps_max_latency_increase_plus1:w,vps_max_layer_id:g,vps_num_layer_sets_minus1:T,layer_id_included_flag:C,vps_timing_info_present_flag:P,vps_num_units_in_tick:S,vps_time_scale:F,vps_poc_proportional_to_timing_flag:L,vps_num_ticks_poc_diff_one_minus1:E,vps_num_hrd_parameters:N,hrd_layer_set_idx:M,cprms_present_flag:p,hrdParameters:x,vps_extension_flag:v}}function Ci(n){let e=new Oe(n),r=e.read(4),i=e.read(3),o=!!e.next(),t=_n(e,!0,i),l=e.decodeExponentialGolombNumber(),u=e.decodeExponentialGolombNumber(),c;u===3&&(c=!!e.next());let h=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),y=!!e.next(),w,g,T,C;y&&(w=e.decodeExponentialGolombNumber(),g=e.decodeExponentialGolombNumber(),T=e.decodeExponentialGolombNumber(),C=e.decodeExponentialGolombNumber());let P=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber(),F=e.decodeExponentialGolombNumber(),L=[],E=[],N=[],M=!!e.next();for(let W=M?0:i;W<=i;W+=1)L[W]=e.decodeExponentialGolombNumber(),E[W]=e.decodeExponentialGolombNumber(),N[W]=e.decodeExponentialGolombNumber();let p=e.decodeExponentialGolombNumber(),x=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber(),_=e.decodeExponentialGolombNumber(),f=e.decodeExponentialGolombNumber(),R=e.decodeExponentialGolombNumber(),V=!!e.next(),Y,oe;V&&(Y=!!e.next(),Y&&(oe=Pi(e)));let $=!!e.next(),he=!!e.next(),B=!!e.next(),I,A,G,j,le;B&&(I=e.read(4),A=e.read(4),G=e.decodeExponentialGolombNumber(),j=e.decodeExponentialGolombNumber(),le=!!e.next());let se=e.decodeExponentialGolombNumber(),ae=[];for(let W=0;W<se;W+=1)ae[W]=Ai(e,W,se,ae);let O=!!e.next(),ie,Z,ee;if(O){ie=e.decodeExponentialGolombNumber(),Z=[],ee=[];for(let W=0;W<ie;W+=1)Z[W]=e.read(F+4),ee[W]=!!e.next()}let Le=!!e.next(),xe=!!e.next(),re=!!e.next(),Ee;re&&(Ee=Ni(e,i));let d=!!e.next(),U,z,ce,ge,b;if(d&&(U=!!e.next(),z=!!e.next(),ce=!!e.next(),ge=!!e.next(),b=e.read(4)),U)throw new Error("Not implemented");let X;z&&(X=Mi(e));let te;if(ce&&(te=Ii(e)),ge)throw new Error("Not implemented");let ne;if(b){ne=[];let W=0;for(;!e.ended;)ne[W]=!!e.next(),W+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:t,sps_seq_parameter_set_id:l,chroma_format_idc:u,separate_colour_plane_flag:c,pic_width_in_luma_samples:h,pic_height_in_luma_samples:m,conformance_window_flag:y,conf_win_left_offset:w,conf_win_right_offset:g,conf_win_top_offset:T,conf_win_bottom_offset:C,bit_depth_luma_minus8:P,bit_depth_chroma_minus8:S,log2_max_pic_order_cnt_lsb_minus4:F,sps_sub_layer_ordering_info_present_flag:M,sps_max_dec_pic_buffering_minus1:L,sps_max_num_reorder_pics:E,sps_max_latency_increase_plus1:N,log2_min_luma_coding_block_size_minus3:p,log2_diff_max_min_luma_coding_block_size:x,log2_min_luma_transform_block_size_minus2:v,log2_diff_max_min_luma_transform_block_size:_,max_transform_hierarchy_depth_inter:f,max_transform_hierarchy_depth_intra:R,scaling_list_enabled_flag:V,sps_scaling_list_data_present_flag:Y,scalingListData:oe,amp_enabled_flag:$,sample_adaptive_offset_enabled_flag:he,pcm_enabled_flag:B,pcm_sample_bit_depth_luma_minus1:I,pcm_sample_bit_depth_chroma_minus1:A,log2_min_pcm_luma_coding_block_size_minus3:G,log2_diff_max_min_pcm_luma_coding_block_size:j,pcm_loop_filter_disabled_flag:le,num_short_term_ref_pic_sets:se,shortTermRefPicSets:ae,long_term_ref_pics_present_flag:O,num_long_term_ref_pics_sps:ie,lt_ref_pic_poc_lsb_sps:Z,used_by_curr_pic_lt_sps_flag:ee,sps_temporal_mvp_enabled_flag:Le,strong_intra_smoothing_enabled_flag:xe,vui_parameters_present_flag:re,vuiParameters:Ee,sps_extension_present_flag:d,sps_range_extension_flag:U,sps_multilayer_extension_flag:z,sps_3d_extension_flag:ce,sps_scc_extension_flag:ge,sps_extension_4bits:b,spsMultilayerExtension:X,sps3dExtension:te,sps_extension_data_flag:ne}}function mn(n){let e=n.read(2),r=!!n.next(),i=n.read(5),o=n.peekBytes(4),t=[];for(let M=0;M<32;M+=1)t[M]=!!n.next();let l=n.peekBytes(6),u=!!n.next(),c=!!n.next(),h=!!n.next(),m=!!n.next(),y,w,g,T,C,P,S,F,L,E;i===4||t[4]||i===5||t[5]||i===6||t[6]||i===7||t[7]||i===8||t[8]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(y=!!n.next(),w=!!n.next(),g=!!n.next(),T=!!n.next(),C=!!n.next(),P=!!n.next(),S=!!n.next(),F=!!n.next(),L=!!n.next(),i===5||t[5]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(E=!!n.next(),n.skip(33)):n.skip(34)):i===2||t[2]?(n.skip(7),F=!!n.next(),n.skip(35)):n.skip(43);let N;return i===1||t[1]||i===2||t[2]||i===3||t[3]||i===4||t[4]||i===5||t[5]||i===9||t[9]||i===11||t[11]?N=!!n.next():n.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:t,constraintSet:l,progressive_source_flag:u,interlaced_source_flag:c,non_packed_constraint_flag:h,frame_only_constraint_flag:m,max_12bit_constraint_flag:y,max_10bit_constraint_flag:w,max_8bit_constraint_flag:g,max_422chroma_constraint_flag:T,max_420chroma_constraint_flag:C,max_monochrome_constraint_flag:P,intra_constraint_flag:S,one_picture_only_constraint_flag:F,lower_bit_rate_constraint_flag:L,max_14bit_constraint_flag:E,inbld_flag:N}}function _n(n,e,r){let i;e&&(i=mn(n));let o=n.read(8),t=[],l=[];for(let h=0;h<r;h+=1)t[h]=!!n.next(),l[h]=!!n.next();if(r>0)for(let h=r;h<8;h+=1)n.read(2);let u=[],c=[];for(let h=0;h<r;h+=1)t[h]&&(u[h]=mn(n)),l[h]&&(c[h]=n.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:t,sub_layer_level_present_flag:l,subLayerProfileTier:u,sub_layer_level_idc:c}}function Pi(n){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!n.next())n.decodeExponentialGolombNumber();else{let t=8,l=Math.min(64,1<<4+(r<<1));r>1&&(t=n.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let u=0;u<l;u+=1){let c=n.decodeExponentialGolombNumber();t=(t+c+256)%256,e[r][i][u]=t}}}return e}function Ai(n,e,r,i){let o=!1;e!==0&&(o=!!n.next());let t=0,l=!1,u=0,c=[],h=[],m=0,y=0,w=[],g=[],T=[],C=[];if(o){e===r&&(t=n.decodeExponentialGolombNumber()),l=!!n.next(),u=n.decodeExponentialGolombNumber();let P=e-(t+1),S=i[P],F=S.num_negative_pics+S.num_positive_pics;for(let f=0;f<=F;f+=1)c[f]=!!n.next(),c[f]?h[f]=!0:h[f]=!!n.next();let L=(1-2*Number(l))*(u+1),E=[],N=[],M=[],p=[],x=0;for(let f=0;f<S.num_negative_pics;f+=1)x-=S.delta_poc_s0_minus1[f]+1,E[f]=x;x=0;for(let f=0;f<S.num_positive_pics;f+=1)x+=S.delta_poc_s1_minus1[f]+1,N[f]=x;let v=0;if(S.num_positive_pics>0)for(let f=S.num_positive_pics-1;f>=0;f-=1)x=N[f]+L,x<0&&h[S.num_negative_pics+f]&&(M[v]=x,g[v]=c[S.num_negative_pics+f],v+=1);L<0&&h[F]&&(M[v]=L,g[v]=c[F],v+=1);for(let f=0;f<S.num_negative_pics;f+=1)x=E[f]+L,x<0&&h[f]&&(M[v]=x,g[v]=c[f],v+=1);m=v;let _=0;for(v=0;v<m;v+=1){let f=M[v];w[v]=-(f-_-1),_=f}if(v=0,S.num_negative_pics>0)for(let f=S.num_negative_pics-1;f>=0;f-=1)x=E[f]+L,x>0&&h[f]&&(p[v]=x,C[v]=c[f],v+=1);L>0&&h[F]&&(p[v]=L,C[v]=c[F],v+=1);for(let f=0;f<S.num_positive_pics;f+=1)x=N[f]+L,x>0&&h[S.num_negative_pics+f]&&(p[v]=x,C[v]=c[S.num_negative_pics+f],v+=1);for(y=v,_=0,v=0;v<y;v+=1){let f=p[v];T[v]=f-_-1,_=f}}else{m=n.decodeExponentialGolombNumber(),y=n.decodeExponentialGolombNumber();for(let P=0;P<m;P+=1)w[P]=n.decodeExponentialGolombNumber(),g[P]=!!n.next();for(let P=0;P<y;P+=1)T[P]=n.decodeExponentialGolombNumber(),C[P]=!!n.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:t,delta_rps_sign:l,abs_delta_rps_minus1:u,used_by_curr_pic_flag:c,use_delta_flag:h,num_negative_pics:m,num_positive_pics:y,delta_poc_s0_minus1:w,used_by_curr_pic_s0_flag:g,delta_poc_s1_minus1:T,used_by_curr_pic_s1_flag:C}}var Li={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function Ni(n,e){let r=!!n.next(),i,o,t;r&&(i=n.read(8),i===Li.Extended&&(o=n.read(16),t=n.read(16)));let l=!!n.next(),u;l&&(u=!!n.next());let c=!!n.next(),h,m,y,w,g,T;c&&(h=n.read(3),m=!!n.next(),y=!!n.next(),y&&(w=n.read(8),g=n.read(8),T=n.read(8)));let C=!!n.next(),P,S;C&&(P=n.decodeExponentialGolombNumber(),S=n.decodeExponentialGolombNumber());let F=!!n.next(),L=!!n.next(),E=!!n.next(),N=!!n.next(),M,p,x,v;N&&(M=n.decodeExponentialGolombNumber(),p=n.decodeExponentialGolombNumber(),x=n.decodeExponentialGolombNumber(),v=n.decodeExponentialGolombNumber());let _=!!n.next(),f,R,V,Y,oe,$;_&&(f=n.read(32),R=n.read(32),V=!!n.next(),V&&(Y=n.decodeExponentialGolombNumber()),oe=!!n.next(),oe&&($=yn(n,!0,e)));let he=!!n.next(),B,I,A,G,j,le,se,ae;return he&&(B=!!n.next(),I=!!n.next(),A=!!n.next(),G=n.decodeExponentialGolombNumber(),j=n.decodeExponentialGolombNumber(),le=n.decodeExponentialGolombNumber(),se=n.decodeExponentialGolombNumber(),ae=n.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:t,overscan_info_present_flag:l,overscan_appropriate_flag:u,video_signal_type_present_flag:c,video_format:h,video_full_range_flag:m,colour_description_present_flag:y,colour_primaries:w,transfer_characteristics:g,matrix_coeffs:T,chroma_loc_info_present_flag:C,chroma_sample_loc_type_top_field:P,chroma_sample_loc_type_bottom_field:S,neutral_chroma_indication_flag:F,field_seq_flag:L,frame_field_info_present_flag:E,default_display_window_flag:N,def_disp_win_left_offset:M,def_disp_win_right_offset:p,def_disp_win_top_offset:x,def_disp_win_bottom_offset:v,vui_timing_info_present_flag:_,vui_num_units_in_tick:f,vui_time_scale:R,vui_poc_proportional_to_timing_flag:V,vui_num_ticks_poc_diff_one_minus1:Y,vui_hrd_parameters_present_flag:oe,vui_hrd_parameters:$,bitstream_restriction_flag:he,tiles_fixed_structure_flag:B,motion_vectors_over_pic_boundaries_flag:I,restricted_ref_pic_lists_flag:A,min_spatial_segmentation_idc:G,max_bytes_per_pic_denom:j,max_bits_per_min_cu_denom:le,log2_max_mv_length_horizontal:se,log2_max_mv_length_vertical:ae}}function yn(n,e,r){let i,o,t,l,u,c,h,m,y,w,g,T,C;e&&(i=!!n.next(),o=!!n.next(),(i||o)&&(t=!!n.next(),t&&(l=n.read(8),u=n.read(5),c=!!n.next(),h=n.read(5)),m=n.read(4),y=n.read(4),t&&(w=n.read(4)),g=n.read(5),T=n.read(5),C=n.read(5)));let P=[],S=[],F=[],L=[],E=[],N=[],M=[];for(let p=0;p<=r;p+=1)P[p]=!!n.next(),P[p]||(S[p]=!!n.next()),S[p]?F[p]=n.decodeExponentialGolombNumber():L[p]=!!n.next(),L[p]||(E[p]=n.decodeExponentialGolombNumber()),i&&(N[p]=bn(n,p,vn(E[p]))),o&&(M[p]=bn(n,p,vn(E[p])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:t,tick_divisor_minus2:l,du_cpb_removal_delay_increment_length_minus1:u,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:h,bit_rate_scale:m,cpb_size_scale:y,cpb_size_du_scale:w,initial_cpb_removal_delay_length_minus1:g,au_cpb_removal_delay_length_minus1:T,dpb_output_delay_length_minus1:C,fixed_pic_rate_general_flag:P,fixed_pic_rate_within_cvs_flag:S,elemental_duration_in_tc_minus1:F,low_delay_hrd_flag:L,cpb_cnt_minus1:E,nalHrdParameters:N,vclHrdParameters:M}}function bn(n,e,r){let i=[],o=[],t=[],l=[],u=[];for(let c=0;c<r;c+=1)i[c]=n.decodeExponentialGolombNumber(),o[c]=n.decodeExponentialGolombNumber(),e>0&&(u[c]=!!n.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:t,bit_rate_du_value_minus1:l,cbr_flag:u}}function vn(n){return n+1}function Di(n){let e,r,i,o=0;for(let t of Tt(n)){let l=Ti(t),u={...l,data:t,rbsp:t.subarray(2)};switch(l.nal_unit_type){case 32:e=u;break;case 33:r=u;break;case 34:i=u;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function Mi(n){return{inter_view_mv_vert_constraint_flag:!!n.next()}}function Ii(n){let e=[],r=[];e[0]=!!n.next(),r[0]=!!n.next();let i=n.decodeExponentialGolombNumber(),o=!!n.next(),t=!!n.next(),l=!!n.next(),u=!!n.next();e[1]=!!n.next(),r[1]=!!n.next();let c=!!n.next(),h=n.decodeExponentialGolombNumber(),m=!!n.next(),y=!!n.next(),w=!!n.next(),g=!!n.next(),T=!!n.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:t,vsp_mc_enabled_flag:l,dbbp_enabled_flag:u,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:h,intra_contour_enabled_flag:m,intra_dc_only_wedge_enabled_flag:y,cqt_cu_part_pred_enabled_flag:w,inter_dc_only_enabled_flag:g,skip_intra_enabled_flag:T}}function xn(n){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=Di(n),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:t,profile_idc:l,profileCompatibilitySet:u,constraintSet:c},general_level_idc:h}}=ki(e.rbsp),{chroma_format_idc:m,pic_width_in_luma_samples:y,pic_height_in_luma_samples:w,conf_win_left_offset:g=0,conf_win_right_offset:T=0,conf_win_top_offset:C=0,conf_win_bottom_offset:P=0}=Ci(r.rbsp),S=Si(m),F=Ei(m),L=y-S*(g+T),E=w-F*(C+P);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:l,generalProfileCompatibilitySet:u,generalTierFlag:t,generalLevelIndex:h,generalConstraintSet:c,encodedWidth:y,encodedHeight:w,cropLeft:g,cropRight:T,cropTop:C,cropBottom:P,croppedWidth:L,croppedHeight:E}}function Rt(n){return n.toString(16).toUpperCase()}function Ct(n){return n.toString(16).toUpperCase().padStart(2,"0")}function nt(n){return n.toString(10).padStart(2,"0")}var Pt=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new Ve(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[t=0],max_frame_width_minus_1:l,max_frame_height_minus_1:u,color_config:{BitDepth:c,mono_chrome:h,subsampling_x:m,subsampling_y:y,chroma_sample_position:w,color_description_present_flag:g}}=i,T,C,P,S;g?{color_primaries:T,transfer_characteristics:C,matrix_coefficients:P,color_range:S}=i.color_config:(T=Ve.ColorPrimaries.Bt709,C=Ve.TransferCharacteristics.Bt709,P=Ve.MatrixCoefficients.Bt709,S=!1);let F=l+1,L=u+1;this.#t(F,L);let E=["av01",o.toString(16),nt(t)+(i.seq_tier[0]?"H":"M"),nt(c),h?"1":"0",(m?"1":"0")+(y?"1":"0")+w.toString(),nt(T),nt(C),nt(P),S?"1":"0"].join(".");this.#n={codec:E,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var it=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var At=class extends it{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:t,croppedHeight:l}=kt(e);return this.#e(t,l),{codec:"avc1."+Ct(r)+Ct(i)+Ct(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Lt=class extends it{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:t,generalLevelIndex:l,generalConstraintSet:u,croppedWidth:c,croppedHeight:h}=xn(e);return this.#e(c,h),{codec:["hev1",["","A","B","C"][r]+i.toString(),Rt(fn(o,0)),(t?"H":"L")+l.toString(),...Array.from(u,Rt)].join("."),codedWidth:c,codedHeight:h,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Nt=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var rt=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var wn=Symbol("undefined"),ot=class extends rt{#e=wn;addEventListener(e){return this.#e!==wn&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var Dt=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var Mt=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(t=>{t?i(t):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var Sn=new Dt(()=>new Mt,4),Xe=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#d=0;get framesSkipped(){return this.#d}#p=new ot;get sizeChanged(){return this.#p.event}#m=0;get width(){return this.#m}#b=0;get height(){return this.#b}#u;#g=!1;#c;#f;#v=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#g){this.#c&&(this.#c.close(),this.#d+=1),this.#c=o;return}this.#y(o)},error:o=>{this.#_(o)}}),this.#e){case ze.H264:this.#n=new At(this.#u,this.#h,this.#i);break;case ze.H265:this.#n=new Lt(this.#u,this.#h,this.#i);break;case ze.AV1:this.#n=new Pt(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new Et({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#x()}#_(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#y(e){try{if(this.#g=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#c){let r=this.#c;this.#c=void 0,await this.#y(r)}this.#g=!1}catch(r){this.#_(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#m=e,this.#b=r,this.#p.fire({width:e,height:r})};#x=()=>{this.#s>0&&(this.#a+=1,this.#d+=this.#s-1,this.#s=0),this.#v=requestAnimationFrame(this.#x)};async snapshot(){let e=this.#f;if(!e)return;let r=await Sn.borrow(),i=await r.capture(e);return Sn.return(r),i}dispose(){cancelAnimationFrame(this.#v),this.#u.state!=="closed"&&this.#u.close(),this.#c?.close(),this.#f?.close()}};var st=$e(kn(),1),Xn=$e(Wn(),1);var Bi={},gt,Gn=!1,jt=[],Ut=0,qt=new Map;function Ui(n,e){return qt.set(n,e),{dispose(){qt.delete(n)}}}var Bt=class extends Nt{streamId;#e=new rt;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(Ui(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){gt.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),gt.postMessage({type:"release",renderStateId:this.streamId})}};function zn(){if(gt||(gt=new Worker(new URL("./worker.js",Bi.url),{type:"module"}),gt.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":Gn=!0;for(let r of jt)r.resolve(new Bt(Ut)),Ut+=1;jt.length=0;break;case"pictureReady":qt.get(e.renderStateId)?.(e);break}})),!Gn){let e=new Ke;return jt.push(e),e.promise}let n=new Bt(Ut);return Ut+=1,Promise.resolve(n)}var Hi=()=>{};function at(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var On=class{static capabilities={h264:{maxProfile:hn.Baseline,maxLevel:gn.Level4}};#e;get renderer(){return this.#e}#t=new ot;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=at(),this.#l=new Et({write:async r=>{switch(r.type){case"configuration":await this.#d(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#d(e){if(this.dispose(),this.#a=new Ke,!this.#s){let T=at(),C={failIfMajorPerformanceCaveat:!0},P=T.getContext("webgl2",C)||T.getContext("webgl",C);this.#s=Xn.default.attach(this.#e,{webGL:!!P})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:t,cropLeft:l,cropTop:u}=kt(e);this.#i=o,this.#n=t,this.#t.fire({width:o,height:t});let c=r/2,h=i/2,m=st.default.format({width:r,height:i,chromaWidth:c,chromaHeight:h,cropLeft:l,cropTop:u,cropWidth:o,cropHeight:t,displayWidth:o,displayHeight:t}),y=await zn();this.#a.resolve(y);let w=r*i,g=w+c*h;y.onPictureReady(({data:T})=>{this.#o+=1;let C=new Uint8Array(T),P=st.default.frame(m,st.default.lumaPlane(m,C,r,0),st.default.chromaPlane(m,C,c,w),st.default.chromaPlane(m,C,c,g));this.#s.drawFrame(P)}),y.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Hi),this.#a=void 0}};var lt=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=at()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var dt=class extends lt{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var Fi=Promise.resolve();function Yn(n,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return n.getContext("webgl2",r)||n.getContext("webgl",r)}var Ye=class n extends lt{static vertexShaderSource=`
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
`;static get isSupported(){let e=at();return!!Yn(e)}#e;constructor(e,r){super(e);let i=Yn(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,n.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let t=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(t,n.fragmentShaderSource),i.compileShader(t),!i.getShaderParameter(t,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(t));let l=i.createProgram();if(i.attachShader(l,o),i.attachShader(l,t),i.linkProgram(l),!i.getProgramParameter(l,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(l));i.useProgram(l);let u=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,u),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let c=i.getAttribLocation(l,"xy");i.vertexAttribPointer(c,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(c);let h=i.createTexture();i.bindTexture(i.TEXTURE_2D,h),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),Fi}};var pe=et("react"),ut="/dsh-go-bridge/api",Wi="/dsh-go-bridge/ws";async function Rn(n){let e=await fetch(`${ut}${n}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function we(n,e={}){let r=await fetch(`${ut}${n}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var Se=null,bt=!1,me=null,ct=null,Qe=0,$t=new Set,Kt=new Set,Vt=new Set;function mt(){for(let n of $t)n()}function _e(n){Se=n,mt()}function Qt(){if(typeof window>"u"||Qe<=0||me&&(me.readyState===WebSocket.OPEN||me.readyState===WebSocket.CONNECTING))return;let n=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${n}//${location.host}${Wi}`);e.binaryType="arraybuffer",me=e,e.onopen=()=>{bt=!0,mt()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of Kt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)Se=i.state,mt();else if(i.type==="control-rejected"&&i.message)for(let o of Vt)o(i.message)}catch{}},e.onclose=()=>{me===e&&(me=null),bt=!1,mt(),Qe>0&&ct===null&&(ct=window.setTimeout(()=>{ct=null,Qt()},1200))},e.onerror=()=>{e.close()}}function Gi(){if(me){try{me.close()}catch{}me=null}Qt()}function zi(){return Qe+=1,Qe===1&&(Rn("/state").then(n=>{Se=n,mt()}).catch(()=>{}),Qt()),()=>{Qe=Math.max(0,Qe-1),Qe===0&&(ct!==null&&(window.clearTimeout(ct),ct=null),me?.close(),me=null,bt=!1)}}function Oi(n){return Kt.add(n),()=>{Kt.delete(n)}}function Ht(n={}){let[e,r]=(0,pe.useState)(Se),[i,o]=(0,pe.useState)(bt),{onControlRejected:t}=n;(0,pe.useEffect)(()=>{let p=()=>{r(Se),o(bt)};$t.add(p),p();let x=zi();return()=>{$t.delete(p),x()}},[]),(0,pe.useEffect)(()=>{if(t)return Vt.add(t),()=>{Vt.delete(t)}},[t]);let l=(0,pe.useCallback)(async()=>{let p=await Rn("/state");return _e(p),p},[]),u=(0,pe.useCallback)(async p=>{let x=await we("/connect",p?{deviceId:p}:{});return _e(x),x},[]),c=(0,pe.useCallback)(async p=>{let x=await we("/disconnect",p?{deviceId:p}:{});return _e(x),x},[]),h=(0,pe.useCallback)(async p=>{let x=await we("/active-device",{deviceId:p});return _e(x),x},[]),m=(0,pe.useCallback)(async()=>{let p=await we("/reconnect");return _e(p),p},[]),y=(0,pe.useCallback)(async()=>{let p=await we("/screen/retry");return _e(p),p},[]),w=(0,pe.useCallback)(async(p="other")=>we("/phone-run-end",{completion:p}),[]),g=(0,pe.useCallback)(async(p,x=!0)=>{let v=await we("/pair/usb",{...p?{serial:p}:{},enableWireless:x});return _e(v),v},[]),T=(0,pe.useCallback)(async(p,x)=>{let v=await we("/pair/wireless",{pairAddress:p.trim(),pairingCode:x.trim()});return _e(v),v},[]),C=(0,pe.useCallback)(async(p={})=>{let x=await we("/unpair",{revokeOnPhone:p.revokeOnPhone??!0,...p.bridgeInstanceId?{bridgeInstanceId:p.bridgeInstanceId}:{},...p.deviceId?{deviceId:p.deviceId}:{}});return _e(x),x},[]),P=(0,pe.useCallback)(p=>{me&&me.readyState===WebSocket.OPEN&&me.send(JSON.stringify({type:"control",command:p}))},[]),S=(0,pe.useCallback)(()=>{me&&me.readyState===WebSocket.OPEN&&me.send(JSON.stringify({type:"request-keyframe"}))},[]),F=(0,pe.useCallback)(async p=>{Se&&_e({...Se,controlMode:p,handoffAlert:p==="takeover"?null:Se.handoffAlert}),me&&me.readyState===WebSocket.OPEN?me.send(JSON.stringify({type:"set-control-mode",mode:p})):await we("/control-mode",{mode:p})},[]),L=(0,pe.useCallback)(async p=>{let x=await we("/tool-scope",{scope:p});x.state?_e(x.state):Se&&_e({...Se,toolScope:p})},[]),E=(0,pe.useCallback)(async p=>{let x=await we("/quality",{preset:p});x.state&&_e(x.state)},[]),N=(0,pe.useCallback)(async p=>{Se&&_e({...Se,audioMode:p,audioError:null});let x=await we("/audio",{mode:p});x.state&&_e(x.state)},[]),M=(0,pe.useCallback)(async p=>{await we("/display",{displayId:p}),Se&&_e({...Se,activeDisplayId:p,displayFallbackAlert:null})},[]);return{state:e,wsConnected:i,registerFrameHandler:Oi,refreshState:l,connect:u,disconnect:c,switchActiveDevice:h,reconnect:m,retryScreen:y,endPhoneRun:w,pairUsb:g,pairWireless:T,unpair:C,sendControl:P,requestKeyframe:S,softReconnectWs:Gi,switchControlMode:F,setToolScope:L,setQualityPreset:E,setAudioMode:N,setActiveDisplay:M}}var Xi=4;function jn(n,e){let r=n>e,i=78,o=n>0&&e>0?n/e:r?20/9:9/20,t=typeof screen<"u"?Math.max(480,screen.availWidth-80):1280,l=typeof screen<"u"?Math.max(360,screen.availHeight-80):760;if(r){let m=Math.min(820,t),y=Math.round(m/o),w=Math.min(l,Math.max(280,y+i)),g=Math.min(t,Math.round((w-i)*o));return{width:Math.max(460,g+16),height:w}}let u=Math.min(760,l),c=Math.max(360,u-i);return{width:Math.min(t,Math.max(300,Math.round(c*o)+16)),height:u}}function Yi(n){try{let e=window.getComputedStyle(document.documentElement),r=[];for(let l=0;l<e.length;l++){let u=e[l];if(u.startsWith("--dsw-")||u.startsWith("--dsh-")){let c=e.getPropertyValue(u).trim();c&&r.push(`${u}: ${c};`)}}let i=document.documentElement.getAttribute("data-theme"),o=document.documentElement.getAttribute("data-color-scheme");i&&n.documentElement.setAttribute("data-theme",i),o&&n.documentElement.setAttribute("data-color-scheme",o),document.documentElement.className&&(n.documentElement.className=document.documentElement.className);let t=n.createElement("style");t.textContent=(r.length>0?`:root { ${r.join(" ")} }
`:"")+`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: var(--dsw-alias-bg-base, #111318); color: var(--dsw-alias-label-primary, #f2f4f8); }
`+wt,n.head.appendChild(t)}catch{let e=n.createElement("style");e.textContent=`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111318; color: #f2f4f8; }
`+wt,n.head.appendChild(e)}}function Jt(){if(typeof window>"u")return!1;let n=window.documentPictureInPicture;return!!(n&&typeof n.requestWindow=="function")}async function qn(n){let e=jn(n.initialDims.width,n.initialDims.height),r=window.documentPictureInPicture,i=null;if(r&&typeof r.requestWindow=="function"?i=await r.requestWindow({width:e.width,height:e.height}):i=window.open("","dsh-go-bridge-phone-pip",`popup=yes,width=${e.width},height=${e.height},resizable=yes,scrollbars=no`),!i||!i.document)throw new Error("\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u72EC\u7ACB\u60AC\u6D6E\u5C0F\u7A97\uFF0C\u8BF7\u5141\u8BB8\u5F39\u51FA\u7A97\u53E3\u6216\u4F7F\u7528\u9875\u5185\u60AC\u6D6E\u7A97");let o=i.document;o.title=`${n.deviceTitle||"\u624B\u673A\u5C4F\u5E55"} - DSH Go`,o.body.innerHTML="",Yi(o);let t=n.controlMode,l=n.qualityPreset,u=n.audioMode,c=n.activeDisplayId,h=null,m=!0,y={...n.initialDims},w=y.width>y.height,g=null,T=0,C=!1,P=o.createElement("div");P.className="dshgb-panel dshgb-pip-root";let S=o.createElement("div");S.className="dshgb-topbar";let F=o.createElement("div");F.style.cssText="display:flex;align-items:center;gap:6px;min-width:0;flex:1;";let L=o.createElement("span");L.style.cssText="font-weight:600;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;",L.textContent=n.deviceTitle||"\u624B\u673A\u5C4F\u5E55";let E=o.createElement("span");E.className="dshgb-status-pill ready",E.textContent="\u7B49\u5F85\u89C6\u9891\u2026",F.append(L,E);let N=o.createElement("div");N.style.cssText="display:flex;align-items:center;gap:4px;flex-shrink:0;";let M=o.createElement("select");M.className="dshgb-quality-select",M.setAttribute("aria-label","\u753B\u9762\u5E27\u7387\u6863\u4F4D");for(let[d,U]of[["high","60fps"],["balanced","30fps"],["low","15fps"]]){let z=o.createElement("option");z.value=d,z.textContent=U,d===l&&(z.selected=!0),M.appendChild(z)}M.addEventListener("change",()=>{let d=M.value;l=d,n.onChangeQuality(d)});let p=o.createElement("select");p.className="dshgb-quality-select",p.setAttribute("aria-label","\u58F0\u97F3\u8F93\u51FA\u6A21\u5F0F"),p.title="\u58F0\u97F3\u8F93\u51FA\uFF08\u4EC5\u624B\u673A / \u4EC5\u7535\u8111 / \u4E24\u8FB9\u540C\u65F6 / \u4E24\u8FB9\u9759\u97F3\uFF09";for(let[d,U]of[["phone-only","\u4EC5\u624B\u673A\u58F0"],["pc-only","\u4EC5\u7535\u8111\u58F0"],["both","\u53CC\u7AEF\u540C\u65F6\u58F0"],["mute-all","\u4E24\u8FB9\u9759\u97F3"]]){let z=o.createElement("option");z.value=d,z.textContent=U,d===u&&(z.selected=!0),p.appendChild(z)}p.addEventListener("change",()=>{let d=p.value;u=d,n.onChangeAudioMode(d)});let x=o.createElement("button");x.type="button",x.className=`dshgb-ghost-btn ${t==="takeover"?"active":""}`,x.textContent=t==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",x.addEventListener("click",()=>{let d=t==="takeover"?"view-only":"takeover";t=d,I(),n.onSwitchControlMode(d)});let v=o.createElement("button");v.type="button",v.className="dshgb-ghost-btn",v.title="\u5173\u95ED\u7F6E\u9876\u5C0F\u7A97\u5E76\u6536\u56DE\u4FA7\u8FB9\u680F",v.textContent="\u6536\u56DE",v.addEventListener("click",()=>{Ee(!0)}),N.append(p,M,x,v),S.append(F,N);let _=o.createElement("div");_.className="dshgb-stage-wrap",_.style.padding="6px 8px 4px";let f=o.createElement("div");f.tabIndex=0,f.className=`dshgb-screen-stage ${t==="takeover"?"takeover":""}`,f.style.cssText="user-select:none;-webkit-user-select:none;touch-action:none;outline:none;";let R=o.createElement("canvas");R.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let V=o.createElement("img");V.draggable=!1,V.alt="\u624B\u673A\u753B\u9762",V.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let Y=o.createElement("div");Y.style.cssText="font-size:12.5px;color:var(--dsw-alias-label-secondary, #9ca3af);",Y.textContent="\u6B63\u5728\u540C\u6B65\u624B\u673A\u89C6\u9891\u6D41\u2026",f.append(R,V,Y),_.appendChild(f);let oe=o.createElement("div");oe.className="dshgb-bottombar";let $=(d,U)=>{let z=o.createElement("button");return z.type="button",z.className="dshgb-bottom-btn",z.textContent=d,z.addEventListener("click",U),z},he=d=>{t!=="takeover"&&(t="takeover",I(),n.onSwitchControlMode("takeover")),n.onSendControl({type:"key",keyCode:d})},B=$("\u606F\u5C4F",()=>{m=!m,B.textContent=m?"\u606F\u5C4F":"\u5524\u9192",n.onSendControl({type:"screen-power",on:m})});oe.append($("\u8FD4\u56DE",()=>he(4)),$("\u4E3B\u9875",()=>he(3)),$("\u591A\u4EFB\u52A1",()=>he(187)),B,$("\u622A\u56FE",()=>{let d=`${window.location.origin}${ut}/screenshot.png?displayId=${c}&t=${Date.now()}`,U=document.createElement("a");U.href=d,U.download=`phone-screen-${Date.now()}.png`,U.target="_blank",U.click()})),P.append(S,_,oe),o.body.appendChild(P);function I(){x.textContent=t==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",x.className=`dshgb-ghost-btn ${t==="takeover"?"active":""}`,f.className=`dshgb-screen-stage ${t==="takeover"?"takeover":""}`,f.style.cursor=t==="takeover"?"pointer":"default"}I();let A=null,G=null,j=null,le=0,se=performance.now();function ae(){let d=A;if(A=null,!!d){try{d.disposeSize?.()}catch{}try{d.writer.releaseLock()}catch{}try{d.decoder.dispose()}catch{}}}function O(){j&&(URL.revokeObjectURL(j),j=null),V.style.display="none"}function ie(d,U){if(d<=0||U<=0)return;y={width:d,height:U};let z=d>U;if(z!==w){w=z;let ce=jn(d,U);try{i?.resizeTo(ce.width,ce.height)}catch{}}}function Z(){if(!Xe.isSupported)return null;try{let d=Ye.isSupported?new Ye(R,!1):new dt(R),U=new Xe({codec:ze.H264,renderer:d}),z=U.sizeChanged(({width:ge,height:b})=>{ie(ge,b)}),ce=U.writable.getWriter();return A={decoder:U,writer:ce,configured:!1,waitingForKeyframe:!0,disposeSize:typeof z=="function"?z:void 0},A}catch{return null}}function ee(){ae();let d=Z();d&&G&&(d.configured=!0,d.waitingForKeyframe=!0,d.writer.write({type:"configuration",data:G.slice()}).catch(()=>ae())),n.onRequestKeyframe()}let Le=n.registerFrameHandler(d=>{if(C||d.byteLength===0)return;let U=new DataView(d),z=U.getUint8(0);if(d.byteLength===1&&z===Xi||d.byteLength<=14)return;let ce=U.getUint32(1,!1),ge=U.getUint32(5,!1),b=U.getUint8(13),X=new Uint8Array(d,14),te=performance.now();if(z===1){let ne=ce>0&&ge>0&&(ce!==y.width||ge!==y.height);ie(ce,ge);let W=X.slice(),ue=!G||G.byteLength!==W.byteLength||G.some((de,be)=>de!==W[be]);if(G=W,(ne||ue||!A)&&(ae(),Z()),!A)return;A.configured=!0,A.waitingForKeyframe=!0,O(),Y.style.display="none",R.style.display="block",A.writer.write({type:"configuration",data:W}).catch(()=>ee());return}if(z===3){ie(ce,ge);let ne=b===2?"image/jpeg":b===3?"image/webp":"image/png",W=URL.createObjectURL(new Blob([X.slice()],{type:ne}));j&&URL.revokeObjectURL(j),j=W,V.src=W,R.style.display="none",Y.style.display="none",V.style.display="block",E.textContent="\u9759\u5E27\u6A21\u5F0F";return}if(z===2){let ne=(b&1)!==0,W=A;if(!W){if(W=Z(),!W)return;if(G)W.configured=!0,W.waitingForKeyframe=!0,W.writer.write({type:"configuration",data:G.slice()}).catch(()=>ee());else{n.onRequestKeyframe();return}}if(W.waitingForKeyframe){if(!ne)return;W.waitingForKeyframe=!1}O(),Y.style.display="none",R.style.display="block";let ue=BigInt(Math.round(te))*1000n;if(W.writer.write({type:"data",keyframe:ne,pts:ue,data:X.slice()}).catch(()=>ee()),le+=1,te-se>=1e3){let de=Math.round(le*1e3/(te-se));E.textContent=`${de}fps${h!==null?` \xB7 ${h}ms`:""}`,le=0,se=te}}});function xe(d,U){let z=f.getBoundingClientRect(),{width:ce,height:ge}=y;if(z.width<=0||z.height<=0||ce<=0||ge<=0)return null;let b=Math.min(z.width/ce,z.height/ge),X=ce*b,te=ge*b,ne=z.left+(z.width-X)/2,W=z.top+(z.height-te)/2;return{x:Math.max(0,Math.min(ce-1,Math.round((d-ne)/b))),y:Math.max(0,Math.min(ge-1,Math.round((U-W)/b))),width:ce,height:ge}}f.addEventListener("contextmenu",d=>{t==="takeover"&&d.preventDefault()}),f.addEventListener("pointerdown",d=>{if(f.focus(),d.button===2){t==="takeover"&&(d.preventDefault(),n.onSendControl({type:"key",keyCode:4}));return}if(d.button!==0||t!=="takeover")return;let U=xe(d.clientX,d.clientY);U&&(f.setPointerCapture(d.pointerId),g=d.pointerId,n.onSendControl({type:"touch-down",pointerId:d.pointerId,...U}))}),f.addEventListener("pointermove",d=>{if(t!=="takeover"||g!==d.pointerId)return;let U=performance.now();if(U-T<14)return;T=U;let z=xe(d.clientX,d.clientY);z&&n.onSendControl({type:"touch-move",pointerId:d.pointerId,...z})});let re=d=>{if(g!==d.pointerId)return;if(g=null,f.hasPointerCapture(d.pointerId))try{f.releasePointerCapture(d.pointerId)}catch{}if(t!=="takeover")return;let U=xe(d.clientX,d.clientY);U&&n.onSendControl({type:"touch-up",pointerId:d.pointerId,...U})};f.addEventListener("pointerup",re),f.addEventListener("pointercancel",re),f.addEventListener("wheel",d=>{if(t!=="takeover")return;let U=xe(d.clientX,d.clientY);U&&(d.preventDefault(),n.onSendControl({type:"scroll",...U,deltaX:Math.max(-1,Math.min(1,-d.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-d.deltaY/120))}))},{passive:!1}),f.addEventListener("keydown",d=>{if(d.ctrlKey&&d.shiftKey&&d.key.toLowerCase()==="t"){d.preventDefault();let U=t==="takeover"?"view-only":"takeover";t=U,I(),n.onSwitchControlMode(U);return}t!=="takeover"||d.isComposing||(d.key==="Backspace"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:67})):d.key==="Enter"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:66})):d.key==="Escape"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:4})):d.key==="ArrowUp"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:19})):d.key==="ArrowDown"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:20})):d.key==="ArrowLeft"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:21})):d.key==="ArrowRight"?(d.preventDefault(),n.onSendControl({type:"key",keyCode:22})):d.key.length===1&&!d.ctrlKey&&!d.metaKey&&!d.altKey&&(d.preventDefault(),n.onSendControl({type:"text",text:d.key})))}),f.addEventListener("paste",d=>{if(t!=="takeover")return;let U=d.clipboardData?.getData("text");U&&(d.preventDefault(),n.onSendControl({type:"clipboard-set",text:U,paste:!0}))});function Ee(d){if(!C){if(C=!0,Le(),ae(),O(),d&&i&&!i.closed)try{i.close()}catch{}n.onClose()}}return i.addEventListener("pagehide",()=>Ee(!1),{once:!0}),i.addEventListener("beforeunload",()=>Ee(!1),{once:!0}),n.onRequestKeyframe(),{window:i,updateMeta(d){C||(d.deviceTitle&&(L.textContent=d.deviceTitle,o.title=`${d.deviceTitle} - DSH Go`),d.controlMode&&d.controlMode!==t&&(t=d.controlMode,I()),d.qualityPreset&&d.qualityPreset!==l&&(l=d.qualityPreset,M.value=d.qualityPreset),d.audioMode&&d.audioMode!==u&&(u=d.audioMode,p.value=d.audioMode),typeof d.activeDisplayId=="number"&&(c=d.activeDisplayId),d.rttMs!==void 0&&(h=d.rttMs))},close(){Ee(!0)}}}var H=$e(et("react"),1);var Ri=4,ji=1e3,qi=4e3,$i=8e3;function Ki(n){return n===2?"image/jpeg":n===3?"image/webp":"image/png"}function $n(n){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,onRequestKeyframe:t,onSoftReconnect:l,onRetryScreen:u,onFpsChange:c,onDimensionsChange:h,state:m,activeDisplayId:y,activeScreenTransport:w,scrcpyAvailable:g=!0,scrcpyServerPath:T,scrcpyAvailableReason:C,screenError:P,statusDetail:S}=n,F=(0,H.useRef)(null),L=(0,H.useRef)(null),E=(0,H.useRef)(null),N=(0,H.useRef)(null),M=(0,H.useRef)(null),p=(0,H.useRef)({width:1080,height:2400}),x=(0,H.useRef)(null),v=(0,H.useRef)(0),_=(0,H.useRef)(0),f=(0,H.useRef)({count:0,lastMark:performance.now()}),R=(0,H.useRef)(null),V=(0,H.useRef)(!1),[Y,oe]=(0,H.useState)(!1),[$,he]=(0,H.useState)(null),[B,I]=(0,H.useState)(!1),[A,G]=(0,H.useState)(!1),[j,le]=(0,H.useState)(!1),[se,ae]=(0,H.useState)({width:1080,height:2400});(0,H.useEffect)(()=>{h?.(se)},[h,se]);let O=Y||$!==null,ie=(0,H.useCallback)(()=>{M.current&&(URL.revokeObjectURL(M.current),M.current=null),he(null)},[]),Z=(0,H.useCallback)(()=>{let b=E.current;if(E.current=null,!!b){try{b.disposeSizeListener?.()}catch{}try{b.writer.releaseLock()}catch{}try{b.decoder.dispose()}catch{}}},[]),ee=(0,H.useCallback)(()=>{let b=L.current;if(!b||!Xe.isSupported)return null;try{let X=Ye.isSupported?new Ye(b,!1):new dt(b),te=new Xe({codec:ze.H264,renderer:X}),ne=te.sizeChanged(({width:de,height:be})=>{de>0&&be>0&&(p.current={width:de,height:be},ae(Te=>Te.width===de&&Te.height===be?Te:{width:de,height:be}))}),W=te.writable.getWriter(),ue={decoder:te,writer:W,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof ne=="function"?ne:void 0};return E.current=ue,ue}catch{return null}},[]),Le=(0,H.useCallback)(()=>{if(!V.current){V.current=!0;try{Z();let b=ee(),X=N.current;b&&X&&X.byteLength>0&&(b.configured=!0,b.waitingForKeyframe=!0,b.writer.write({type:"configuration",data:X.slice()}).catch(()=>{Z()})),t()}finally{V.current=!1}}},[ee,Z,t]);(0,H.useEffect)(()=>{let b=e(X=>{if(X.byteLength===0)return;let te=performance.now(),ne=new DataView(X),W=ne.getUint8(0);if(X.byteLength===1&&W===Ri){_.current=te;return}if(X.byteLength<=14||W===5)return;_.current=te;let ue=ne.getUint32(1,!1),de=ne.getUint32(5,!1),be=ne.getUint8(13),Te=new Uint8Array(X,14);if(W===1){let ke=p.current,Q=ue>0&&de>0&&(ue!==ke.width||de!==ke.height);ue>0&&de>0&&(p.current={width:ue,height:de},ae({width:ue,height:de}));let Ce=N.current,Pe=Te.slice(),je=!Ce||Ce.byteLength!==Pe.byteLength||Ce.some((Je,ye)=>Je!==Pe[ye]);N.current=Pe,(Q||je||!E.current)&&(Z(),ee());let He=E.current;if(!He)return;He.configured=!0,He.waitingForKeyframe=!0,ie(),I(!1),oe(!0),He.writer.write({type:"configuration",data:Pe}).catch(()=>{Le()});return}if(W===3){ue>0&&de>0&&(p.current={width:ue,height:de},ae({width:ue,height:de}));let ke=Ki(be),Q=new Blob([Te.slice()],{type:ke}),Ce=URL.createObjectURL(Q);if(M.current&&URL.revokeObjectURL(M.current),M.current=Ce,he(Ce),I(!1),oe(!1),f.current.count+=1,te-f.current.lastMark>=1e3){let Pe=Math.max(1,Math.round(f.current.count*1e3/(te-f.current.lastMark)));c?.(Pe),f.current={count:0,lastMark:te}}return}if(W===2){let ke=(be&1)!==0,Q=E.current;if(!Q){if(Q=ee(),!Q)return;if(N.current)Q.configured=!0,Q.waitingForKeyframe=!0,Q.writer.write({type:"configuration",data:N.current.slice()}).catch(()=>{Le()});else{t();return}}if(!Q.configured)if(N.current)Q.configured=!0,Q.waitingForKeyframe=!0,Q.writer.write({type:"configuration",data:N.current.slice()}).catch(()=>{Le()});else{t();return}if(Q.waitingForKeyframe){if(!ke)return;Q.waitingForKeyframe=!1}oe(!0),I(!1),M.current&&ie();let Ce=BigInt(Math.round(te))*1000n;if(Q.writer.write({type:"data",keyframe:ke,pts:Ce,data:Te.slice()}).catch(()=>{Le()}),f.current.count+=1,te-f.current.lastMark>=1e3){let Pe=Math.round(f.current.count*1e3/(te-f.current.lastMark));c?.(Pe),f.current={count:0,lastMark:te}}}});return()=>{b(),Z(),ie(),R.current!==null&&window.clearTimeout(R.current)}},[ie,ee,Z,c,t,Le,e]),(0,H.useEffect)(()=>{if(m!=="ready"||O){I(!1);return}let b=window.setTimeout(()=>{I(!0)},$i);return()=>window.clearTimeout(b)},[O,m]),(0,H.useEffect)(()=>{if(m!=="ready"){c?.(0),(m==="unpaired"||m==="revoked"||m==="disconnected")&&(Z(),ie(),N.current=null,oe(!1));return}_.current=performance.now();let b=window.setInterval(()=>{performance.now()-_.current>=qi&&(_.current=performance.now(),c?.(0),t(),l?.())},ji);return()=>window.clearInterval(b)},[ie,Z,c,t,l,m]),(0,H.useEffect)(()=>{r==="view-only"&&(x.current=null)},[r]);let xe=(b,X)=>{let te=F.current;if(!te)return null;let ne=te.getBoundingClientRect(),{width:W,height:ue}=p.current;if(ne.width<=0||ne.height<=0||W<=0||ue<=0)return null;let de=Math.min(ne.width/W,ne.height/ue),be=W*de,Te=ue*de,ke=ne.left+(ne.width-be)/2,Q=ne.top+(ne.height-Te)/2,Ce=Math.max(0,Math.min(W-1,Math.round((b-ke)/de))),Pe=Math.max(0,Math.min(ue-1,Math.round((X-Q)/de)));return{x:Ce,y:Pe,width:W,height:ue}},re=()=>{G(!0),R.current!==null&&window.clearTimeout(R.current),R.current=window.setTimeout(()=>G(!1),2200)},Ee=b=>{if(!O)return;if(F.current?.focus(),b.button===2){r==="takeover"&&(b.preventDefault(),i({type:"key",keyCode:4}));return}if(b.button!==0)return;if(r!=="takeover"){re();return}let X=xe(b.clientX,b.clientY);X&&(b.currentTarget.setPointerCapture(b.pointerId),x.current=b.pointerId,i({type:"touch-down",pointerId:b.pointerId,...X}))},d=b=>{if(r!=="takeover"||x.current!==b.pointerId)return;let X=performance.now();if(X-v.current<14)return;v.current=X;let te=xe(b.clientX,b.clientY);te&&i({type:"touch-move",pointerId:b.pointerId,...te})},U=b=>{if(x.current!==b.pointerId)return;if(x.current=null,b.currentTarget.hasPointerCapture(b.pointerId))try{b.currentTarget.releasePointerCapture(b.pointerId)}catch{}if(r!=="takeover")return;let X=xe(b.clientX,b.clientY);X&&i({type:"touch-up",pointerId:b.pointerId,...X})},z=b=>{if(!O||r!=="takeover")return;let X=xe(b.clientX,b.clientY);X&&(b.preventDefault(),i({type:"scroll",...X,deltaX:Math.max(-1,Math.min(1,-b.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-b.deltaY/120))}))},ce=b=>{!O||r!=="takeover"||b.ctrlKey&&b.shiftKey&&b.key.toLowerCase()==="t"||b.nativeEvent.isComposing||(b.key==="Backspace"?(b.preventDefault(),i({type:"key",keyCode:67})):b.key==="Enter"?(b.preventDefault(),i({type:"key",keyCode:66})):b.key==="Escape"?(b.preventDefault(),i({type:"key",keyCode:4})):b.key==="ArrowUp"?(b.preventDefault(),i({type:"key",keyCode:19})):b.key==="ArrowDown"?(b.preventDefault(),i({type:"key",keyCode:20})):b.key==="ArrowLeft"?(b.preventDefault(),i({type:"key",keyCode:21})):b.key==="ArrowRight"?(b.preventDefault(),i({type:"key",keyCode:22})):b.key.length===1&&!b.ctrlKey&&!b.metaKey&&!b.altKey&&(b.preventDefault(),i({type:"text",text:b.key})))},ge=b=>{if(!O||r!=="takeover")return;let X=b.clipboardData.getData("text");X&&(b.preventDefault(),i({type:"clipboard-set",text:X,paste:!0}))};return H.default.createElement("div",{ref:F,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":se.width,"data-video-height":se.height,style:{cursor:O&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:b=>{r==="takeover"&&b.preventDefault()},onPointerDown:Ee,onPointerMove:d,onPointerUp:U,onPointerCancel:U,onWheel:z,onKeyDown:ce,onPaste:ge},H.default.createElement("canvas",{ref:L,"data-testid":"dshgb-screen-canvas",style:{display:Y?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),$&&!Y&&H.default.createElement("img",{src:$,alt:"\u624B\u673A\u753B\u9762\uFF08\u964D\u7EA7\u9759\u5E27\uFF09",draggable:!1,"data-testid":"dshgb-screen-snapshot",style:{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),$&&!Y&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",left:10,right:40,padding:"6px 10px",gap:8,justifyContent:"space-between"},onClick:b=>b.stopPropagation()},H.default.createElement("span",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u964D\u7EA7\u9759\u5E27\u6A21\u5F0F",P?` \xB7 ${P}`:""),u&&H.default.createElement("button",{type:"button",className:"dshgb-btn-outline",style:{height:22,padding:"0 8px",fontSize:11,flexShrink:0},onClick:()=>u()},"\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F")),!O&&H.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},m==="ready"&&(!g||P||B)?H.default.createElement(H.default.Fragment,null,H.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-state-error-primary, #ec1313)"}},g?"\u6295\u5C4F\u89C6\u9891\u6D41\u542F\u52A8\u5F02\u5E38":"\u7F3A\u5C11\u786C\u4EF6\u6295\u5C4F\u7EC4\u4EF6 (scrcpy-server.jar)"),H.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)",wordBreak:"break-word"}},P||C||"8 \u79D2\u5185\u672A\u6536\u5230\u624B\u673A H.264 \u89C6\u9891\u5E27\uFF0C\u8BF7\u68C0\u67E5 ADB \u8FDE\u63A5\u6216\u91CD\u8BD5\u3002"),!g&&T&&H.default.createElement("div",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)",wordBreak:"break-all"}},"\u9884\u671F\u8DEF\u5F84\uFF1A",T),u&&H.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{marginTop:4,height:28,padding:"0 12px",fontSize:12},onClick:b=>{b.stopPropagation(),I(!1),u()}},"\u91CD\u8BD5\u6295\u5C4F")):H.default.createElement(H.default.Fragment,null,H.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},m==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),H.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},S||(w==="adb-snapshot"?"\u6B63\u5728\u83B7\u53D6 ADB \u964D\u7EA7\u9759\u5E27":y===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${y}`)))),O&&H.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:b=>{b.stopPropagation(),le(X=>!X)}},"?"),j&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:b=>b.stopPropagation()},H.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},H.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),H.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>le(!1)},"\u5173\u95ED")),H.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",H.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),A&&r==="view-only"&&O&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},H.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&H.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:b=>{b.stopPropagation(),G(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var Vi=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}],vt=[{id:"phone-only",shortLabel:"\u4EC5\u624B\u673A\u58F0",title:"\u4EC5\u624B\u673A\u51FA\u58F0",desc:"\u624B\u673A\u5F00 \xB7 \u7535\u8111\u5173"},{id:"pc-only",shortLabel:"\u4EC5\u7535\u8111\u58F0",title:"\u4EC5\u7535\u8111\u51FA\u58F0",desc:"\u624B\u673A\u5173 \xB7 \u7535\u8111\u5F00"},{id:"both",shortLabel:"\u53CC\u7AEF\u540C\u65F6\u58F0",title:"\u4E24\u8FB9\u540C\u65F6\u51FA\u58F0",desc:"\u624B\u673A\u5F00 \xB7 \u7535\u8111\u5F00\uFF08\u9700 Android 13+\uFF09"},{id:"mute-all",shortLabel:"\u4E24\u8FB9\u9759\u97F3",title:"\u4E24\u8FB9\u9759\u97F3",desc:"\u624B\u673A\u5173 \xB7 \u7535\u8111\u5173"}],Zt=76,Qi=280,Kn=240;function en(n){let e=typeof window<"u"?window.innerWidth:1440,r=typeof window<"u"?window.innerHeight:900,i=n.width>n.height,o=n.width>0&&n.height>0?n.width/n.height:i?20/9:9/20;if(i){let c=Math.max(420,e-48),h=Math.max(280,r-48),m=Math.min(800,c),y=Math.round((m-20)/o)+Zt;return y>h&&(y=h,m=Math.min(c,Math.round((y-Zt)*o)+20)),{left:Math.max(16,Math.round((e-m)/2)),top:Math.max(16,Math.round((r-y)/2)),width:Math.max(420,m),height:Math.max(Kn,y)}}let t=Math.max(360,r-48),l=Math.min(740,t),u=Math.min(e-32,Math.max(320,Math.round((l-Zt)*o)+20));return{left:Math.max(16,e-u-24),top:Math.max(16,Math.round((r-l)/2)),width:u,height:l}}function Ue(n,e){let r=typeof window<"u"?window.innerWidth:1440,i=typeof window<"u"?window.innerHeight:900,o=e?Math.min(260,r-16):Math.max(Qi,Math.min(n.width,r-16)),t=e?40:Math.max(Kn,Math.min(n.height,i-16)),l=Math.max(0,r-o),u=Math.max(0,i-t);return{left:Math.max(0,Math.min(n.left,l)),top:Math.max(0,Math.min(n.top,u)),width:e?n.width:o,height:e?n.height:t}}function Ji({size:n=14}){return s.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),s.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Zi({size:n=13}){return s.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function er({size:n=13}){return s.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"2",y:"3",width:"12",height:"10",rx:"1.75"}),s.default.createElement("rect",{x:"7.5",y:"7",width:"5",height:"4.25",rx:"0.9",fill:"currentColor",fillOpacity:"0.18"}))}function tr({size:n=13}){return s.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"currentColor","aria-hidden":"true"},s.default.createElement("circle",{cx:"5.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"11.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"11.5",r:"1.15"}))}function nr({muted:n=!1,size:e=13}){return s.default.createElement("svg",{width:e,height:e,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M2.5 6.2H5.2L8.6 3.3V12.7L5.2 9.8H2.5V6.2Z"}),n?s.default.createElement(s.default.Fragment,null,s.default.createElement("line",{x1:"11.2",y1:"6.2",x2:"14.2",y2:"9.8"}),s.default.createElement("line",{x1:"14.2",y1:"6.2",x2:"11.2",y2:"9.8"})):s.default.createElement(s.default.Fragment,null,s.default.createElement("path",{d:"M11.1 5.7C11.9 6.5 11.9 9.5 11.1 10.3"}),s.default.createElement("path",{d:"M12.9 4C14.5 5.6 14.5 10.4 12.9 12"})))}function Re(){return s.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function Vn(n){let[e,r]=(0,s.useState)(null),i=(0,s.useRef)(null),o=(0,s.useCallback)(a=>{r(a),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:t,registerFrameHandler:l,connect:u,disconnect:c,switchActiveDevice:h,reconnect:m,retryScreen:y,endPhoneRun:w,pairUsb:g,pairWireless:T,unpair:C,sendControl:P,requestKeyframe:S,softReconnectWs:F,switchControlMode:L,setToolScope:E,setQualityPreset:N,setAudioMode:M,setActiveDisplay:p}=Ht({onControlRejected:o}),[x,v]=(0,s.useState)(!1),[_,f]=(0,s.useState)(!1),[R,V]=(0,s.useState)(""),[Y,oe]=(0,s.useState)(""),[$,he]=(0,s.useState)(!1),[B,I]=(0,s.useState)(!1),[A,G]=(0,s.useState)(!1),[j,le]=(0,s.useState)(0),[se,ae]=(0,s.useState)(!0),[O,ie]=(0,s.useState)("sidebar"),[Z,ee]=(0,s.useState)({width:1080,height:2400}),[Le,xe]=(0,s.useState)(!1),[re,Ee]=(0,s.useState)(!1),[d,U]=(0,s.useState)(()=>en({width:1080,height:2400})),[z,ce]=(0,s.useState)(!1),[ge,b]=(0,s.useState)(!1),[X,te]=(0,s.useState)(""),ne=(0,s.useRef)(null),W=(0,s.useRef)(null),ue=(0,s.useRef)(null),de=(0,s.useRef)(null),be=(0,s.useRef)(null),Te=(0,s.useRef)(null),ke=(0,s.useRef)(null),Q=(0,s.useRef)(null),Ce=(0,s.useRef)(0),Pe=(0,s.useRef)(!1),je=(0,s.useRef)(null),He=(0,s.useRef)(null),Je=(0,s.useRef)(null),ye=(0,s.useCallback)(a=>{te(a),je.current!==null&&window.clearTimeout(je.current),je.current=window.setTimeout(()=>te(""),1100)},[]);(0,s.useEffect)(()=>(tt(),()=>{i.current!==null&&window.clearTimeout(i.current),je.current!==null&&window.clearTimeout(je.current),Q.current?.close(),Q.current=null}),[]),(0,s.useEffect)(()=>{let a=t?.displayFallbackAlert;a&&a.at>Ce.current&&(Ce.current=a.at,o(a.reason))},[t?.displayFallbackAlert,o]);let J=t?.state??"unpaired",ve=t?.controlMode??"view-only",rn=t?.toolScope??"phone-only",pt=t?.qualityPreset??"balanced",De=t?.audioMode??"phone-only",Me=t?.audioError??null,We=De==="pc-only"||De==="both",Wt=t?.activeDeviceId??null,Ne=t?.connectedDevices??[],ni=Ne.find(a=>a.isActive)??Ne[0]??null,Fe=t?.activeDisplayId??0,qe=ni?.deviceName||t?.health?.deviceName||t?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",on=Ne.filter(a=>a.state==="ready").length,Ze=Z.width>Z.height;(0,s.useEffect)(()=>{let a=new St({onNeedsUnlockChange:I});be.current=a;let k=l(K=>{a.feedFrame(K)});return()=>{k(),a.dispose(),be.current===a&&(be.current=null)}},[l]),(0,s.useEffect)(()=>{be.current?.setEnabled(J==="ready"&&We)},[We,J]),(0,s.useEffect)(()=>{Me&&Me!==Te.current?(Te.current=Me,o(Me)):Me||(Te.current=null)},[Me,o]),(0,s.useEffect)(()=>{Pe.current!==Ze&&(Pe.current=Ze,Ze||xe(!1),O==="floating"&&!re&&(U(k=>{let K=en(Z),Ae=k.left+k.width/2,Ie=k.top+k.height/2;return Ue({left:Math.round(Ae-K.width/2),top:Math.round(Ie-K.height/2),width:K.width,height:K.height},!1)}),ye(Ze?"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u6A2A\u5C4F\u5C3A\u5BF8":"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u7AD6\u5C4F\u5C3A\u5BF8")))},[ye,O,re,Ze,Z]),(0,s.useEffect)(()=>{let a=ke.current;if(a)if(O==="floating"){try{typeof a.showPopover=="function"&&!a.matches(":popover-open")&&a.showPopover()}catch{}S()}else try{typeof a.hidePopover=="function"&&a.matches(":popover-open")&&a.hidePopover()}catch{}},[O,S]),(0,s.useEffect)(()=>{if(O!=="floating")return;let a=()=>{U(k=>Ue(k,re))};return window.addEventListener("resize",a),()=>window.removeEventListener("resize",a)},[O,re]),(0,s.useEffect)(()=>{Q.current?.updateMeta({deviceTitle:qe,controlMode:ve,qualityPreset:pt,audioMode:De,activeDisplayId:Fe,rttMs:t?.rttMs??null})},[Fe,De,ve,qe,pt,t?.rttMs]),(0,s.useEffect)(()=>{(J==="unpaired"||J==="revoked"||J==="disconnected")&&(Q.current&&(Q.current.close(),Q.current=null),O!=="sidebar"&&ie("sidebar"))},[O,J]),(0,s.useEffect)(()=>{let a=k=>{k.ctrlKey&&k.shiftKey&&k.key.toLowerCase()==="t"?(k.preventDefault(),L(ve==="takeover"?"view-only":"takeover").catch(Ae=>{o(Ae instanceof Error?Ae.message:String(Ae))})):k.key==="Escape"&&(v(!1),he(!1),b(!1))};return window.addEventListener("keydown",a),()=>window.removeEventListener("keydown",a)},[ve,L,o]),(0,s.useEffect)(()=>{if(!x&&!$)return;let a=k=>{let K=k.target;x&&!ne.current?.contains(K)&&!W.current?.contains(K)&&v(!1),$&&!ue.current?.contains(K)&&!de.current?.contains(K)&&he(!1)};return document.addEventListener("mousedown",a),()=>document.removeEventListener("mousedown",a)},[$,x]);let fe=(0,s.useCallback)(async a=>{G(!0);try{await a()}catch(k){o(k instanceof Error?k.message:String(k))}finally{G(!1)}},[o]),_t=(0,s.useCallback)(()=>{Q.current&&(Q.current.close(),Q.current=null),Ee(!1),U(en(Z)),ie("floating"),ye("\u5DF2\u5F39\u51FA\u9875\u5185\u624B\u673A\u60AC\u6D6E\u7A97")},[ye,Z]),yt=(0,s.useCallback)(()=>{Q.current&&(Q.current.close(),Q.current=null),Ee(!1),ie("sidebar"),window.setTimeout(()=>S(),40),ye("\u624B\u673A\u5C4F\u5E55\u5DF2\u6536\u56DE\u4FA7\u8FB9\u680F")},[ye,S]),ft=(0,s.useCallback)(async a=>{(a==="pc-only"||a==="both")&&be.current?.unlock(),await fe(async()=>{await M(a);let k=vt.find(K=>K.id===a);k&&o(`\u58F0\u97F3\u8F93\u51FA\u5DF2\u5207\u6362\uFF1A${k.title}\uFF08${k.desc}\uFF09`)})},[fe,M,o]),Gt=(0,s.useCallback)(async()=>{if(We&&be.current?.unlock(),Q.current){try{Q.current.window.focus()}catch{}return}try{let a=await qn({deviceTitle:qe,controlMode:ve,qualityPreset:pt,audioMode:De,activeDisplayId:Fe,initialDims:Z,registerFrameHandler:l,onSendControl:P,onSwitchControlMode:L,onChangeQuality:N,onChangeAudioMode:ft,onRequestKeyframe:S,onClose:()=>{Q.current=null,ie(k=>k==="pip"?"sidebar":k),window.setTimeout(()=>S(),50)}});Q.current=a,ie("pip"),ye("\u5DF2\u6253\u5F00\u72EC\u7ACB\u7F6E\u9876\u5C0F\u7A97")}catch(a){o(a instanceof Error?a.message:String(a))}},[Fe,ye,De,ve,qe,ft,We,pt,l,S,P,N,o,L,Z]),ii=a=>{let k=a.target,K=k?.closest("button, input, select, textarea, a"),Ae=!!k?.closest(".dshgb-drag-handle");if(a.button!==0||K&&!Ae)return;let Ie=ke.current;if(!Ie)return;let ht=Ie.getBoundingClientRect();He.current={pointerId:a.pointerId,startX:a.clientX,startY:a.clientY,offsetX:a.clientX-ht.left,offsetY:a.clientY-ht.top,moved:!1};try{a.currentTarget.setPointerCapture(a.pointerId)}catch{}},ri=a=>{let k=He.current;!k||k.pointerId!==a.pointerId||!k.moved&&Math.hypot(a.clientX-k.startX,a.clientY-k.startY)<4||(k.moved||(k.moved=!0,ce(!0)),U(K=>Ue({...K,left:Math.round(a.clientX-k.offsetX),top:Math.round(a.clientY-k.offsetY)},re)))},zt=a=>{He.current?.pointerId===a.pointerId&&(He.current=null,ce(!1))},oi=a=>{let k=a.shiftKey?48:16;a.key==="ArrowLeft"?(a.preventDefault(),U(K=>Ue({...K,left:K.left-k},re)),ye("\u60AC\u6D6E\u7A97\u5DF2\u5411\u5DE6\u79FB\u52A8")):a.key==="ArrowRight"?(a.preventDefault(),U(K=>Ue({...K,left:K.left+k},re)),ye("\u60AC\u6D6E\u7A97\u5DF2\u5411\u53F3\u79FB\u52A8")):a.key==="ArrowUp"?(a.preventDefault(),U(K=>Ue({...K,top:K.top-k},re)),ye("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0A\u79FB\u52A8")):a.key==="ArrowDown"&&(a.preventDefault(),U(K=>Ue({...K,top:K.top+k},re)),ye("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0B\u79FB\u52A8"))},si=a=>{if(!(a.button!==0||re)){a.stopPropagation(),Je.current={pointerId:a.pointerId,startX:a.clientX,startY:a.clientY,startW:d.width,startH:d.height};try{a.currentTarget.setPointerCapture(a.pointerId)}catch{}}},ai=a=>{let k=Je.current;if(!k||k.pointerId!==a.pointerId)return;let K=k.startW+(a.clientX-k.startX),Ae=k.startH+(a.clientY-k.startY);U(Ie=>Ue({...Ie,width:Math.round(K),height:Math.round(Ae)},!1))},sn=a=>{Je.current?.pointerId===a.pointerId&&(Je.current=null)},Ot=a=>{let k=typeof window<"u"?window.innerWidth:1440,K=typeof window<"u"?window.innerHeight:900;U(Ae=>{let Ie=re?240:Ae.width,ht=re?40:Ae.height,di=a==="center"?{left:Math.round((k-Ie)/2),top:Math.round((K-ht)/2)}:a==="top-right"?{left:k-Ie-20,top:20}:{left:k-Ie-20,top:K-ht-20};return Ue({...Ae,...di},re)}),ye(a==="center"?"\u60AC\u6D6E\u7A97\u5DF2\u5C45\u4E2D":a==="top-right"?"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0A\u89D2":"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0B\u89D2")},Xt=(t?.displays??[]).find(a=>a.id!==0&&a.isDshBackground),an=J==="ready"?`${j>0?j:t?.qualityProfile?.maxFps??30}fps${t?.rttMs!==null&&t?.rttMs!==void 0?` \xB7 ${t.rttMs}ms`:""}`:J==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":J==="disconnected"?"\u5DF2\u65AD\u5F00":J==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",ln=J==="ready"?"ready":J==="connecting"?"connecting":"idle",li=(0,s.useCallback)(()=>{let a=`${ut}/screenshot.png?displayId=${Fe}&t=${Date.now()}`,k=document.createElement("a");k.href=a,k.download=`phone-screen-${Date.now()}.png`,k.target="_blank",k.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[Fe,o]),dn=()=>s.default.createElement("div",{className:"dshgb-bottombar"},s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(ve!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}P({type:"key",keyCode:4})}},"\u8FD4\u56DE"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(ve!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}P({type:"key",keyCode:3})}},"\u4E3B\u9875"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(ve!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}P({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(ve!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let a=!se;ae(a),P({type:"screen-power",on:a})}},se?"\u606F\u5C4F":"\u5524\u9192"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:li},"\u622A\u56FE")),cn=a=>s.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},s.default.createElement($n,{registerFrameHandler:l,controlMode:ve,onSendControl:P,onRequestTakeover:()=>void L("takeover"),onRequestKeyframe:S,onSoftReconnect:F,onRetryScreen:()=>{fe(async()=>{await y()})},onFpsChange:le,onDimensionsChange:ee,state:J,activeDisplayId:Fe,activeScreenTransport:t?.activeScreenTransport??null,scrcpyAvailable:t?.scrcpyAvailable??!0,scrcpyServerPath:t?.scrcpyServerPath,scrcpyAvailableReason:t?.scrcpyAvailableReason??null,screenError:t?.screenError??null,statusDetail:t?.statusDetail??null}),!a&&J==="ready"&&Ze&&!Le&&s.default.createElement("div",{className:"dshgb-landscape-hint",onClick:k=>k.stopPropagation()},s.default.createElement("span",null,"\u6A2A\u5C4F\u753B\u9762"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-action",onClick:()=>_t()},"\u5F39\u51FA\u60AC\u6D6E\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-close","aria-label":"\u5173\u95ED\u6A2A\u5C4F\u63D0\u793A",onClick:()=>xe(!0)},"\xD7")),Xt&&s.default.createElement("div",{className:"dshgb-display-capsule"},s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Fe===0?"active":""}`,onClick:()=>void fe(()=>p(0))},"\u4E3B\u5C4F"),s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Fe===Xt.id?"active":""}`,onClick:()=>void fe(()=>p(Xt.id))},"AI \u540E\u53F0\u5C4F")));return s.default.createElement("div",{className:"dshgb-panel"},s.default.createElement("div",{className:"dshgb-sr-only","aria-live":"polite"},X),s.default.createElement("div",{className:"dshgb-topbar"},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},s.default.createElement("button",{ref:W,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":x,onClick:()=>v(a=>!a),style:{minWidth:0,maxWidth:"56%"}},s.default.createElement(Ji,{size:14}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},qe),Ne.length>1&&s.default.createElement("span",{style:{fontSize:10.5,padding:"0 5px",borderRadius:999,background:"var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.1))",flexShrink:0},title:`\u5DF2\u914D\u7F6E ${Ne.length} \u53F0\u624B\u673A\uFF0C\u5176\u4E2D ${on} \u53F0\u5728\u7EBF`},on,"/",Ne.length)),s.default.createElement("span",{className:`dshgb-status-pill ${ln}`},an)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:3,flexShrink:0}},J==="ready"&&s.default.createElement("button",{ref:de,type:"button",className:`dshgb-ghost-btn ${We?"active":""}`,"aria-haspopup":"menu","aria-expanded":$,"aria-label":"\u58F0\u97F3\u8F93\u51FA\u83DC\u5355",title:`\u58F0\u97F3\u8F93\u51FA\uFF1A${vt.find(a=>a.id===De)?.title??"\u4EC5\u624B\u673A\u51FA\u58F0"}`,style:{padding:"0 6px"},onClick:()=>{v(!1),he(a=>!a)}},s.default.createElement(nr,{muted:!We,size:13})),J==="ready"&&s.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:pt,disabled:A,onChange:a=>{let k=a.target.value;fe(()=>N(k))}},Vi.map(a=>s.default.createElement("option",{key:a.id,value:a.id},a.label))),J==="ready"&&s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${O!=="sidebar"?"active":""}`,title:O==="sidebar"?"\u5F39\u51FA\u9875\u5185\u60AC\u6D6E\u7A97\uFF08\u6A2A\u5C4F\u66F4\u6E05\u6670\uFF09":"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:()=>{O==="sidebar"?_t():yt()}},s.default.createElement(er,{size:13}),s.default.createElement("span",null,O==="sidebar"?"\u60AC\u6D6E":"\u6536\u56DE")),s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${ve==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:J!=="ready",onClick:()=>{L(ve==="takeover"?"view-only":"takeover").catch(k=>{o(k instanceof Error?k.message:String(k))})}},s.default.createElement(Zi,{size:13}),s.default.createElement("span",null,ve==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),$&&J==="ready"&&s.default.createElement("div",{ref:ue,className:"dshgb-popover right",role:"menu","aria-label":"\u58F0\u97F3\u8F93\u51FA\u83DC\u5355"},s.default.createElement("div",{className:"dshgb-menu-section"},"\u58F0\u97F3\u8F93\u51FA\uFF08\u624B\u673A / \u7535\u8111\uFF09"),vt.map(a=>s.default.createElement("button",{key:a.id,type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{he(!1),ft(a.id)}},s.default.createElement("span",{className:"dshgb-menu-item-col"},s.default.createElement("span",null,a.title),s.default.createElement("span",{className:"dshgb-menu-item-sub"},a.desc)),De===a.id&&s.default.createElement(Re,null))),Me&&s.default.createElement("div",{className:"dshgb-audio-error"},Me)),x&&s.default.createElement("div",{ref:ne,className:"dshgb-popover",role:"menu"},Ne.length>0&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-menu-section"},"\u5DF2\u914D\u5BF9\u624B\u673A",Ne.length>1?"\uFF08\u70B9\u51FB\u5207\u6362\u6295\u5C4F\uFF09":""),Ne.map(a=>{let k=a.state==="ready"?"#16a34a":a.state==="connecting"?"#d97706":"#9ca3af",K=a.state==="ready"?`${a.transport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${a.syncedToolsCount} \u5DE5\u5177`:a.state==="connecting"?"\u8FDE\u63A5\u4E2D\u2026":"\u5DF2\u65AD\u5F00";return s.default.createElement("div",{key:a.deviceId,style:{display:"flex",alignItems:"center",gap:4}},s.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{flex:1,minWidth:0},onClick:()=>{a.deviceId!==Wt&&fe(async()=>{await h(a.deviceId),o(`\u5DF2\u5207\u6362\u6295\u5C4F\u81F3\u300C${a.deviceName}\u300D`)}),v(!1)}},s.default.createElement("span",{className:"dshgb-menu-item-col",style:{flex:1}},s.default.createElement("span",{style:{display:"flex",alignItems:"center",gap:5}},s.default.createElement("span",{style:{width:6,height:6,borderRadius:999,background:k,flexShrink:0}}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},a.deviceName)),s.default.createElement("span",{className:"dshgb-menu-item-sub"},K," \xB7 Subagent: phone_agent_",a.deviceSlug)),a.deviceId===Wt&&s.default.createElement(Re,null)))}),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-business-primary, #4176e6)"},onClick:()=>{v(!1),f(!0)}},s.default.createElement("span",null,"+ \u6DFB\u52A0\u53E6\u4E00\u53F0\u624B\u673A\u2026")),s.default.createElement("div",{className:"dshgb-menu-divider"})),s.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{fe(()=>E("phone-only")),v(!1)}},s.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),rn==="phone-only"&&s.default.createElement(Re,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{fe(()=>E("collaborate")),v(!1)}},s.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),rn==="collaborate"&&s.default.createElement(Re,null)),J==="ready"&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-menu-divider"}),s.default.createElement("div",{className:"dshgb-menu-section"},"\u7A97\u53E3\u6A21\u5F0F"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{yt(),v(!1)}},s.default.createElement("span",null,"\u53F3\u4FA7\u8FB9\u680F\u505C\u9760"),O==="sidebar"&&s.default.createElement(Re,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{_t(),v(!1)}},s.default.createElement("span",null,"\u9875\u5185\u81EA\u7531\u60AC\u6D6E\u7A97"),O==="floating"&&s.default.createElement(Re,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{Gt(),v(!1)}},s.default.createElement("span",null,Jt()?"\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"),O==="pip"&&s.default.createElement(Re,null)),s.default.createElement("div",{className:"dshgb-menu-divider"}),s.default.createElement("div",{className:"dshgb-menu-section"},"\u58F0\u97F3\u8F93\u51FA"),vt.map(a=>s.default.createElement("button",{key:a.id,type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{v(!1),ft(a.id)}},s.default.createElement("span",{className:"dshgb-menu-item-col"},s.default.createElement("span",null,a.title),s.default.createElement("span",{className:"dshgb-menu-item-sub"},a.desc)),De===a.id&&s.default.createElement(Re,null))),Me&&s.default.createElement("div",{className:"dshgb-audio-error"},Me)),s.default.createElement("div",{className:"dshgb-menu-divider"}),J==="disconnected"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{fe(async()=>{await u(),o("\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026")}),v(!1)}},s.default.createElement("span",null,"\u8FDE\u63A5\u624B\u673A")),(J==="ready"||J==="connecting")&&s.default.createElement(s.default.Fragment,null,s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{fe(async()=>{await y(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F")}),v(!1)}},s.default.createElement("span",null,"\u91CD\u8BD5\u6295\u5C4F\u6D41")),J==="ready"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{fe(async()=>{await w("other"),o("\u5DF2\u901A\u77E5\u624B\u673A\u7AEF\u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761")}),v(!1)}},s.default.createElement("span",null,"\u5173\u95ED\u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{fe(async()=>{await m(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),v(!1)}},s.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:A,onClick:()=>{fe(async()=>{await c(),o("\u5DF2\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09")}),v(!1)}},s.default.createElement("span",null,"\u65AD\u5F00\u8FDE\u63A5"))),J!=="unpaired"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:A,onClick:()=>{fe(async()=>{await C({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),v(!1)}},s.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),_&&s.default.createElement("div",{className:"dshgb-popover",style:{width:290,padding:10}},s.default.createElement("div",{style:{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}},s.default.createElement("span",{style:{fontWeight:600,fontSize:13}},"\u6DFB\u52A0\u65B0\u624B\u673A\uFF08\u591A\u624B\u673A\u5E76\u53D1\uFF09"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,padding:"0 6px"},onClick:()=>f(!1)},"\xD7")),s.default.createElement("p",{style:{fontSize:11.5,color:"var(--dsw-alias-label-tertiary, #61666b)",margin:"0 0 8px"}},"\u65B0\u624B\u673A\u4F1A\u4E0E\u5DF2\u8FDE\u63A5\u8BBE\u5907\u5E76\u884C\u5DE5\u4F5C\uFF0C\u5DE5\u5177\u4E0E\u4E13\u5C5E Subagent \u6309\u8BBE\u5907\u540D\u4E25\u683C\u9694\u79BB\u3002"),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{width:"100%",marginBottom:8},disabled:A,onClick:()=>{fe(async()=>{await g(void 0,!0),f(!1),o("\u65B0 USB \u624B\u673A\u5DF2\u914D\u5BF9\u5E76\u8BBE\u4E3A\u5F53\u524D\u6295\u5C4F")})}},"\u68C0\u6D4B\u5E76\u914D\u5BF9\u65B0 USB \u624B\u673A"),s.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:6},onSubmit:a=>{a.preventDefault(),!(!R.trim()||!Y.trim()||A)&&fe(async()=>{await T(R,Y),V(""),oe(""),f(!1),o("\u65B0\u65E0\u7EBF\u624B\u673A\u5DF2\u914D\u5BF9\u5E76\u8BBE\u4E3A\u5F53\u524D\u6295\u5C4F")})}},s.default.createElement("input",{className:"dshgb-input",placeholder:"\u65E0\u7EBF\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.9:37123)",value:R,onChange:a=>V(a.target.value)}),s.default.createElement("div",{style:{display:"flex",gap:6}},s.default.createElement("input",{className:"dshgb-input",style:{flex:1},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:Y,onChange:a=>oe(a.target.value)}),s.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:A||!R.trim()||!Y.trim()},"\u65E0\u7EBF\u914D\u5BF9")))),s.default.createElement("div",{className:"dshgb-stage-wrap"},J==="unpaired"||J==="revoked"?s.default.createElement(pn,{state:J,devices:t?.devices??[],errorMessage:t?.errorMessage??null,statusDetail:t?.statusDetail??null,scrcpyAvailable:t?.scrcpyAvailable??!0,busy:A,onPairUsb:async(a,k)=>{await fe(async()=>{await g(a,k)})},onPairWireless:async(a,k)=>{await fe(async()=>{await T(a,k)})},onRefresh:async()=>{await fe(async()=>{await m()})}}):J==="disconnected"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},"\u5DF2\u65AD\u5F00\u4E0E ",qe," \u7684\u8FDE\u63A5"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF0C\u540E\u53F0\u81EA\u52A8\u91CD\u8FDE\u5DF2\u6682\u505C\u3002\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u6062\u590D\u6295\u5C4F\u4E0E\u624B\u673A\u5DE5\u5177\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:A,onClick:()=>void fe(async()=>{await u(),o("\u6B63\u5728\u8FDE\u63A5\u624B\u673A\u2026")})},"\u8FDE\u63A5\u624B\u673A"),s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:A,onClick:()=>void fe(async()=>{await C({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")})},"\u89E3\u9664\u914D\u5BF9"))):O!=="sidebar"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},O==="pip"?"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u684C\u9762\u7F6E\u9876\u5C0F\u7A97\u4E2D\u663E\u793A":"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u9875\u5185\u60AC\u6D6E\u7A97\u4E2D\u663E\u793A"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u60AC\u6D6E\u7A97\u652F\u6301\u81EA\u7531\u62D6\u62FD\u3001\u7F29\u653E\u5E76\u81EA\u52A8\u9002\u914D\u6A2A\u7AD6\u5C4F\u6BD4\u4F8B\uFF0C\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u5207\u6362\u6216\u6536\u56DE\u4FA7\u8FB9\u680F\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6,flexWrap:"wrap",justifyContent:"center"}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",onClick:yt},"\u6536\u56DE\u4FA7\u8FB9\u680F"),O==="floating"?s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:()=>void Gt()},Jt()?"\u5207\u5230\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"):s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:_t},"\u5207\u56DE\u9875\u5185\u60AC\u6D6E\u7A97"))):cn(!1),t?.handoffAlert&&s.default.createElement("div",{className:"dshgb-stage-overlay"},s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",t.handoffAlert.reason?` \xB7 ${t.handoffAlert.reason}`:""),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void L("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!t?.handoffAlert&&B&&We&&J==="ready"&&s.default.createElement("div",{className:"dshgb-stage-overlay"},s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u6D4F\u89C8\u5668\u5DF2\u6682\u505C\u81EA\u52A8\u64AD\u653E\uFF0C\u70B9\u51FB\u5373\u53EF\u5F00\u542F\u7535\u8111\u58F0\u97F3"),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void be.current?.unlock()},"\u5F00\u542F\u58F0\u97F3")),!t?.handoffAlert&&!(B&&We&&J==="ready")&&e&&s.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},s.default.createElement("span",null,e))),J==="ready"&&O==="sidebar"&&dn(),O==="floating"&&J!=="unpaired"&&J!=="revoked"&&J!=="disconnected"&&s.default.createElement("div",{ref:ke,popover:"manual",className:"dshgb-floating-window","data-testid":"dshgb-floating-window",style:{left:`${d.left}px`,top:`${d.top}px`,width:re?"260px":`${d.width}px`,height:re?"40px":`${d.height}px`}},s.default.createElement("div",{className:`dshgb-floating-header ${z?"dragging":""}`,onPointerDown:ii,onPointerMove:ri,onPointerUp:zt,onPointerCancel:zt,onLostPointerCapture:zt},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,minWidth:0,flex:1}},s.default.createElement("button",{type:"button",className:`dshgb-drag-handle ${z?"dragging":""}`,"aria-label":"\u62D6\u52A8\u624B\u673A\u60AC\u6D6E\u7A97\uFF0C\u53EF\u4F7F\u7528\u65B9\u5411\u952E\u79FB\u52A8\uFF0CShift \u52A0\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8",title:"\u62D6\u52A8\u79FB\u52A8\u7A97\u53E3\uFF08\u805A\u7126\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF09",onKeyDown:oi},s.default.createElement(tr,{size:13}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",maxWidth:110}},qe)),s.default.createElement("span",{className:`dshgb-status-pill ${ln}`},an)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:2,flexShrink:0}},!re&&s.default.createElement(s.default.Fragment,null,Ne.length>1&&s.default.createElement("select",{"aria-label":"\u5207\u6362\u60AC\u6D6E\u7A97\u624B\u673A",className:"dshgb-quality-select",style:{height:24,fontSize:11,maxWidth:96},value:Wt||"",disabled:A,onChange:a=>{let k=a.target.value;k&&fe(()=>h(k).then(()=>{}))}},Ne.map(a=>s.default.createElement("option",{key:a.deviceId,value:a.deviceId},a.deviceName))),s.default.createElement("select",{"aria-label":"\u58F0\u97F3\u8F93\u51FA\u6A21\u5F0F",className:"dshgb-quality-select",style:{height:24,fontSize:11},value:De,disabled:A,onChange:a=>{let k=a.target.value;ft(k)}},vt.map(a=>s.default.createElement("option",{key:a.id,value:a.id},a.shortLabel))),s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${ve==="takeover"?"active":""}`,style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",onClick:()=>{L(ve==="takeover"?"view-only":"takeover").catch(k=>{o(k instanceof Error?k.message:String(k))})}},ve==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u5F39\u51FA\u7CFB\u7EDF\u7EA7\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (Document Picture-in-Picture)",onClick:()=>void Gt()},"\u7F6E\u9876\u5C0F\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 5px",fontSize:11.5},title:"\u60AC\u6D6E\u7A97\u4F4D\u7F6E\u4E0E\u5FEB\u6377\u952E\u5E2E\u52A9",onClick:()=>b(a=>!a)},"?")),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:re?"\u5C55\u5F00\u60AC\u6D6E\u7A97":"\u6298\u53E0\u6210\u8FF7\u4F60\u6761",onClick:()=>{let a=!re;Ee(a),U(k=>Ue(k,a))}},re?"\u5C55\u5F00":"\u6298\u53E0"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:yt},"\u6536\u56DE"))),!re&&ge&&s.default.createElement("div",{style:{padding:"6px 10px",fontSize:11.5,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",borderBottom:"1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08))",background:"var(--dsw-alias-bg-layer-2, #ffffff)"}},s.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u805A\u7126\u62D6\u52A8\u624B\u67C4\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF08Shift+\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8\uFF09\uFF0C\u53F3\u4E0B\u89D2\u53EF\u62C9\u4F38\u7F29\u653E\u3002"),s.default.createElement("div",{style:{display:"flex",gap:4}},s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Ot("center")},"\u5C45\u4E2D"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Ot("top-right")},"\u53F3\u4E0A"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Ot("bottom-right")},"\u53F3\u4E0B"))),!re&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-stage-wrap",style:{padding:"6px 8px 4px"}},cn(!0)),dn(),s.default.createElement("div",{className:"dshgb-resize-grip",title:"\u62D6\u62FD\u8C03\u6574\u60AC\u6D6E\u7A97\u5927\u5C0F",onPointerDown:si,onPointerMove:ai,onPointerUp:sn,onPointerCancel:sn},s.default.createElement("svg",{width:"10",height:"10",viewBox:"0 0 10 10",stroke:"currentColor",strokeWidth:"1.2","aria-hidden":"true"},s.default.createElement("line",{x1:"9",y1:"3",x2:"3",y2:"9"}),s.default.createElement("line",{x1:"9",y1:"6.5",x2:"6.5",y2:"9"}))))))}var D=$e(et("react"),1);var Qn={unpaired:"\u672A\u914D\u5BF9",disconnected:"\u5DF2\u624B\u52A8\u65AD\u5F00",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function Jn(){let{state:n,connect:e,disconnect:r,switchActiveDevice:i,reconnect:o,retryScreen:t,pairUsb:l,pairWireless:u,unpair:c,setToolScope:h,setQualityPreset:m}=Ht(),[y,w]=(0,D.useState)(""),[g,T]=(0,D.useState)(""),[C,P]=(0,D.useState)(!1),[S,F]=(0,D.useState)(!1),[L,E]=(0,D.useState)(null);(0,D.useEffect)(()=>{tt()},[]);let N=async _=>{F(!0),E(null);try{await _()}catch(f){E({kind:"error",text:f instanceof Error?f.message:String(f)})}finally{F(!1)}},M=n?.toolScope??"phone-only",p=n?.qualityPreset??"balanced",x=n?.connectedDevices??[],v=n?.pairedDevices??[];return D.default.createElement("div",{className:"dshgb-settings"},L&&D.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:L.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},D.default.createElement("span",null,L.text)),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),D.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),D.default.createElement("div",{className:"dshgb-row-card"},D.default.createElement("div",null,D.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",Qn[n?.state??"unpaired"]??n?.state),D.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},n?.health?.deviceName?`${n.health.deviceName} \xB7 ${n.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${n.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:n?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),D.default.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},n?.state==="disconnected"&&D.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:S,onClick:()=>void N(async()=>{await e(),E({kind:"info",text:"\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026"})})},"\u8FDE\u63A5\u624B\u673A"),(n?.state==="ready"||n?.state==="connecting")&&D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:S,onClick:()=>void N(async()=>{await r(),E({kind:"info",text:"\u5DF2\u624B\u52A8\u65AD\u5F00\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09"})})},"\u65AD\u5F00\u8FDE\u63A5"),D.default.createElement("button",{type:"button",className:n?.state==="disconnected"?"dshgb-btn-outline":"dshgb-btn-primary",disabled:S,onClick:()=>void N(async()=>{await l(void 0,!0),E({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:S,onClick:()=>void N(async()=>{await o(),E({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),D.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:_=>{_.preventDefault(),!(!y.trim()||!g.trim()||S)&&N(async()=>{await u(y,g),w(""),T(""),E({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},D.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:y,onChange:_=>w(_.target.value)}),D.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:g,onChange:_=>T(_.target.value)}),D.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:S||!y.trim()||!g.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),D.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(_=>D.default.createElement("button",{key:_.id,type:"button",role:"radio","aria-checked":p===_.id,className:`dshgb-segmented-btn ${p===_.id?"active":""}`,disabled:S,onClick:()=>void N(async()=>{await m(_.id),E({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${_.label}\u300D`})})},_.label)))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u53CC\u6A21\u5F0F\u5206\u5DE5 & \u4E13\u5C5E\u624B\u673A Subagent"),D.default.createElement("p",{className:"dshgb-settings-desc"},D.default.createElement("strong",null,"DSH Go \xB7 PC\u63A7\u624B\u673A"),"\uFF1A\u7531 PC \u7AEF\u6A21\u578B\u4F5C\u5927\u8111\u8C03\u7528\u624B\u673A\u5DE5\u5177\uFF08\u652F\u6301\u4E0B\u65B9\u5207\u6362\u4EC5\u63A7\u624B\u673A / \u8DE8\u7AEF\u534F\u4F5C\uFF09\u3002",D.default.createElement("br",null),D.default.createElement("strong",null,"DSH Go \xB7 \u624B\u673A\u76F4\u8FDE"),"\uFF1A\u5C06 PC \u6D88\u606F\u548C\u56FE\u7247\u8F6C\u53D1\u5230\u624B\u673A\u7AEF\u521B\u5EFA 1:1 \u539F\u751F\u4F1A\u8BDD\uFF0C\u7531\u624B\u673A\u7AEF\u6A21\u578B\u3001Skills \u4E0E\u5DE5\u5177\u6267\u884C\u5E76\u6D41\u5F0F\u955C\u50CF\u56DE PC\u3002",D.default.createElement("br",null),D.default.createElement("strong",null,"\u4E13\u5C5E Subagent"),"\uFF1A\u8FDE\u63A5\u5C31\u7EEA\u7684\u6BCF\u53F0\u624B\u673A\u8FD8\u4F1A\u81EA\u52A8\u6CE8\u518C\u4E3A\u72EC\u7ACB\u5B50\u667A\u80FD\u4F53 ",D.default.createElement("code",null,"phone_agent_<\u8BBE\u5907\u540D>"),"\uFF0C\u4F9B\u4EFB\u610F PC \u5BF9\u8BDD\u6309\u9700\u59D4\u6D3E\u624B\u673A\u4EFB\u52A1\uFF08\u542B\u4E25\u683C\u9632\u8BEF\u8C03\u7528\u7EA6\u675F\uFF09\u3002"),D.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go PC\u63A7\u624B\u673A \u534F\u4F5C\u8303\u56F4"},D.default.createElement("button",{type:"button",role:"radio","aria-checked":M==="phone-only",className:`dshgb-segmented-btn ${M==="phone-only"?"active":""}`,disabled:S,onClick:()=>void N(async()=>{await h("phone-only"),E({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),D.default.createElement("button",{type:"button",role:"radio","aria-checked":M==="collaborate",className:`dshgb-segmented-btn ${M==="collaborate"?"active":""}`,disabled:S,onClick:()=>void N(async()=>{await h("collaborate"),E({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u4E0E\u591A\u8BBE\u5907\u7BA1\u7406\uFF08\u652F\u6301\u540C\u65F6\u8FDE\u63A5\u591A\u53F0\u624B\u673A\uFF09"),x.length===0&&v.length===0?D.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):(x.length>0?x:v.map(_=>({deviceId:_.bridgeInstanceId,deviceName:_.deviceName,deviceSlug:_.deviceName.toLowerCase().replace(/[^a-z0-9]+/g,"_")||"phone",state:n?.state??"connecting",serial:_.lastSerial??null,transport:null,localBridgePort:null,health:null,rttMs:null,statusDetail:null,errorMessage:null,syncedToolsCount:0,syncedSkillsCount:0,isActive:!0,manualDisconnected:!1}))).map(_=>{let f=Qn[_.state]??_.state;return D.default.createElement("div",{key:_.deviceId,className:"dshgb-row-card"},D.default.createElement("div",{style:{minWidth:0}},D.default.createElement("div",{style:{fontWeight:500,display:"flex",alignItems:"center",gap:6,flexWrap:"wrap"}},D.default.createElement("span",null,_.deviceName),_.isActive&&D.default.createElement("span",{style:{fontSize:11,padding:"1px 6px",borderRadius:999,background:"color-mix(in srgb, var(--dsw-alias-state-business-primary, #4176e6) 14%, transparent)",color:"var(--dsw-alias-state-business-primary, #4176e6)"}},"\u5F53\u524D\u6295\u5C4F"),D.default.createElement("span",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)"}},f)),D.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},_.serial||_.deviceId," \xB7 \u5DE5\u5177 ",_.syncedToolsCount," \xB7 Subagent: ",D.default.createElement("code",null,"phone_agent_",_.deviceSlug))),D.default.createElement("div",{style:{display:"flex",gap:6,flexShrink:0,flexWrap:"wrap"}},!_.isActive&&D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:S,onClick:()=>void N(async()=>{await i(_.deviceId),E({kind:"info",text:`\u5DF2\u5C06\u300C${_.deviceName}\u300D\u8BBE\u4E3A\u5F53\u524D\u6295\u5C4F\u4E0E\u9ED8\u8BA4\u63A7\u5236\u8BBE\u5907`})})},"\u8BBE\u4E3A\u5F53\u524D\u6295\u5C4F"),_.state==="disconnected"?D.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:S,onClick:()=>void N(async()=>{await e(_.deviceId),E({kind:"info",text:`\u6B63\u5728\u8FDE\u63A5 ${_.deviceName}\u2026`})})},"\u8FDE\u63A5"):D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:S,onClick:()=>void N(async()=>{await r(_.deviceId),E({kind:"info",text:`\u5DF2\u65AD\u5F00 ${_.deviceName} \u8FDE\u63A5`})})},"\u65AD\u5F00"),D.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:S,onClick:()=>void N(async()=>{await c({revokeOnPhone:!0,deviceId:_.deviceId}),E({kind:"info",text:`\u5DF2\u89E3\u9664 ${_.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9")))})),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>P(_=>!_)},C?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),C&&D.default.createElement("div",{className:"dshgb-diag-box"},D.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",n?.activeSerial||"\u65E0"),D.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",n?.localBridgePort??"\u672A\u5EFA\u7ACB"),D.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",n?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",n?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),n?.scrcpyServerPath&&D.default.createElement("div",null,"scrcpy \u8DEF\u5F84\uFF1A",n.scrcpyServerPath),n?.screenError&&D.default.createElement("div",{style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"}},"\u6295\u5C4F\u72B6\u6001\uFF1A",n.screenError),D.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",n?.rttMs!==null&&n?.rttMs!==void 0?`${n.rttMs}ms`:"-"),D.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",n?.syncedTools?.length??0),D.default.createElement("div",{style:{marginTop:6}},D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:S,onClick:()=>void N(async()=>{await t(),E({kind:"info",text:"\u5DF2\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F\u5F15\u64CE"})})},"\u91CD\u8BD5\u6295\u5C4F")))))}var Zn="dsh-go-bridge",Ft="dsh-go-bridge",tn="dsh-go-bridge",ir=new Set(["dsh-go","dsh-go-mirror"]);function ei({size:n=15}){return Be.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},Be.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),Be.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function rr({size:n=22}){return Be.default.createElement(ei,{size:n})}function or(){return Be.default.createElement(Vn,{layout:"sidebar"})}function sr(){return Be.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},Be.default.createElement(ei,{size:14}),Be.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function nn(n){return typeof n=="string"&&ir.has(n)}function ar(n,e){let r=n?.list?.getSnapshot?.().byId?.[e];return nn(r?.projectionValues?.agentPreset)}function lr(n){let e=[],r=new Set,i=(o,t)=>{let l=()=>n.get?.("uiSession")??n.uiSession,u=()=>{let m=l()?.adapter?.current?.getSnapshot?.()?.key;if(m)return m;let y=t.list?.getSnapshot?.().byId??{};return Object.values(y).find(w=>w&&(w.retainedBy?.mainView??0)>0)?.id},c=()=>{let m=u();if(!m||!ar(t,m)||r.has(m)||o.mounted&&o.mounted.getSnapshot()!==m)return;if((o.tabsIn?.(m)??[]).some(g=>g.kind===tn)&&(o.isExpanded?o.isExpanded():!0)){r.add(m);return}if(typeof o.openTab=="function")try{o.openTab(tn),r.add(m)}catch{}};typeof t.list?.subscribe=="function"&&e.push(t.list.subscribe(c));let h=l()?.adapter?.current;h&&typeof h.subscribe=="function"&&e.push(h.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof n.inject=="function")n.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=n.get?.("sidebarRight")??n.sidebarRight,t=n.get?.("sessions")??n.sessions;o&&t&&i(o,t)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function ti(n){tt();let e=[],r=t=>{typeof t=="function"&&e.push(t)},i=t=>{typeof t.register=="function"&&r(t.register({id:Ft,kind:tn,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1\u591A\u53F0 Android \u624B\u673A\u5C4F\u5E55",icon:rr}]}))},o=t=>{if(typeof t.inject!="function")return;let l=(u,c,h)=>{typeof t.register=="function"?r(t.inject(u,()=>t.register({name:u,...c},h))):r(t.inject(u,{...c,render:()=>Be.default.createElement(h,null)}))};l("sidebar.right.pane.tab",{key:Ft},or),l("sidebar.right.pane.tab.title",{key:Ft},sr),l("settings.plugins.tab",{id:Ft,order:60,label:()=>"DSH Go"},Jn)};typeof n.inject=="function"?(n.inject(["sidebarRightTabs"],t=>{t.sidebarRightTabs&&i(t.sidebarRightTabs)}),n.inject(["slots"],t=>{t.slots&&o(t.slots)})):(n.sidebarRightTabs&&i(n.sidebarRightTabs),n.slots&&o(n.slots)),r(lr(n)),n.effect?.(()=>()=>{for(let t of e)try{t()}catch{}e.length=0},"dsh-go-bridge: web client")}var dr={name:Zn,apply:ti,isDshGoPresetId:nn};return mi(cr);})();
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
