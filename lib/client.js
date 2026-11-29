window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var Rn=Object.create;var rt=Object.defineProperty;var zn=Object.getOwnPropertyDescriptor;var On=Object.getOwnPropertyNames;var Xn=Object.getPrototypeOf,Yn=Object.prototype.hasOwnProperty;var Ge=(t=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(t,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):t)(function(t){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+t+'" is not supported')});var De=(t,e)=>()=>(e||t((e={exports:{}}).exports,e),e.exports),jn=(t,e)=>{for(var r in e)rt(t,r,{get:e[r],enumerable:!0})},qt=(t,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of On(e))!Yn.call(t,o)&&o!==r&&rt(t,o,{get:()=>e[o],enumerable:!(i=zn(e,o))||i.enumerable});return t};var Ue=(t,e,r)=>(r=t!=null?Rn(Xn(t)):{},qt(e||!t||!t.__esModule?rt(r,"default",{value:t,enumerable:!0}):r,t)),qn=t=>qt(rt({},"__esModule",{value:!0}),t);var dn=De((Kr,ln)=>{var an={validateDimension:function(t){if(t<=0||t!==(t|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(t){if(t<0||t!==(t|0))throw"YUV plane offsets must be a non-negative integer"},format:function(t){var e=t.width,r=t.height,i=t.chromaWidth||e,o=t.chromaHeight||r,n=t.cropLeft||0,l=t.cropTop||0,f=t.cropWidth||e-n,c=t.cropHeight||r-l,d=t.displayWidth||f,a=t.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(n),this.validateOffset(l),this.validateDimension(f),this.validateDimension(c),this.validateDimension(d),this.validateDimension(a),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:n,cropTop:l,cropWidth:f,cropHeight:c,displayWidth:d,displayHeight:a}},suitableStride:function(t){an.validateDimension(t);var e=4,r=t%e;return r==0?t:t+(e-r)},allocPlane:function(t,e,r,i,o){var n,l;if(this.validateDimension(t),this.validateDimension(e),o=o||0,i=i||this.suitableStride(t),this.validateDimension(i),i<t)throw"Invalid input stride for YUV plane; must be larger than width";if(n=i*e,r){if(r.length-o<n)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";l=r.slice(o,o+n)}else l=new Uint8Array(n),i=i||this.suitableStride(t);return{bytes:l,stride:i}},lumaPlane:function(t,e,r,i){return this.allocPlane(t.width,t.height,e,r,i)},chromaPlane:function(t,e,r,i){return this.allocPlane(t.chromaWidth,t.chromaHeight,e,r,i)},frame:function(t,e,r,i){return e=e||this.lumaPlane(t),r=r||this.chromaPlane(t),i=i||this.chromaPlane(t),{format:t,y:e,u:r,v:i}},copyPlane:function(t){return{bytes:t.bytes.slice(),stride:t.stride}},copyFrame:function(t){return{format:t.format,y:this.copyPlane(t.y),u:this.copyPlane(t.u),v:this.copyPlane(t.v)}},transferables:function(t){return[t.y.bytes.buffer,t.u.bytes.buffer,t.v.bytes.buffer]}};ln.exports=an});var gt=De((Vr,cn)=>{(function(){"use strict";function t(e,r){throw new Error("abstract")}t.prototype.drawFrame=function(e){throw new Error("abstract")},t.prototype.clear=function(){throw new Error("abstract")},cn.exports=t})()});var pn=De((Qr,un)=>{(function(){"use strict";function t(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}un.exports=t})()});var hn=De((Jr,fn)=>{(function(){"use strict";var t=pn();function e(r,i){var o=r.format.width|0,n=r.format.height|0,l=t(r.format.width/r.format.chromaWidth)|0,f=t(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,d=r.u.bytes,a=r.v.bytes,v=r.y.stride|0,x=r.u.stride|0,b=r.v.stride|0,k=o<<2,C=0,w=0,D=0,I=0,P=0,S=0,h=0,T=0,E=0,_=0,m=0,L=0,y=0,Y=0,V=0,R=0,J=0,$=0;if(l==1&&f==1)for(h=0,T=k,$=0,R=0;R<n;R+=2){for(w=R*v|0,D=w+v|0,I=$*x|0,P=$*b|0,V=0;V<o;V+=2)E=d[I++]|0,_=a[P++]|0,L=(409*_|0)-57088|0,y=(100*E|0)+(208*_|0)-34816|0,Y=(516*E|0)-70912|0,m=298*c[w++]|0,i[h]=m+L>>8,i[h+1]=m-y>>8,i[h+2]=m+Y>>8,h+=4,m=298*c[w++]|0,i[h]=m+L>>8,i[h+1]=m-y>>8,i[h+2]=m+Y>>8,h+=4,m=298*c[D++]|0,i[T]=m+L>>8,i[T+1]=m-y>>8,i[T+2]=m+Y>>8,T+=4,m=298*c[D++]|0,i[T]=m+L>>8,i[T+1]=m-y>>8,i[T+2]=m+Y>>8,T+=4;h+=k,T+=k,$++}else for(S=0,R=0;R<n;R++)for(J=0,$=R>>f,C=R*v|0,I=$*x|0,P=$*b|0,V=0;V<o;V++)J=V>>l,E=d[I+J]|0,_=a[P+J]|0,L=(409*_|0)-57088|0,y=(100*E|0)+(208*_|0)-34816|0,Y=(516*E|0)-70912|0,m=298*c[C++]|0,i[S]=m+L>>8,i[S+1]=m-y>>8,i[S+2]=m+Y>>8,S+=4}fn.exports={convertYCbCr:e}})()});var gn=De((Zr,mn)=>{(function(){"use strict";var t=gt(),e=hn();function r(i){var o=this,n=i.getContext("2d"),l=null,f=null,c=null;function d(v,x){l=n.createImageData(v,x);for(var b=l.data,k=v*x*4,C=0;C<k;C+=4)b[C+3]=255}function a(v,x){f=document.createElement("canvas"),f.width=v,f.height=x,c=f.getContext("2d")}return o.drawFrame=function(x){var b=x.format;(i.width!==b.displayWidth||i.height!==b.displayHeight)&&(i.width=b.displayWidth,i.height=b.displayHeight),(l===null||l.width!=b.width||l.height!=b.height)&&d(b.width,b.height),e.convertYCbCr(x,l.data);var k=b.cropWidth!=b.displayWidth||b.cropHeight!=b.displayHeight,C;k?(f||a(b.cropWidth,b.cropHeight),C=c):C=n,C.putImageData(l,-b.cropLeft,-b.cropTop,b.cropLeft,b.cropTop,b.cropWidth,b.cropHeight),k&&n.drawImage(f,0,0,b.displayWidth,b.displayHeight)},o.clear=function(){n.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(t.prototype),mn.exports=r})()});var _n=De((eo,bn)=>{bn.exports={vertex:`precision mediump float;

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
`}});var yn=De((to,vn)=>{(function(){"use strict";var t=gt(),e=_n();function r(i){var o=this,n=r.contextForCanvas(i),l=!1;if(n===null)throw new Error("WebGL unavailable");function f(){if(l&&(v=n.getError(),v!==0))throw new Error("GL error "+v)}function c(U,B){var A=n.createShader(U);if(n.shaderSource(A,B),n.compileShader(A),!n.getShaderParameter(A,n.COMPILE_STATUS)){var z=n.getShaderInfoLog(A);throw n.deleteShader(A),new Error("GL shader compilation for "+U+" failed: "+z)}return A}var d,a,v,x=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),b={},k={},C={},w,D,I,P,S,h,T,E,_,m,L;function y(U,B){return(!b[U]||B)&&(b[U]=n.createTexture()),b[U]}function Y(U,B,A,z,j){var K=!b[U]||B,te=y(U,B);if(n.activeTexture(n.TEXTURE0),r.stripe){var ne=!b[U+"_temp"]||B,ie=y(U+"_temp",B);n.bindTexture(n.TEXTURE_2D,ie),ne?(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,A/4,z,0,n.RGBA,n.UNSIGNED_BYTE,j)):n.texSubImage2D(n.TEXTURE_2D,0,0,0,A/4,z,n.RGBA,n.UNSIGNED_BYTE,j);var re=b[U+"_stripe"],le=!re||B;le&&(re=y(U+"_stripe",B)),n.bindTexture(n.TEXTURE_2D,re),le&&(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,A,1,0,n.RGBA,n.UNSIGNED_BYTE,J(A,1)))}else n.bindTexture(n.TEXTURE_2D,te),K?(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texImage2D(n.TEXTURE_2D,0,n.ALPHA,A,z,0,n.ALPHA,n.UNSIGNED_BYTE,j)):n.texSubImage2D(n.TEXTURE_2D,0,0,0,A,z,n.ALPHA,n.UNSIGNED_BYTE,j)}function V(U,B,A,z){var j=b[U];n.useProgram(a);var K=k[U];(!K||B)&&(n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,j),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,A,z,0,n.RGBA,n.UNSIGNED_BYTE,null),K=k[U]=n.createFramebuffer()),n.bindFramebuffer(n.FRAMEBUFFER,K),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,j,0);var te=b[U+"_temp"];n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,te),n.uniform1i(T,1);var ne=b[U+"_stripe"];n.activeTexture(n.TEXTURE2),n.bindTexture(n.TEXTURE_2D,ne),n.uniform1i(h,2),n.bindBuffer(n.ARRAY_BUFFER,w),n.enableVertexAttribArray(D),n.vertexAttribPointer(D,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,P),n.enableVertexAttribArray(S),n.vertexAttribPointer(S,2,n.FLOAT,!1,0,0),n.viewport(0,0,A,z),n.drawArrays(n.TRIANGLES,0,x.length/2),n.bindFramebuffer(n.FRAMEBUFFER,null)}function R(U,B,A){n.activeTexture(B),n.bindTexture(n.TEXTURE_2D,b[U]),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.uniform1i(n.getUniformLocation(d,U),A)}function J(U){if(C[U])return C[U];for(var B=U,A=new Uint32Array(B),z=0;z<B;z+=4)A[z]=255,A[z+1]=65280,A[z+2]=16711680,A[z+3]=4278190080;return C[U]=new Uint8Array(A.buffer)}function $(U,B){var A=c(n.VERTEX_SHADER,U),z=c(n.FRAGMENT_SHADER,B),j=n.createProgram();if(n.attachShader(j,A),n.attachShader(j,z),n.linkProgram(j),!n.getProgramParameter(j,n.LINK_STATUS)){var K=n.getProgramInfoLog(j);throw n.deleteProgram(j),new Error("GL program linking failed: "+K)}return j}function he(){if(r.stripe){a=$(e.vertexStripe,e.fragmentStripe),I=n.getAttribLocation(a,"aPosition"),P=n.createBuffer();var U=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);n.bindBuffer(n.ARRAY_BUFFER,P),n.bufferData(n.ARRAY_BUFFER,U,n.STATIC_DRAW),S=n.getAttribLocation(a,"aTexturePosition"),h=n.getUniformLocation(a,"uStripe"),T=n.getUniformLocation(a,"uTexture")}d=$(e.vertex,e.fragment),w=n.createBuffer(),n.bindBuffer(n.ARRAY_BUFFER,w),n.bufferData(n.ARRAY_BUFFER,x,n.STATIC_DRAW),D=n.getAttribLocation(d,"aPosition"),E=n.createBuffer(),_=n.getAttribLocation(d,"aLumaPosition"),m=n.createBuffer(),L=n.getAttribLocation(d,"aChromaPosition")}return o.drawFrame=function(U){var B=U.format,A=!d||i.width!==B.displayWidth||i.height!==B.displayHeight;if(A&&(i.width=B.displayWidth,i.height=B.displayHeight,o.clear()),d||he(),A){var z=function(j,K,te){var ne=B.cropLeft/te,ie=(B.cropLeft+B.cropWidth)/te,re=(B.cropTop+B.cropHeight)/B.height,le=B.cropTop/B.height,Q=new Float32Array([ne,re,ie,re,ne,le,ne,le,ie,re,ie,le]);n.bindBuffer(n.ARRAY_BUFFER,j),n.bufferData(n.ARRAY_BUFFER,Q,n.STATIC_DRAW)};z(E,_,U.y.stride),z(m,L,U.u.stride*B.width/B.chromaWidth)}Y("uTextureY",A,U.y.stride,B.height,U.y.bytes),Y("uTextureCb",A,U.u.stride,B.chromaHeight,U.u.bytes),Y("uTextureCr",A,U.v.stride,B.chromaHeight,U.v.bytes),r.stripe&&(V("uTextureY",A,U.y.stride,B.height),V("uTextureCb",A,U.u.stride,B.chromaHeight),V("uTextureCr",A,U.v.stride,B.chromaHeight)),n.useProgram(d),n.viewport(0,0,i.width,i.height),R("uTextureY",n.TEXTURE0,0),R("uTextureCb",n.TEXTURE1,1),R("uTextureCr",n.TEXTURE2,2),n.bindBuffer(n.ARRAY_BUFFER,w),n.enableVertexAttribArray(D),n.vertexAttribPointer(D,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,E),n.enableVertexAttribArray(_),n.vertexAttribPointer(_,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,m),n.enableVertexAttribArray(L),n.vertexAttribPointer(L,2,n.FLOAT,!1,0,0),n.drawArrays(n.TRIANGLES,0,x.length/2)},o.clear=function(){n.viewport(0,0,i.width,i.height),n.clearColor(0,0,0,0),n.clear(n.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var n=o.TEXTURE0,l=4,f=4,c=o.createTexture(),d=new Uint8Array(l*f),a=r.stripe?l/4:l,v=r.stripe?o.RGBA:o.ALPHA,x=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(n),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,x),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,x),o.texImage2D(o.TEXTURE_2D,0,v,a,f,0,v,o.UNSIGNED_BYTE,d);var b=o.getError();return!b}else return!1},r.prototype=Object.create(t.prototype),vn.exports=r})()});var wn=De((no,xn)=>{(function(){"use strict";var t=gt(),e=gn(),r=yn(),i={FrameSink:t,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,n){n=n||{};var l="webGL"in n?n.webGL:r.isAvailable();return l?new r(o,n):new e(o,n)}};xn.exports=i})()});var Ri={};jn(Ri,{apply:()=>Hn,default:()=>Gi,installDshGoModelFilter:()=>Rt,name:()=>Bn});var Le=Ue(Ge("react"),1);var s=Ue(Ge("react"),1);var ot=`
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
`;function Re(){if(typeof document>"u")return;let t="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${t}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=t,e.textContent=ot,document.head.appendChild(e)}var q=Ue(Ge("react"),1);function $t(t){let{state:e,devices:r,errorMessage:i,statusDetail:o,scrcpyAvailable:n,busy:l,onPairUsb:f,onPairWireless:c,onRefresh:d}=t,[a,v]=(0,q.useState)(!0),[x,b]=(0,q.useState)(""),[k,C]=(0,q.useState)(""),[w,D]=(0,q.useState)(!1),P=r.filter(S=>S.state==="device"&&S.transport==="usb")[0];return q.default.createElement("div",{className:"dshgb-onboarding"},q.default.createElement("div",{className:"dshgb-onboarding-header"},q.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),q.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),i&&q.default.createElement("div",{className:"dshgb-error-banner"},i),q.default.createElement("div",{className:"dshgb-card"},q.default.createElement("div",{className:"dshgb-card-head"},q.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),q.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),q.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),q.default.createElement("label",{className:"dshgb-checkbox-row"},q.default.createElement("input",{type:"checkbox",checked:a,onChange:S=>v(S.target.checked)}),q.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),q.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},q.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:l,onClick:()=>void f(P?.serial,a)},P?`\u4E00\u952E\u914D\u5BF9 ${P.model||P.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),q.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:l,onClick:()=>void d()},"\u5237\u65B0"))),q.default.createElement("div",{className:"dshgb-card"},q.default.createElement("div",{className:"dshgb-card-head"},q.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),q.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),q.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:S=>{S.preventDefault(),!(!x.trim()||!k.trim()||l)&&c(x,k)}},q.default.createElement("div",{style:{display:"flex",gap:6}},q.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:x,onChange:S=>b(S.target.value)}),q.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:k,onChange:S=>C(S.target.value)})),q.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:l||!x.trim()||!k.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),q.default.createElement("div",{className:"dshgb-diag-wrap"},q.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>D(S=>!S)},w?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),w&&q.default.createElement("div",{className:"dshgb-diag-box"},q.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&q.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),q.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),q.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",n?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var Me={H264:1748121140,H265:1748121141,AV1:6387249};var He=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function Kt(t,e){return(t[e]|t[e+1]<<8|t[e+2]<<16|t[e+3]<<24)>>>0}var{AbortController:cr}=globalThis;var{WritableStream:st,TransformStream:ur}=globalThis;var hr={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},Pt=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},$n={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},Kn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},Vn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},Qn={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},Fe=class t extends Pt{static ObuType=$n;static ColorPrimaries=Kn;static TransferCharacteristics=Vn;static MatrixCoefficients=Qn;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==t.ObuType.SequenceHeader&&r.obu_type!==t.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),d=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!d){this.skip(Number(i));return}}let n;switch(r.obu_type){case t.ObuType.SequenceHeader:n=this.sequenceHeaderObu();break}let l=this.getPosition(),f=(l[0]-o[0])*8+(o[1]-l[1]);return i>0&&this.skip(Number(i)*8-f),{obu_header:r,obu_size:i,sequence_header_obu:n}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let n;return i&&(n=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:n}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,n,l=!1,f,c=!1,d=0,a=[],v=[],x=[],b=[],k=[],C,w;if(i)a[0]=0,v[0]=this.f(5),x[0]=0,b[0]=!1,k[0]=!1;else{o=!!this.f1(),o&&(n=this.timingInfo(),l=!!this.f1(),l&&(f=this.decoderModelInfo(),C=[])),c=!!this.f1(),c&&(w=[]),d=this.f(5);for(let Q=0;Q<=d;Q+=1)a[Q]=this.f(12),v[Q]=this.f(5),v[Q]>7?x[Q]=this.f1():x[Q]=0,l?(b[Q]=!!this.f1(),b[Q]&&(C[Q]=this.operatingParametersInfo(f))):b[Q]=!1,c&&(k[Q]=!!this.f1(),k[Q]&&(w[Q]=this.f(4)))}let D=this.chooseOperatingPoint();this.#t=a[D];let I=this.f(4),P=this.f(4),S=this.f(I+1),h=this.f(P+1),T=!1,E,_;i||(T=!!this.f1(),T&&(E=this.f(4),_=this.f(3)));let m=!!this.f1(),L=!!this.f1(),y=!!this.f1(),Y=!1,V=!1,R=!1,J=!1,$=!1,he=!1,U=!1,B=!1,A=t.SelectScreenContentTools,z=!1,j=t.SelectIntegerMv,K;i||(Y=!!this.f1(),V=!!this.f1(),R=!!this.f1(),J=!!this.f1(),$=!!this.f1(),$&&(he=!!this.f1(),U=!!this.f1()),B=!!this.f1(),B||(A=this.f1()),A>0&&(z=!!this.f1(),z||(j=this.f1())),$&&(K=this.f(3)));let te=!!this.f1(),ne=!!this.f1(),ie=!!this.f1(),re=this.colorConfig(e),le=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:n,decoder_model_info_present_flag:l,decoder_model_info:f,initial_display_delay_present_flag:c,initial_display_delay_minus_1:w,operating_points_cnt_minus_1:d,operating_point_idc:a,seq_level_idx:v,seq_tier:x,decoder_model_present_for_this_op:b,operating_parameters_info:C,initial_display_delay_present_for_this_op:k,frame_width_bits_minus_1:I,frame_height_bits_minus_1:P,max_frame_width_minus_1:S,max_frame_height_minus_1:h,frame_id_numbers_present_flag:T,delta_frame_id_length_minus_2:E,additional_frame_id_length_minus_1:_,use_128x128_superblock:m,enable_filter_intra:L,enable_intra_edge_filter:y,enable_interintra_compound:Y,enable_masked_compound:V,enable_warped_motion:R,enable_dual_filter:J,enable_order_hint:$,enable_jnt_comp:he,enable_ref_frame_mvs:U,seq_choose_screen_content_tools:B,seq_force_screen_content_tools:A,seq_choose_integer_mv:z,seq_force_integer_mv:j,order_hint_bits_minus_1:K,enable_superres:te,enable_cdef:ne,enable_restoration:ie,color_config:re,film_grain_params_present:le}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),n=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:n}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let n=!1;e===1&&(n=!!this.f1());let l=!!this.f1(),f=t.ColorPrimaries.Unspecified,c=t.TransferCharacteristics.Unspecified,d=t.MatrixCoefficients.Unspecified;l&&(f=this.f(8),c=this.f(8),d=this.f(8));let a=!1,v,x,b=0,k=!1;if(n)a=!!this.f1(),v=!0,x=!0;else{if(f===t.ColorPrimaries.Bt709&&c===t.TransferCharacteristics.Srgb&&d===t.MatrixCoefficients.Identity)a=!0,v=!1,x=!1;else{switch(a=!!this.f1(),e){case 0:v=!0,x=!0;break;case 1:v=!1,x=!1;break;default:o==12?(v=!!this.f1(),v?x=!!this.f1():x=!1):(v=!0,x=!1);break}v&&x&&(b=this.f(2))}k=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:n,color_description_present_flag:l,color_primaries:f,transfer_characteristics:c,matrix_coefficients:d,color_range:a,subsampling_x:v,subsampling_y:x,chroma_sample_position:b,separate_uv_delta_q:k}}};function*at(t){let e=-1,r=0,i=!1;for(let o=0;o<t.length;o+=1){let n=t[o];if(i){if(n>3)throw new Error("Invalid data");i=!1;continue}if(n===0){r+=1;continue}let l=r;if(r=0,e===-1){if(l>=2&&n===1){e=o+1;continue}throw new Error("Invalid data")}if(!(l<2)){if(n===1){yield t.subarray(e,o-l),e=o+1;continue}if(l>2)throw new Error("Invalid data");switch(n){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield t.subarray(e,t.length)}var Ne=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#d(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#d(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#d(),i=this.readBytes(e);return this.#p(r),i}};var Vt={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},Qt={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function Jn(t){let e=new Ne(t);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),n=e.peek(8),l=!!e.next(),f=!!e.next(),c=!!e.next(),d=!!e.next(),a=!!e.next(),v=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let x=e.read(8),b=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let _=e.decodeExponentialGolombNumber();if(_===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let L=[];for(let y=0;y<(_!==3?8:12);y+=1)L[y]=!!e.next(),L[y]&&y<6}}e.decodeExponentialGolombNumber();let k=e.decodeExponentialGolombNumber();if(k===0)e.decodeExponentialGolombNumber();else if(k===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let _=e.decodeExponentialGolombNumber(),m=[];for(let L=0;L<_;L+=1)m[L]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let C=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber(),D=e.next();D||e.next(),e.next();let I=!!e.next(),P,S,h,T;I?(P=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber(),h=e.decodeExponentialGolombNumber(),T=e.decodeExponentialGolombNumber()):(P=0,S=0,h=0,T=0);let E=!!e.next();return{profile_idc:o,constraint_set:n,constraint_set0_flag:l,constraint_set1_flag:f,constraint_set2_flag:c,constraint_set3_flag:d,constraint_set4_flag:a,constraint_set5_flag:v,level_idc:x,seq_parameter_set_id:b,pic_width_in_mbs_minus1:C,pic_height_in_map_units_minus1:w,frame_mbs_only_flag:D,frame_cropping_flag:I,frame_crop_left_offset:P,frame_crop_right_offset:S,frame_crop_top_offset:h,frame_crop_bottom_offset:T}}function Zn(t){let e,r;for(let i of at(t))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function lt(t){let{sequenceParameterSet:e,pictureParameterSet:r}=Zn(t),{profile_idc:i,constraint_set:o,level_idc:n,pic_width_in_mbs_minus1:l,pic_height_in_map_units_minus1:f,frame_mbs_only_flag:c,frame_crop_left_offset:d,frame_crop_right_offset:a,frame_crop_top_offset:v,frame_crop_bottom_offset:x}=Jn(e),b=(l+1)*16,k=(f+1)*(2-c)*16,C=d*2,w=a*2,D=v*2,I=x*2,P=b-C-w,S=k-D-I;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:n,encodedWidth:b,encodedHeight:k,cropLeft:C,cropRight:w,cropTop:D,cropBottom:I,croppedWidth:P,croppedHeight:S}}var yr={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function ei(t){switch(t){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function ti(t){switch(t){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function ni(t){let e=new Ne(t);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function ii(t){let e=new Ne(t),r=e.read(4),i=!!e.next(),o=!!e.next(),n=e.read(6),l=e.read(3),f=!!e.next();e.skip(16);let c=tn(e,!0,l),d=!!e.next(),a=[],v=[],x=[];for(let L=d?0:l;L<=l;L+=1)a[L]=e.decodeExponentialGolombNumber(),v[L]=e.decodeExponentialGolombNumber(),x[L]=e.decodeExponentialGolombNumber();let b=e.read(6),k=e.decodeExponentialGolombNumber(),C=[];for(let L=1;L<=k;L+=1){C[L]=[];for(let y=0;y<=b;y+=1)C[L][y]=!!e.next()}let w=!!e.next(),D,I,P,S,h,T,E,_;if(w){D=e.read(32),I=e.read(32),P=!!e.next(),P&&(S=e.decodeExponentialGolombNumber()),h=e.decodeExponentialGolombNumber(),T=[],E=[!0],_=[];for(let L=0;L<h;L+=1)T[L]=e.decodeExponentialGolombNumber(),L>0&&(E[L]=!!e.next()),_[L]=nn(e,E[L],l)}let m=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:n,vps_max_sub_layers_minus1:l,vps_temporal_id_nesting_flag:f,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:d,vps_max_dec_pic_buffering_minus1:a,vps_max_num_reorder_pics:v,vps_max_latency_increase_plus1:x,vps_max_layer_id:b,vps_num_layer_sets_minus1:k,layer_id_included_flag:C,vps_timing_info_present_flag:w,vps_num_units_in_tick:D,vps_time_scale:I,vps_poc_proportional_to_timing_flag:P,vps_num_ticks_poc_diff_one_minus1:S,vps_num_hrd_parameters:h,hrd_layer_set_idx:T,cprms_present_flag:E,hrdParameters:_,vps_extension_flag:m}}function ri(t){let e=new Ne(t),r=e.read(4),i=e.read(3),o=!!e.next(),n=tn(e,!0,i),l=e.decodeExponentialGolombNumber(),f=e.decodeExponentialGolombNumber(),c;f===3&&(c=!!e.next());let d=e.decodeExponentialGolombNumber(),a=e.decodeExponentialGolombNumber(),v=!!e.next(),x,b,k,C;v&&(x=e.decodeExponentialGolombNumber(),b=e.decodeExponentialGolombNumber(),k=e.decodeExponentialGolombNumber(),C=e.decodeExponentialGolombNumber());let w=e.decodeExponentialGolombNumber(),D=e.decodeExponentialGolombNumber(),I=e.decodeExponentialGolombNumber(),P=[],S=[],h=[],T=!!e.next();for(let X=T?0:i;X<=i;X+=1)P[X]=e.decodeExponentialGolombNumber(),S[X]=e.decodeExponentialGolombNumber(),h[X]=e.decodeExponentialGolombNumber();let E=e.decodeExponentialGolombNumber(),_=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),L=e.decodeExponentialGolombNumber(),y=e.decodeExponentialGolombNumber(),Y=e.decodeExponentialGolombNumber(),V=!!e.next(),R,J;V&&(R=!!e.next(),R&&(J=oi(e)));let $=!!e.next(),he=!!e.next(),U=!!e.next(),B,A,z,j,K;U&&(B=e.read(4),A=e.read(4),z=e.decodeExponentialGolombNumber(),j=e.decodeExponentialGolombNumber(),K=!!e.next());let te=e.decodeExponentialGolombNumber(),ne=[];for(let X=0;X<te;X+=1)ne[X]=si(e,X,te,ne);let ie=!!e.next(),re,le,Q;if(ie){re=e.decodeExponentialGolombNumber(),le=[],Q=[];for(let X=0;X<re;X+=1)le[X]=e.read(I+4),Q[X]=!!e.next()}let xe=!!e.next(),_e=!!e.next(),u=!!e.next(),H;u&&(H=li(e,i));let O=!!e.next(),de,ce,fe,ge,p;if(O&&(de=!!e.next(),ce=!!e.next(),fe=!!e.next(),ge=!!e.next(),p=e.read(4)),de)throw new Error("Not implemented");let M;ce&&(M=ci(e));let W;if(fe&&(W=ui(e)),ge)throw new Error("Not implemented");let oe;if(p){oe=[];let X=0;for(;!e.ended;)oe[X]=!!e.next(),X+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:n,sps_seq_parameter_set_id:l,chroma_format_idc:f,separate_colour_plane_flag:c,pic_width_in_luma_samples:d,pic_height_in_luma_samples:a,conformance_window_flag:v,conf_win_left_offset:x,conf_win_right_offset:b,conf_win_top_offset:k,conf_win_bottom_offset:C,bit_depth_luma_minus8:w,bit_depth_chroma_minus8:D,log2_max_pic_order_cnt_lsb_minus4:I,sps_sub_layer_ordering_info_present_flag:T,sps_max_dec_pic_buffering_minus1:P,sps_max_num_reorder_pics:S,sps_max_latency_increase_plus1:h,log2_min_luma_coding_block_size_minus3:E,log2_diff_max_min_luma_coding_block_size:_,log2_min_luma_transform_block_size_minus2:m,log2_diff_max_min_luma_transform_block_size:L,max_transform_hierarchy_depth_inter:y,max_transform_hierarchy_depth_intra:Y,scaling_list_enabled_flag:V,sps_scaling_list_data_present_flag:R,scalingListData:J,amp_enabled_flag:$,sample_adaptive_offset_enabled_flag:he,pcm_enabled_flag:U,pcm_sample_bit_depth_luma_minus1:B,pcm_sample_bit_depth_chroma_minus1:A,log2_min_pcm_luma_coding_block_size_minus3:z,log2_diff_max_min_pcm_luma_coding_block_size:j,pcm_loop_filter_disabled_flag:K,num_short_term_ref_pic_sets:te,shortTermRefPicSets:ne,long_term_ref_pics_present_flag:ie,num_long_term_ref_pics_sps:re,lt_ref_pic_poc_lsb_sps:le,used_by_curr_pic_lt_sps_flag:Q,sps_temporal_mvp_enabled_flag:xe,strong_intra_smoothing_enabled_flag:_e,vui_parameters_present_flag:u,vuiParameters:H,sps_extension_present_flag:O,sps_range_extension_flag:de,sps_multilayer_extension_flag:ce,sps_3d_extension_flag:fe,sps_scc_extension_flag:ge,sps_extension_4bits:p,spsMultilayerExtension:M,sps3dExtension:W,sps_extension_data_flag:oe}}function Jt(t){let e=t.read(2),r=!!t.next(),i=t.read(5),o=t.peekBytes(4),n=[];for(let T=0;T<32;T+=1)n[T]=!!t.next();let l=t.peekBytes(6),f=!!t.next(),c=!!t.next(),d=!!t.next(),a=!!t.next(),v,x,b,k,C,w,D,I,P,S;i===4||n[4]||i===5||n[5]||i===6||n[6]||i===7||n[7]||i===8||n[8]||i===9||n[9]||i===10||n[10]||i===11||n[11]?(v=!!t.next(),x=!!t.next(),b=!!t.next(),k=!!t.next(),C=!!t.next(),w=!!t.next(),D=!!t.next(),I=!!t.next(),P=!!t.next(),i===5||n[5]||i===9||n[9]||i===10||n[10]||i===11||n[11]?(S=!!t.next(),t.skip(33)):t.skip(34)):i===2||n[2]?(t.skip(7),I=!!t.next(),t.skip(35)):t.skip(43);let h;return i===1||n[1]||i===2||n[2]||i===3||n[3]||i===4||n[4]||i===5||n[5]||i===9||n[9]||i===11||n[11]?h=!!t.next():t.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:n,constraintSet:l,progressive_source_flag:f,interlaced_source_flag:c,non_packed_constraint_flag:d,frame_only_constraint_flag:a,max_12bit_constraint_flag:v,max_10bit_constraint_flag:x,max_8bit_constraint_flag:b,max_422chroma_constraint_flag:k,max_420chroma_constraint_flag:C,max_monochrome_constraint_flag:w,intra_constraint_flag:D,one_picture_only_constraint_flag:I,lower_bit_rate_constraint_flag:P,max_14bit_constraint_flag:S,inbld_flag:h}}function tn(t,e,r){let i;e&&(i=Jt(t));let o=t.read(8),n=[],l=[];for(let d=0;d<r;d+=1)n[d]=!!t.next(),l[d]=!!t.next();if(r>0)for(let d=r;d<8;d+=1)t.read(2);let f=[],c=[];for(let d=0;d<r;d+=1)n[d]&&(f[d]=Jt(t)),l[d]&&(c[d]=t.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:n,sub_layer_level_present_flag:l,subLayerProfileTier:f,sub_layer_level_idc:c}}function oi(t){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!t.next())t.decodeExponentialGolombNumber();else{let n=8,l=Math.min(64,1<<4+(r<<1));r>1&&(n=t.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let f=0;f<l;f+=1){let c=t.decodeExponentialGolombNumber();n=(n+c+256)%256,e[r][i][f]=n}}}return e}function si(t,e,r,i){let o=!1;e!==0&&(o=!!t.next());let n=0,l=!1,f=0,c=[],d=[],a=0,v=0,x=[],b=[],k=[],C=[];if(o){e===r&&(n=t.decodeExponentialGolombNumber()),l=!!t.next(),f=t.decodeExponentialGolombNumber();let w=e-(n+1),D=i[w],I=D.num_negative_pics+D.num_positive_pics;for(let y=0;y<=I;y+=1)c[y]=!!t.next(),c[y]?d[y]=!0:d[y]=!!t.next();let P=(1-2*Number(l))*(f+1),S=[],h=[],T=[],E=[],_=0;for(let y=0;y<D.num_negative_pics;y+=1)_-=D.delta_poc_s0_minus1[y]+1,S[y]=_;_=0;for(let y=0;y<D.num_positive_pics;y+=1)_+=D.delta_poc_s1_minus1[y]+1,h[y]=_;let m=0;if(D.num_positive_pics>0)for(let y=D.num_positive_pics-1;y>=0;y-=1)_=h[y]+P,_<0&&d[D.num_negative_pics+y]&&(T[m]=_,b[m]=c[D.num_negative_pics+y],m+=1);P<0&&d[I]&&(T[m]=P,b[m]=c[I],m+=1);for(let y=0;y<D.num_negative_pics;y+=1)_=S[y]+P,_<0&&d[y]&&(T[m]=_,b[m]=c[y],m+=1);a=m;let L=0;for(m=0;m<a;m+=1){let y=T[m];x[m]=-(y-L-1),L=y}if(m=0,D.num_negative_pics>0)for(let y=D.num_negative_pics-1;y>=0;y-=1)_=S[y]+P,_>0&&d[y]&&(E[m]=_,C[m]=c[y],m+=1);P>0&&d[I]&&(E[m]=P,C[m]=c[I],m+=1);for(let y=0;y<D.num_positive_pics;y+=1)_=h[y]+P,_>0&&d[D.num_negative_pics+y]&&(E[m]=_,C[m]=c[D.num_negative_pics+y],m+=1);for(v=m,L=0,m=0;m<v;m+=1){let y=E[m];k[m]=y-L-1,L=y}}else{a=t.decodeExponentialGolombNumber(),v=t.decodeExponentialGolombNumber();for(let w=0;w<a;w+=1)x[w]=t.decodeExponentialGolombNumber(),b[w]=!!t.next();for(let w=0;w<v;w+=1)k[w]=t.decodeExponentialGolombNumber(),C[w]=!!t.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:n,delta_rps_sign:l,abs_delta_rps_minus1:f,used_by_curr_pic_flag:c,use_delta_flag:d,num_negative_pics:a,num_positive_pics:v,delta_poc_s0_minus1:x,used_by_curr_pic_s0_flag:b,delta_poc_s1_minus1:k,used_by_curr_pic_s1_flag:C}}var ai={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function li(t,e){let r=!!t.next(),i,o,n;r&&(i=t.read(8),i===ai.Extended&&(o=t.read(16),n=t.read(16)));let l=!!t.next(),f;l&&(f=!!t.next());let c=!!t.next(),d,a,v,x,b,k;c&&(d=t.read(3),a=!!t.next(),v=!!t.next(),v&&(x=t.read(8),b=t.read(8),k=t.read(8)));let C=!!t.next(),w,D;C&&(w=t.decodeExponentialGolombNumber(),D=t.decodeExponentialGolombNumber());let I=!!t.next(),P=!!t.next(),S=!!t.next(),h=!!t.next(),T,E,_,m;h&&(T=t.decodeExponentialGolombNumber(),E=t.decodeExponentialGolombNumber(),_=t.decodeExponentialGolombNumber(),m=t.decodeExponentialGolombNumber());let L=!!t.next(),y,Y,V,R,J,$;L&&(y=t.read(32),Y=t.read(32),V=!!t.next(),V&&(R=t.decodeExponentialGolombNumber()),J=!!t.next(),J&&($=nn(t,!0,e)));let he=!!t.next(),U,B,A,z,j,K,te,ne;return he&&(U=!!t.next(),B=!!t.next(),A=!!t.next(),z=t.decodeExponentialGolombNumber(),j=t.decodeExponentialGolombNumber(),K=t.decodeExponentialGolombNumber(),te=t.decodeExponentialGolombNumber(),ne=t.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:n,overscan_info_present_flag:l,overscan_appropriate_flag:f,video_signal_type_present_flag:c,video_format:d,video_full_range_flag:a,colour_description_present_flag:v,colour_primaries:x,transfer_characteristics:b,matrix_coeffs:k,chroma_loc_info_present_flag:C,chroma_sample_loc_type_top_field:w,chroma_sample_loc_type_bottom_field:D,neutral_chroma_indication_flag:I,field_seq_flag:P,frame_field_info_present_flag:S,default_display_window_flag:h,def_disp_win_left_offset:T,def_disp_win_right_offset:E,def_disp_win_top_offset:_,def_disp_win_bottom_offset:m,vui_timing_info_present_flag:L,vui_num_units_in_tick:y,vui_time_scale:Y,vui_poc_proportional_to_timing_flag:V,vui_num_ticks_poc_diff_one_minus1:R,vui_hrd_parameters_present_flag:J,vui_hrd_parameters:$,bitstream_restriction_flag:he,tiles_fixed_structure_flag:U,motion_vectors_over_pic_boundaries_flag:B,restricted_ref_pic_lists_flag:A,min_spatial_segmentation_idc:z,max_bytes_per_pic_denom:j,max_bits_per_min_cu_denom:K,log2_max_mv_length_horizontal:te,log2_max_mv_length_vertical:ne}}function nn(t,e,r){let i,o,n,l,f,c,d,a,v,x,b,k,C;e&&(i=!!t.next(),o=!!t.next(),(i||o)&&(n=!!t.next(),n&&(l=t.read(8),f=t.read(5),c=!!t.next(),d=t.read(5)),a=t.read(4),v=t.read(4),n&&(x=t.read(4)),b=t.read(5),k=t.read(5),C=t.read(5)));let w=[],D=[],I=[],P=[],S=[],h=[],T=[];for(let E=0;E<=r;E+=1)w[E]=!!t.next(),w[E]||(D[E]=!!t.next()),D[E]?I[E]=t.decodeExponentialGolombNumber():P[E]=!!t.next(),P[E]||(S[E]=t.decodeExponentialGolombNumber()),i&&(h[E]=Zt(t,E,en(S[E]))),o&&(T[E]=Zt(t,E,en(S[E])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:n,tick_divisor_minus2:l,du_cpb_removal_delay_increment_length_minus1:f,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:d,bit_rate_scale:a,cpb_size_scale:v,cpb_size_du_scale:x,initial_cpb_removal_delay_length_minus1:b,au_cpb_removal_delay_length_minus1:k,dpb_output_delay_length_minus1:C,fixed_pic_rate_general_flag:w,fixed_pic_rate_within_cvs_flag:D,elemental_duration_in_tc_minus1:I,low_delay_hrd_flag:P,cpb_cnt_minus1:S,nalHrdParameters:h,vclHrdParameters:T}}function Zt(t,e,r){let i=[],o=[],n=[],l=[],f=[];for(let c=0;c<r;c+=1)i[c]=t.decodeExponentialGolombNumber(),o[c]=t.decodeExponentialGolombNumber(),e>0&&(f[c]=!!t.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:n,bit_rate_du_value_minus1:l,cbr_flag:f}}function en(t){return t+1}function di(t){let e,r,i,o=0;for(let n of at(t)){let l=ni(n),f={...l,data:n,rbsp:n.subarray(2)};switch(l.nal_unit_type){case 32:e=f;break;case 33:r=f;break;case 34:i=f;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function ci(t){return{inter_view_mv_vert_constraint_flag:!!t.next()}}function ui(t){let e=[],r=[];e[0]=!!t.next(),r[0]=!!t.next();let i=t.decodeExponentialGolombNumber(),o=!!t.next(),n=!!t.next(),l=!!t.next(),f=!!t.next();e[1]=!!t.next(),r[1]=!!t.next();let c=!!t.next(),d=t.decodeExponentialGolombNumber(),a=!!t.next(),v=!!t.next(),x=!!t.next(),b=!!t.next(),k=!!t.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:n,vsp_mc_enabled_flag:l,dbbp_enabled_flag:f,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:d,intra_contour_enabled_flag:a,intra_dc_only_wedge_enabled_flag:v,cqt_cu_part_pred_enabled_flag:x,inter_dc_only_enabled_flag:b,skip_intra_enabled_flag:k}}function rn(t){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=di(t),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:n,profile_idc:l,profileCompatibilitySet:f,constraintSet:c},general_level_idc:d}}=ii(e.rbsp),{chroma_format_idc:a,pic_width_in_luma_samples:v,pic_height_in_luma_samples:x,conf_win_left_offset:b=0,conf_win_right_offset:k=0,conf_win_top_offset:C=0,conf_win_bottom_offset:w=0}=ri(r.rbsp),D=ei(a),I=ti(a),P=v-D*(b+k),S=x-I*(C+w);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:l,generalProfileCompatibilitySet:f,generalTierFlag:n,generalLevelIndex:d,generalConstraintSet:c,encodedWidth:v,encodedHeight:x,cropLeft:b,cropRight:k,cropTop:C,cropBottom:w,croppedWidth:P,croppedHeight:S}}function Ct(t){return t.toString(16).toUpperCase()}function dt(t){return t.toString(16).toUpperCase().padStart(2,"0")}function ze(t){return t.toString(10).padStart(2,"0")}var ct=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new Fe(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[n=0],max_frame_width_minus_1:l,max_frame_height_minus_1:f,color_config:{BitDepth:c,mono_chrome:d,subsampling_x:a,subsampling_y:v,chroma_sample_position:x,color_description_present_flag:b}}=i,k,C,w,D;b?{color_primaries:k,transfer_characteristics:C,matrix_coefficients:w,color_range:D}=i.color_config:(k=Fe.ColorPrimaries.Bt709,C=Fe.TransferCharacteristics.Bt709,w=Fe.MatrixCoefficients.Bt709,D=!1);let I=l+1,P=f+1;this.#t(I,P);let S=["av01",o.toString(16),ze(n)+(i.seq_tier[0]?"H":"M"),ze(c),d?"1":"0",(a?"1":"0")+(v?"1":"0")+x.toString(),ze(k),ze(C),ze(w),D?"1":"0"].join(".");this.#n={codec:S,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var Oe=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var ut=class extends Oe{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:n,croppedHeight:l}=lt(e);return this.#e(n,l),{codec:"avc1."+dt(r)+dt(i)+dt(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var pt=class extends Oe{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:n,generalLevelIndex:l,generalConstraintSet:f,croppedWidth:c,croppedHeight:d}=rn(e);return this.#e(c,d),{codec:["hev1",["","A","B","C"][r]+i.toString(),Ct(Kt(o,0)),(n?"H":"L")+l.toString(),...Array.from(f,Ct)].join("."),codedWidth:c,codedHeight:d,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var ft=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var Xe=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var on=Symbol("undefined"),Ye=class extends Xe{#e=on;addEventListener(e){return this.#e!==on&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var ht=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var mt=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(n=>{n?i(n):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var sn=new ht(()=>new mt,4),Ie=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#d=0;get framesSkipped(){return this.#d}#p=new Ye;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#c;#f;#_=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#c&&(this.#c.close(),this.#d+=1),this.#c=o;return}this.#y(o)},error:o=>{this.#v(o)}}),this.#e){case Me.H264:this.#n=new ut(this.#u,this.#h,this.#i);break;case Me.H265:this.#n=new pt(this.#u,this.#h,this.#i);break;case Me.AV1:this.#n=new ct(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new st({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#x()}#v(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#y(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#c){let r=this.#c;this.#c=void 0,await this.#y(r)}this.#m=!1}catch(r){this.#v(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#x=()=>{this.#s>0&&(this.#a+=1,this.#d+=this.#s-1,this.#s=0),this.#_=requestAnimationFrame(this.#x)};async snapshot(){let e=this.#f;if(!e)return;let r=await sn.borrow(),i=await r.capture(e);return sn.return(r),i}dispose(){cancelAnimationFrame(this.#_),this.#u.state!=="closed"&&this.#u.close(),this.#c?.close(),this.#f?.close()}};var je=Ue(dn(),1),Tn=Ue(wn(),1);var fi={},Ze,Sn=!1,Lt=[],bt=0,At=new Map;function pi(t,e){return At.set(t,e),{dispose(){At.delete(t)}}}var _t=class extends ft{streamId;#e=new Xe;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(pi(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){Ze.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),Ze.postMessage({type:"release",renderStateId:this.streamId})}};function En(){if(Ze||(Ze=new Worker(new URL("./worker.js",fi.url),{type:"module"}),Ze.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":Sn=!0;for(let r of Lt)r.resolve(new _t(bt)),bt+=1;Lt.length=0;break;case"pictureReady":At.get(e.renderStateId)?.(e);break}})),!Sn){let e=new He;return Lt.push(e),e.promise}let t=new _t(bt);return bt+=1,Promise.resolve(t)}var hi=()=>{};function qe(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var kn=class{static capabilities={h264:{maxProfile:Vt.Baseline,maxLevel:Qt.Level4}};#e;get renderer(){return this.#e}#t=new Ye;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=qe(),this.#l=new st({write:async r=>{switch(r.type){case"configuration":await this.#d(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#d(e){if(this.dispose(),this.#a=new He,!this.#s){let k=qe(),C={failIfMajorPerformanceCaveat:!0},w=k.getContext("webgl2",C)||k.getContext("webgl",C);this.#s=Tn.default.attach(this.#e,{webGL:!!w})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:n,cropLeft:l,cropTop:f}=lt(e);this.#i=o,this.#n=n,this.#t.fire({width:o,height:n});let c=r/2,d=i/2,a=je.default.format({width:r,height:i,chromaWidth:c,chromaHeight:d,cropLeft:l,cropTop:f,cropWidth:o,cropHeight:n,displayWidth:o,displayHeight:n}),v=await En();this.#a.resolve(v);let x=r*i,b=x+c*d;v.onPictureReady(({data:k})=>{this.#o+=1;let C=new Uint8Array(k),w=je.default.frame(a,je.default.lumaPlane(a,C,r,0),je.default.chromaPlane(a,C,c,x),je.default.chromaPlane(a,C,c,b));this.#s.drawFrame(w)}),v.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(hi),this.#a=void 0}};var $e=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=qe()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var Ke=class extends $e{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var mi=Promise.resolve();function Pn(t,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return t.getContext("webgl2",r)||t.getContext("webgl",r)}var Be=class t extends $e{static vertexShaderSource=`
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
`;static get isSupported(){let e=qe();return!!Pn(e)}#e;constructor(e,r){super(e);let i=Pn(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,t.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let n=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(n,t.fragmentShaderSource),i.compileShader(n),!i.getShaderParameter(n,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(n));let l=i.createProgram();if(i.attachShader(l,o),i.attachShader(l,n),i.linkProgram(l),!i.getProgramParameter(l,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(l));i.useProgram(l);let f=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,f),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let c=i.getAttribLocation(l,"xy");i.vertexAttribPointer(c,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(c);let d=i.createTexture();i.bindTexture(i.TEXTURE_2D,d),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),mi}};var pe=Ge("react"),Qe="/dsh-go-bridge/api",gi="/dsh-go-bridge/ws";async function Cn(t){let e=await fetch(`${Qe}${t}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function ke(t,e={}){let r=await fetch(`${Qe}${t}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var Te=null,tt=!1,me=null,Ve=null,We=0,Dt=new Set,Mt=new Set,Nt=new Set;function et(){for(let t of Dt)t()}function Se(t){Te=t,et()}function It(){if(typeof window>"u"||We<=0||me&&(me.readyState===WebSocket.OPEN||me.readyState===WebSocket.CONNECTING))return;let t=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${t}//${location.host}${gi}`);e.binaryType="arraybuffer",me=e,e.onopen=()=>{tt=!0,et()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of Mt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)Te=i.state,et();else if(i.type==="control-rejected"&&i.message)for(let o of Nt)o(i.message)}catch{}},e.onclose=()=>{me===e&&(me=null),tt=!1,et(),We>0&&Ve===null&&(Ve=window.setTimeout(()=>{Ve=null,It()},1200))},e.onerror=()=>{e.close()}}function bi(){if(me){try{me.close()}catch{}me=null}It()}function _i(){return We+=1,We===1&&(Cn("/state").then(t=>{Te=t,et()}).catch(()=>{}),It()),()=>{We=Math.max(0,We-1),We===0&&(Ve!==null&&(window.clearTimeout(Ve),Ve=null),me?.close(),me=null,tt=!1)}}function vi(t){return Mt.add(t),()=>{Mt.delete(t)}}function vt(t={}){let[e,r]=(0,pe.useState)(Te),[i,o]=(0,pe.useState)(tt),{onControlRejected:n}=t;(0,pe.useEffect)(()=>{let h=()=>{r(Te),o(tt)};Dt.add(h),h();let T=_i();return()=>{Dt.delete(h),T()}},[]),(0,pe.useEffect)(()=>{if(n)return Nt.add(n),()=>{Nt.delete(n)}},[n]);let l=(0,pe.useCallback)(async()=>{let h=await Cn("/state");return Se(h),h},[]),f=(0,pe.useCallback)(async()=>{let h=await ke("/connect");return Se(h),h},[]),c=(0,pe.useCallback)(async()=>{let h=await ke("/disconnect");return Se(h),h},[]),d=(0,pe.useCallback)(async()=>{let h=await ke("/reconnect");return Se(h),h},[]),a=(0,pe.useCallback)(async()=>{let h=await ke("/screen/retry");return Se(h),h},[]),v=(0,pe.useCallback)(async(h="other")=>ke("/phone-run-end",{completion:h}),[]),x=(0,pe.useCallback)(async(h,T=!0)=>{let E=await ke("/pair/usb",{...h?{serial:h}:{},enableWireless:T});return Se(E),E},[]),b=(0,pe.useCallback)(async(h,T)=>{let E=await ke("/pair/wireless",{pairAddress:h.trim(),pairingCode:T.trim()});return Se(E),E},[]),k=(0,pe.useCallback)(async(h={})=>{let T=await ke("/unpair",{revokeOnPhone:h.revokeOnPhone??!0,...h.bridgeInstanceId?{bridgeInstanceId:h.bridgeInstanceId}:{}});return Se(T),T},[]),C=(0,pe.useCallback)(h=>{me&&me.readyState===WebSocket.OPEN&&me.send(JSON.stringify({type:"control",command:h}))},[]),w=(0,pe.useCallback)(()=>{me&&me.readyState===WebSocket.OPEN&&me.send(JSON.stringify({type:"request-keyframe"}))},[]),D=(0,pe.useCallback)(async h=>{Te&&Se({...Te,controlMode:h,handoffAlert:h==="takeover"?null:Te.handoffAlert}),me&&me.readyState===WebSocket.OPEN?me.send(JSON.stringify({type:"set-control-mode",mode:h})):await ke("/control-mode",{mode:h})},[]),I=(0,pe.useCallback)(async h=>{let T=await ke("/tool-scope",{scope:h});T.state?Se(T.state):Te&&Se({...Te,toolScope:h})},[]),P=(0,pe.useCallback)(async h=>{let T=await ke("/quality",{preset:h});T.state&&Se(T.state)},[]),S=(0,pe.useCallback)(async h=>{await ke("/display",{displayId:h}),Te&&Se({...Te,activeDisplayId:h,displayFallbackAlert:null})},[]);return{state:e,wsConnected:i,registerFrameHandler:vi,refreshState:l,connect:f,disconnect:c,reconnect:d,retryScreen:a,endPhoneRun:v,pairUsb:x,pairWireless:b,unpair:k,sendControl:C,requestKeyframe:w,softReconnectWs:bi,switchControlMode:D,setToolScope:I,setQualityPreset:P,setActiveDisplay:S}}var yi=4;function Ln(t,e){let r=t>e,i=78,o=t>0&&e>0?t/e:r?20/9:9/20,n=typeof screen<"u"?Math.max(480,screen.availWidth-80):1280,l=typeof screen<"u"?Math.max(360,screen.availHeight-80):760;if(r){let a=Math.min(820,n),v=Math.round(a/o),x=Math.min(l,Math.max(280,v+i)),b=Math.min(n,Math.round((x-i)*o));return{width:Math.max(460,b+16),height:x}}let f=Math.min(760,l),c=Math.max(360,f-i);return{width:Math.min(n,Math.max(300,Math.round(c*o)+16)),height:f}}function xi(t){try{let e=window.getComputedStyle(document.documentElement),r=[];for(let l=0;l<e.length;l++){let f=e[l];if(f.startsWith("--dsw-")||f.startsWith("--dsh-")){let c=e.getPropertyValue(f).trim();c&&r.push(`${f}: ${c};`)}}let i=document.documentElement.getAttribute("data-theme"),o=document.documentElement.getAttribute("data-color-scheme");i&&t.documentElement.setAttribute("data-theme",i),o&&t.documentElement.setAttribute("data-color-scheme",o),document.documentElement.className&&(t.documentElement.className=document.documentElement.className);let n=t.createElement("style");n.textContent=(r.length>0?`:root { ${r.join(" ")} }
`:"")+`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: var(--dsw-alias-bg-base, #111318); color: var(--dsw-alias-label-primary, #f2f4f8); }
`+ot,t.head.appendChild(n)}catch{let e=t.createElement("style");e.textContent=`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111318; color: #f2f4f8; }
`+ot,t.head.appendChild(e)}}function Bt(){if(typeof window>"u")return!1;let t=window.documentPictureInPicture;return!!(t&&typeof t.requestWindow=="function")}async function An(t){let e=Ln(t.initialDims.width,t.initialDims.height),r=window.documentPictureInPicture,i=null;if(r&&typeof r.requestWindow=="function"?i=await r.requestWindow({width:e.width,height:e.height}):i=window.open("","dsh-go-bridge-phone-pip",`popup=yes,width=${e.width},height=${e.height},resizable=yes,scrollbars=no`),!i||!i.document)throw new Error("\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u72EC\u7ACB\u60AC\u6D6E\u5C0F\u7A97\uFF0C\u8BF7\u5141\u8BB8\u5F39\u51FA\u7A97\u53E3\u6216\u4F7F\u7528\u9875\u5185\u60AC\u6D6E\u7A97");let o=i.document;o.title=`${t.deviceTitle||"\u624B\u673A\u5C4F\u5E55"} - DSH Go`,o.body.innerHTML="",xi(o);let n=t.controlMode,l=t.qualityPreset,f=t.activeDisplayId,c=null,d=!0,a={...t.initialDims},v=a.width>a.height,x=null,b=0,k=!1,C=o.createElement("div");C.className="dshgb-panel dshgb-pip-root";let w=o.createElement("div");w.className="dshgb-topbar";let D=o.createElement("div");D.style.cssText="display:flex;align-items:center;gap:6px;min-width:0;flex:1;";let I=o.createElement("span");I.style.cssText="font-weight:600;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;",I.textContent=t.deviceTitle||"\u624B\u673A\u5C4F\u5E55";let P=o.createElement("span");P.className="dshgb-status-pill ready",P.textContent="\u7B49\u5F85\u89C6\u9891\u2026",D.append(I,P);let S=o.createElement("div");S.style.cssText="display:flex;align-items:center;gap:4px;flex-shrink:0;";let h=o.createElement("select");h.className="dshgb-quality-select",h.setAttribute("aria-label","\u753B\u9762\u5E27\u7387\u6863\u4F4D");for(let[u,H]of[["high","60fps"],["balanced","30fps"],["low","15fps"]]){let O=o.createElement("option");O.value=u,O.textContent=H,u===l&&(O.selected=!0),h.appendChild(O)}h.addEventListener("change",()=>{let u=h.value;l=u,t.onChangeQuality(u)});let T=o.createElement("button");T.type="button",T.className=`dshgb-ghost-btn ${n==="takeover"?"active":""}`,T.textContent=n==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",T.addEventListener("click",()=>{let u=n==="takeover"?"view-only":"takeover";n=u,he(),t.onSwitchControlMode(u)});let E=o.createElement("button");E.type="button",E.className="dshgb-ghost-btn",E.title="\u5173\u95ED\u7F6E\u9876\u5C0F\u7A97\u5E76\u6536\u56DE\u4FA7\u8FB9\u680F",E.textContent="\u6536\u56DE",E.addEventListener("click",()=>{_e(!0)}),S.append(h,T,E),w.append(D,S);let _=o.createElement("div");_.className="dshgb-stage-wrap",_.style.padding="6px 8px 4px";let m=o.createElement("div");m.tabIndex=0,m.className=`dshgb-screen-stage ${n==="takeover"?"takeover":""}`,m.style.cssText="user-select:none;-webkit-user-select:none;touch-action:none;outline:none;";let L=o.createElement("canvas");L.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let y=o.createElement("img");y.draggable=!1,y.alt="\u624B\u673A\u753B\u9762",y.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let Y=o.createElement("div");Y.style.cssText="font-size:12.5px;color:var(--dsw-alias-label-secondary, #9ca3af);",Y.textContent="\u6B63\u5728\u540C\u6B65\u624B\u673A\u89C6\u9891\u6D41\u2026",m.append(L,y,Y),_.appendChild(m);let V=o.createElement("div");V.className="dshgb-bottombar";let R=(u,H)=>{let O=o.createElement("button");return O.type="button",O.className="dshgb-bottom-btn",O.textContent=u,O.addEventListener("click",H),O},J=u=>{n!=="takeover"&&(n="takeover",he(),t.onSwitchControlMode("takeover")),t.onSendControl({type:"key",keyCode:u})},$=R("\u606F\u5C4F",()=>{d=!d,$.textContent=d?"\u606F\u5C4F":"\u5524\u9192",t.onSendControl({type:"screen-power",on:d})});V.append(R("\u8FD4\u56DE",()=>J(4)),R("\u4E3B\u9875",()=>J(3)),R("\u591A\u4EFB\u52A1",()=>J(187)),$,R("\u622A\u56FE",()=>{let u=`${window.location.origin}${Qe}/screenshot.png?displayId=${f}&t=${Date.now()}`,H=document.createElement("a");H.href=u,H.download=`phone-screen-${Date.now()}.png`,H.target="_blank",H.click()})),C.append(w,_,V),o.body.appendChild(C);function he(){T.textContent=n==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",T.className=`dshgb-ghost-btn ${n==="takeover"?"active":""}`,m.className=`dshgb-screen-stage ${n==="takeover"?"takeover":""}`,m.style.cursor=n==="takeover"?"pointer":"default"}he();let U=null,B=null,A=null,z=0,j=performance.now();function K(){let u=U;if(U=null,!!u){try{u.disposeSize?.()}catch{}try{u.writer.releaseLock()}catch{}try{u.decoder.dispose()}catch{}}}function te(){A&&(URL.revokeObjectURL(A),A=null),y.style.display="none"}function ne(u,H){if(u<=0||H<=0)return;a={width:u,height:H};let O=u>H;if(O!==v){v=O;let de=Ln(u,H);try{i?.resizeTo(de.width,de.height)}catch{}}}function ie(){if(!Ie.isSupported)return null;try{let u=Be.isSupported?new Be(L,!1):new Ke(L),H=new Ie({codec:Me.H264,renderer:u}),O=H.sizeChanged(({width:ce,height:fe})=>{ne(ce,fe)}),de=H.writable.getWriter();return U={decoder:H,writer:de,configured:!1,waitingForKeyframe:!0,disposeSize:typeof O=="function"?O:void 0},U}catch{return null}}function re(){K();let u=ie();u&&B&&(u.configured=!0,u.waitingForKeyframe=!0,u.writer.write({type:"configuration",data:B.slice()}).catch(()=>K())),t.onRequestKeyframe()}let le=t.registerFrameHandler(u=>{if(k||u.byteLength===0)return;let H=new DataView(u),O=H.getUint8(0);if(u.byteLength===1&&O===yi||u.byteLength<=14)return;let de=H.getUint32(1,!1),ce=H.getUint32(5,!1),fe=H.getUint8(13),ge=new Uint8Array(u,14),p=performance.now();if(O===1){let M=de>0&&ce>0&&(de!==a.width||ce!==a.height);ne(de,ce);let W=ge.slice(),oe=!B||B.byteLength!==W.byteLength||B.some((X,Z)=>X!==W[Z]);if(B=W,(M||oe||!U)&&(K(),ie()),!U)return;U.configured=!0,U.waitingForKeyframe=!0,te(),Y.style.display="none",L.style.display="block",U.writer.write({type:"configuration",data:W}).catch(()=>re());return}if(O===3){ne(de,ce);let M=fe===2?"image/jpeg":fe===3?"image/webp":"image/png",W=URL.createObjectURL(new Blob([ge.slice()],{type:M}));A&&URL.revokeObjectURL(A),A=W,y.src=W,L.style.display="none",Y.style.display="none",y.style.display="block",P.textContent="\u9759\u5E27\u6A21\u5F0F";return}if(O===2){let M=(fe&1)!==0,W=U;if(!W){if(W=ie(),!W)return;if(B)W.configured=!0,W.waitingForKeyframe=!0,W.writer.write({type:"configuration",data:B.slice()}).catch(()=>re());else{t.onRequestKeyframe();return}}if(W.waitingForKeyframe){if(!M)return;W.waitingForKeyframe=!1}te(),Y.style.display="none",L.style.display="block";let oe=BigInt(Math.round(p))*1000n;if(W.writer.write({type:"data",keyframe:M,pts:oe,data:ge.slice()}).catch(()=>re()),z+=1,p-j>=1e3){let X=Math.round(z*1e3/(p-j));P.textContent=`${X}fps${c!==null?` \xB7 ${c}ms`:""}`,z=0,j=p}}});function Q(u,H){let O=m.getBoundingClientRect(),{width:de,height:ce}=a;if(O.width<=0||O.height<=0||de<=0||ce<=0)return null;let fe=Math.min(O.width/de,O.height/ce),ge=de*fe,p=ce*fe,M=O.left+(O.width-ge)/2,W=O.top+(O.height-p)/2;return{x:Math.max(0,Math.min(de-1,Math.round((u-M)/fe))),y:Math.max(0,Math.min(ce-1,Math.round((H-W)/fe))),width:de,height:ce}}m.addEventListener("contextmenu",u=>{n==="takeover"&&u.preventDefault()}),m.addEventListener("pointerdown",u=>{if(m.focus(),u.button===2){n==="takeover"&&(u.preventDefault(),t.onSendControl({type:"key",keyCode:4}));return}if(u.button!==0||n!=="takeover")return;let H=Q(u.clientX,u.clientY);H&&(m.setPointerCapture(u.pointerId),x=u.pointerId,t.onSendControl({type:"touch-down",pointerId:u.pointerId,...H}))}),m.addEventListener("pointermove",u=>{if(n!=="takeover"||x!==u.pointerId)return;let H=performance.now();if(H-b<14)return;b=H;let O=Q(u.clientX,u.clientY);O&&t.onSendControl({type:"touch-move",pointerId:u.pointerId,...O})});let xe=u=>{if(x!==u.pointerId)return;if(x=null,m.hasPointerCapture(u.pointerId))try{m.releasePointerCapture(u.pointerId)}catch{}if(n!=="takeover")return;let H=Q(u.clientX,u.clientY);H&&t.onSendControl({type:"touch-up",pointerId:u.pointerId,...H})};m.addEventListener("pointerup",xe),m.addEventListener("pointercancel",xe),m.addEventListener("wheel",u=>{if(n!=="takeover")return;let H=Q(u.clientX,u.clientY);H&&(u.preventDefault(),t.onSendControl({type:"scroll",...H,deltaX:Math.max(-1,Math.min(1,-u.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-u.deltaY/120))}))},{passive:!1}),m.addEventListener("keydown",u=>{if(u.ctrlKey&&u.shiftKey&&u.key.toLowerCase()==="t"){u.preventDefault();let H=n==="takeover"?"view-only":"takeover";n=H,he(),t.onSwitchControlMode(H);return}n!=="takeover"||u.isComposing||(u.key==="Backspace"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:67})):u.key==="Enter"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:66})):u.key==="Escape"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:4})):u.key==="ArrowUp"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:19})):u.key==="ArrowDown"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:20})):u.key==="ArrowLeft"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:21})):u.key==="ArrowRight"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:22})):u.key.length===1&&!u.ctrlKey&&!u.metaKey&&!u.altKey&&(u.preventDefault(),t.onSendControl({type:"text",text:u.key})))}),m.addEventListener("paste",u=>{if(n!=="takeover")return;let H=u.clipboardData?.getData("text");H&&(u.preventDefault(),t.onSendControl({type:"clipboard-set",text:H,paste:!0}))});function _e(u){if(!k){if(k=!0,le(),K(),te(),u&&i&&!i.closed)try{i.close()}catch{}t.onClose()}}return i.addEventListener("pagehide",()=>_e(!1),{once:!0}),i.addEventListener("beforeunload",()=>_e(!1),{once:!0}),t.onRequestKeyframe(),{window:i,updateMeta(u){k||(u.deviceTitle&&(I.textContent=u.deviceTitle,o.title=`${u.deviceTitle} - DSH Go`),u.controlMode&&u.controlMode!==n&&(n=u.controlMode,he()),u.qualityPreset&&u.qualityPreset!==l&&(l=u.qualityPreset,h.value=u.qualityPreset),typeof u.activeDisplayId=="number"&&(f=u.activeDisplayId),u.rttMs!==void 0&&(c=u.rttMs))},close(){_e(!0)}}}var G=Ue(Ge("react"),1);var wi=4,Si=1e3,Ei=4e3,ki=8e3;function Ti(t){return t===2?"image/jpeg":t===3?"image/webp":"image/png"}function Dn(t){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,onRequestKeyframe:n,onSoftReconnect:l,onRetryScreen:f,onFpsChange:c,onDimensionsChange:d,state:a,activeDisplayId:v,activeScreenTransport:x,scrcpyAvailable:b=!0,scrcpyServerPath:k,scrcpyAvailableReason:C,screenError:w,statusDetail:D}=t,I=(0,G.useRef)(null),P=(0,G.useRef)(null),S=(0,G.useRef)(null),h=(0,G.useRef)(null),T=(0,G.useRef)(null),E=(0,G.useRef)({width:1080,height:2400}),_=(0,G.useRef)(null),m=(0,G.useRef)(0),L=(0,G.useRef)(0),y=(0,G.useRef)({count:0,lastMark:performance.now()}),Y=(0,G.useRef)(null),V=(0,G.useRef)(!1),[R,J]=(0,G.useState)(!1),[$,he]=(0,G.useState)(null),[U,B]=(0,G.useState)(!1),[A,z]=(0,G.useState)(!1),[j,K]=(0,G.useState)(!1),[te,ne]=(0,G.useState)({width:1080,height:2400});(0,G.useEffect)(()=>{d?.(te)},[d,te]);let ie=R||$!==null,re=(0,G.useCallback)(()=>{T.current&&(URL.revokeObjectURL(T.current),T.current=null),he(null)},[]),le=(0,G.useCallback)(()=>{let p=S.current;if(S.current=null,!!p){try{p.disposeSizeListener?.()}catch{}try{p.writer.releaseLock()}catch{}try{p.decoder.dispose()}catch{}}},[]),Q=(0,G.useCallback)(()=>{let p=P.current;if(!p||!Ie.isSupported)return null;try{let M=Be.isSupported?new Be(p,!1):new Ke(p),W=new Ie({codec:Me.H264,renderer:M}),oe=W.sizeChanged(({width:ae,height:be})=>{ae>0&&be>0&&(E.current={width:ae,height:be},ne(se=>se.width===ae&&se.height===be?se:{width:ae,height:be}))}),X=W.writable.getWriter(),Z={decoder:W,writer:X,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof oe=="function"?oe:void 0};return S.current=Z,Z}catch{return null}},[]),xe=(0,G.useCallback)(()=>{if(!V.current){V.current=!0;try{le();let p=Q(),M=h.current;p&&M&&M.byteLength>0&&(p.configured=!0,p.waitingForKeyframe=!0,p.writer.write({type:"configuration",data:M.slice()}).catch(()=>{le()})),n()}finally{V.current=!1}}},[Q,le,n]);(0,G.useEffect)(()=>{let p=e(M=>{if(M.byteLength===0)return;let W=performance.now(),oe=new DataView(M),X=oe.getUint8(0);if(M.byteLength===1&&X===wi){L.current=W;return}if(M.byteLength<=14)return;L.current=W;let Z=oe.getUint32(1,!1),ae=oe.getUint32(5,!1),be=oe.getUint8(13),se=new Uint8Array(M,14);if(X===1){let ve=E.current,ue=Z>0&&ae>0&&(Z!==ve.width||ae!==ve.height);Z>0&&ae>0&&(E.current={width:Z,height:ae},ne({width:Z,height:ae}));let ye=h.current,Ee=se.slice(),wt=!ye||ye.byteLength!==Ee.byteLength||ye.some((St,Et)=>St!==Ee[Et]);h.current=Ee,(ue||wt||!S.current)&&(le(),Q());let Ae=S.current;if(!Ae)return;Ae.configured=!0,Ae.waitingForKeyframe=!0,re(),B(!1),J(!0),Ae.writer.write({type:"configuration",data:Ee}).catch(()=>{xe()});return}if(X===3){Z>0&&ae>0&&(E.current={width:Z,height:ae},ne({width:Z,height:ae}));let ve=Ti(be),ue=new Blob([se.slice()],{type:ve}),ye=URL.createObjectURL(ue);if(T.current&&URL.revokeObjectURL(T.current),T.current=ye,he(ye),B(!1),J(!1),y.current.count+=1,W-y.current.lastMark>=1e3){let Ee=Math.max(1,Math.round(y.current.count*1e3/(W-y.current.lastMark)));c?.(Ee),y.current={count:0,lastMark:W}}return}if(X===2){let ve=(be&1)!==0,ue=S.current;if(!ue){if(ue=Q(),!ue)return;if(h.current)ue.configured=!0,ue.waitingForKeyframe=!0,ue.writer.write({type:"configuration",data:h.current.slice()}).catch(()=>{xe()});else{n();return}}if(!ue.configured)if(h.current)ue.configured=!0,ue.waitingForKeyframe=!0,ue.writer.write({type:"configuration",data:h.current.slice()}).catch(()=>{xe()});else{n();return}if(ue.waitingForKeyframe){if(!ve)return;ue.waitingForKeyframe=!1}J(!0),B(!1),T.current&&re();let ye=BigInt(Math.round(W))*1000n;if(ue.writer.write({type:"data",keyframe:ve,pts:ye,data:se.slice()}).catch(()=>{xe()}),y.current.count+=1,W-y.current.lastMark>=1e3){let Ee=Math.round(y.current.count*1e3/(W-y.current.lastMark));c?.(Ee),y.current={count:0,lastMark:W}}}});return()=>{p(),le(),re(),Y.current!==null&&window.clearTimeout(Y.current)}},[re,Q,le,c,n,xe,e]),(0,G.useEffect)(()=>{if(a!=="ready"||ie){B(!1);return}let p=window.setTimeout(()=>{B(!0)},ki);return()=>window.clearTimeout(p)},[ie,a]),(0,G.useEffect)(()=>{if(a!=="ready"){c?.(0),(a==="unpaired"||a==="revoked"||a==="disconnected")&&(le(),re(),h.current=null,J(!1));return}L.current=performance.now();let p=window.setInterval(()=>{performance.now()-L.current>=Ei&&(L.current=performance.now(),c?.(0),n(),l?.())},Si);return()=>window.clearInterval(p)},[re,le,c,n,l,a]),(0,G.useEffect)(()=>{r==="view-only"&&(_.current=null)},[r]);let _e=(p,M)=>{let W=I.current;if(!W)return null;let oe=W.getBoundingClientRect(),{width:X,height:Z}=E.current;if(oe.width<=0||oe.height<=0||X<=0||Z<=0)return null;let ae=Math.min(oe.width/X,oe.height/Z),be=X*ae,se=Z*ae,ve=oe.left+(oe.width-be)/2,ue=oe.top+(oe.height-se)/2,ye=Math.max(0,Math.min(X-1,Math.round((p-ve)/ae))),Ee=Math.max(0,Math.min(Z-1,Math.round((M-ue)/ae)));return{x:ye,y:Ee,width:X,height:Z}},u=()=>{z(!0),Y.current!==null&&window.clearTimeout(Y.current),Y.current=window.setTimeout(()=>z(!1),2200)},H=p=>{if(!ie)return;if(I.current?.focus(),p.button===2){r==="takeover"&&(p.preventDefault(),i({type:"key",keyCode:4}));return}if(p.button!==0)return;if(r!=="takeover"){u();return}let M=_e(p.clientX,p.clientY);M&&(p.currentTarget.setPointerCapture(p.pointerId),_.current=p.pointerId,i({type:"touch-down",pointerId:p.pointerId,...M}))},O=p=>{if(r!=="takeover"||_.current!==p.pointerId)return;let M=performance.now();if(M-m.current<14)return;m.current=M;let W=_e(p.clientX,p.clientY);W&&i({type:"touch-move",pointerId:p.pointerId,...W})},de=p=>{if(_.current!==p.pointerId)return;if(_.current=null,p.currentTarget.hasPointerCapture(p.pointerId))try{p.currentTarget.releasePointerCapture(p.pointerId)}catch{}if(r!=="takeover")return;let M=_e(p.clientX,p.clientY);M&&i({type:"touch-up",pointerId:p.pointerId,...M})},ce=p=>{if(!ie||r!=="takeover")return;let M=_e(p.clientX,p.clientY);M&&(p.preventDefault(),i({type:"scroll",...M,deltaX:Math.max(-1,Math.min(1,-p.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-p.deltaY/120))}))},fe=p=>{!ie||r!=="takeover"||p.ctrlKey&&p.shiftKey&&p.key.toLowerCase()==="t"||p.nativeEvent.isComposing||(p.key==="Backspace"?(p.preventDefault(),i({type:"key",keyCode:67})):p.key==="Enter"?(p.preventDefault(),i({type:"key",keyCode:66})):p.key==="Escape"?(p.preventDefault(),i({type:"key",keyCode:4})):p.key==="ArrowUp"?(p.preventDefault(),i({type:"key",keyCode:19})):p.key==="ArrowDown"?(p.preventDefault(),i({type:"key",keyCode:20})):p.key==="ArrowLeft"?(p.preventDefault(),i({type:"key",keyCode:21})):p.key==="ArrowRight"?(p.preventDefault(),i({type:"key",keyCode:22})):p.key.length===1&&!p.ctrlKey&&!p.metaKey&&!p.altKey&&(p.preventDefault(),i({type:"text",text:p.key})))},ge=p=>{if(!ie||r!=="takeover")return;let M=p.clipboardData.getData("text");M&&(p.preventDefault(),i({type:"clipboard-set",text:M,paste:!0}))};return G.default.createElement("div",{ref:I,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":te.width,"data-video-height":te.height,style:{cursor:ie&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:p=>{r==="takeover"&&p.preventDefault()},onPointerDown:H,onPointerMove:O,onPointerUp:de,onPointerCancel:de,onWheel:ce,onKeyDown:fe,onPaste:ge},G.default.createElement("canvas",{ref:P,"data-testid":"dshgb-screen-canvas",style:{display:R?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),$&&!R&&G.default.createElement("img",{src:$,alt:"\u624B\u673A\u753B\u9762\uFF08\u964D\u7EA7\u9759\u5E27\uFF09",draggable:!1,"data-testid":"dshgb-screen-snapshot",style:{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),$&&!R&&G.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",left:10,right:40,padding:"6px 10px",gap:8,justifyContent:"space-between"},onClick:p=>p.stopPropagation()},G.default.createElement("span",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u964D\u7EA7\u9759\u5E27\u6A21\u5F0F",w?` \xB7 ${w}`:""),f&&G.default.createElement("button",{type:"button",className:"dshgb-btn-outline",style:{height:22,padding:"0 8px",fontSize:11,flexShrink:0},onClick:()=>f()},"\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F")),!ie&&G.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},a==="ready"&&(!b||w||U)?G.default.createElement(G.default.Fragment,null,G.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-state-error-primary, #ec1313)"}},b?"\u6295\u5C4F\u89C6\u9891\u6D41\u542F\u52A8\u5F02\u5E38":"\u7F3A\u5C11\u786C\u4EF6\u6295\u5C4F\u7EC4\u4EF6 (scrcpy-server.jar)"),G.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)",wordBreak:"break-word"}},w||C||"8 \u79D2\u5185\u672A\u6536\u5230\u624B\u673A H.264 \u89C6\u9891\u5E27\uFF0C\u8BF7\u68C0\u67E5 ADB \u8FDE\u63A5\u6216\u91CD\u8BD5\u3002"),!b&&k&&G.default.createElement("div",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)",wordBreak:"break-all"}},"\u9884\u671F\u8DEF\u5F84\uFF1A",k),f&&G.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{marginTop:4,height:28,padding:"0 12px",fontSize:12},onClick:p=>{p.stopPropagation(),B(!1),f()}},"\u91CD\u8BD5\u6295\u5C4F")):G.default.createElement(G.default.Fragment,null,G.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},a==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),G.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},D||(x==="adb-snapshot"?"\u6B63\u5728\u83B7\u53D6 ADB \u964D\u7EA7\u9759\u5E27":v===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${v}`)))),ie&&G.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:p=>{p.stopPropagation(),K(M=>!M)}},"?"),j&&G.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:p=>p.stopPropagation()},G.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},G.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),G.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>K(!1)},"\u5173\u95ED")),G.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",G.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),A&&r==="view-only"&&ie&&G.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},G.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&G.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:p=>{p.stopPropagation(),z(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var Pi=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}],Ut=76,Ci=280,Mn=240;function Ht(t){let e=typeof window<"u"?window.innerWidth:1440,r=typeof window<"u"?window.innerHeight:900,i=t.width>t.height,o=t.width>0&&t.height>0?t.width/t.height:i?20/9:9/20;if(i){let c=Math.max(420,e-48),d=Math.max(280,r-48),a=Math.min(800,c),v=Math.round((a-20)/o)+Ut;return v>d&&(v=d,a=Math.min(c,Math.round((v-Ut)*o)+20)),{left:Math.max(16,Math.round((e-a)/2)),top:Math.max(16,Math.round((r-v)/2)),width:Math.max(420,a),height:Math.max(Mn,v)}}let n=Math.max(360,r-48),l=Math.min(740,n),f=Math.min(e-32,Math.max(320,Math.round((l-Ut)*o)+20));return{left:Math.max(16,e-f-24),top:Math.max(16,Math.round((r-l)/2)),width:f,height:l}}function Ce(t,e){let r=typeof window<"u"?window.innerWidth:1440,i=typeof window<"u"?window.innerHeight:900,o=e?Math.min(260,r-16):Math.max(Ci,Math.min(t.width,r-16)),n=e?40:Math.max(Mn,Math.min(t.height,i-16)),l=Math.max(0,r-o),f=Math.max(0,i-n);return{left:Math.max(0,Math.min(t.left,l)),top:Math.max(0,Math.min(t.top,f)),width:e?t.width:o,height:e?t.height:n}}function Li({size:t=14}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),s.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Ai({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function Di({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"2",y:"3",width:"12",height:"10",rx:"1.75"}),s.default.createElement("rect",{x:"7.5",y:"7",width:"5",height:"4.25",rx:"0.9",fill:"currentColor",fillOpacity:"0.18"}))}function Mi({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"currentColor","aria-hidden":"true"},s.default.createElement("circle",{cx:"5.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"11.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"11.5",r:"1.15"}))}function nt(){return s.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function Nn(t){let[e,r]=(0,s.useState)(null),i=(0,s.useRef)(null),o=(0,s.useCallback)(g=>{r(g),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:n,registerFrameHandler:l,connect:f,disconnect:c,reconnect:d,retryScreen:a,endPhoneRun:v,pairUsb:x,pairWireless:b,unpair:k,sendControl:C,requestKeyframe:w,softReconnectWs:D,switchControlMode:I,setToolScope:P,setQualityPreset:S,setActiveDisplay:h}=vt({onControlRejected:o}),[T,E]=(0,s.useState)(!1),[_,m]=(0,s.useState)(!1),[L,y]=(0,s.useState)(0),[Y,V]=(0,s.useState)(!0),[R,J]=(0,s.useState)("sidebar"),[$,he]=(0,s.useState)({width:1080,height:2400}),[U,B]=(0,s.useState)(!1),[A,z]=(0,s.useState)(!1),[j,K]=(0,s.useState)(()=>Ht({width:1080,height:2400})),[te,ne]=(0,s.useState)(!1),[ie,re]=(0,s.useState)(!1),[le,Q]=(0,s.useState)(""),xe=(0,s.useRef)(null),_e=(0,s.useRef)(null),u=(0,s.useRef)(null),H=(0,s.useRef)(null),O=(0,s.useRef)(0),de=(0,s.useRef)(!1),ce=(0,s.useRef)(null),fe=(0,s.useRef)(null),ge=(0,s.useRef)(null),p=(0,s.useCallback)(g=>{Q(g),ce.current!==null&&window.clearTimeout(ce.current),ce.current=window.setTimeout(()=>Q(""),1100)},[]);(0,s.useEffect)(()=>(Re(),()=>{i.current!==null&&window.clearTimeout(i.current),ce.current!==null&&window.clearTimeout(ce.current),H.current?.close(),H.current=null}),[]),(0,s.useEffect)(()=>{let g=n?.displayFallbackAlert;g&&g.at>O.current&&(O.current=g.at,o(g.reason))},[n?.displayFallbackAlert,o]);let M=n?.state??"unpaired",W=n?.controlMode??"view-only",oe=n?.toolScope??"phone-only",X=n?.qualityPreset??"balanced",Z=n?.activeDisplayId??0,ae=n?.health?.deviceName||n?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",be=$.width>$.height;(0,s.useEffect)(()=>{de.current!==be&&(de.current=be,be||B(!1),R==="floating"&&!A&&(K(N=>{let ee=Ht($),we=N.left+N.width/2,Pe=N.top+N.height/2;return Ce({left:Math.round(we-ee.width/2),top:Math.round(Pe-ee.height/2),width:ee.width,height:ee.height},!1)}),p(be?"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u6A2A\u5C4F\u5C3A\u5BF8":"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u7AD6\u5C4F\u5C3A\u5BF8")))},[p,R,A,be,$]),(0,s.useEffect)(()=>{let g=u.current;if(g)if(R==="floating"){try{typeof g.showPopover=="function"&&!g.matches(":popover-open")&&g.showPopover()}catch{}w()}else try{typeof g.hidePopover=="function"&&g.matches(":popover-open")&&g.hidePopover()}catch{}},[R,w]),(0,s.useEffect)(()=>{if(R!=="floating")return;let g=()=>{K(N=>Ce(N,A))};return window.addEventListener("resize",g),()=>window.removeEventListener("resize",g)},[R,A]),(0,s.useEffect)(()=>{H.current?.updateMeta({deviceTitle:ae,controlMode:W,qualityPreset:X,activeDisplayId:Z,rttMs:n?.rttMs??null})},[Z,W,ae,X,n?.rttMs]),(0,s.useEffect)(()=>{(M==="unpaired"||M==="revoked"||M==="disconnected")&&(H.current&&(H.current.close(),H.current=null),R!=="sidebar"&&J("sidebar"))},[R,M]),(0,s.useEffect)(()=>{let g=N=>{N.ctrlKey&&N.shiftKey&&N.key.toLowerCase()==="t"?(N.preventDefault(),I(W==="takeover"?"view-only":"takeover").catch(we=>{o(we instanceof Error?we.message:String(we))})):N.key==="Escape"&&(E(!1),re(!1))};return window.addEventListener("keydown",g),()=>window.removeEventListener("keydown",g)},[W,I,o]),(0,s.useEffect)(()=>{if(!T)return;let g=N=>{let ee=N.target;xe.current?.contains(ee)||_e.current?.contains(ee)||E(!1)};return document.addEventListener("mousedown",g),()=>document.removeEventListener("mousedown",g)},[T]);let se=(0,s.useCallback)(async g=>{m(!0);try{await g()}catch(N){o(N instanceof Error?N.message:String(N))}finally{m(!1)}},[o]),ve=(0,s.useCallback)(()=>{H.current&&(H.current.close(),H.current=null),z(!1),K(Ht($)),J("floating"),p("\u5DF2\u5F39\u51FA\u9875\u5185\u624B\u673A\u60AC\u6D6E\u7A97")},[p,$]),ue=(0,s.useCallback)(()=>{H.current&&(H.current.close(),H.current=null),z(!1),J("sidebar"),window.setTimeout(()=>w(),40),p("\u624B\u673A\u5C4F\u5E55\u5DF2\u6536\u56DE\u4FA7\u8FB9\u680F")},[p,w]),ye=(0,s.useCallback)(async()=>{if(H.current){try{H.current.window.focus()}catch{}return}try{let g=await An({deviceTitle:ae,controlMode:W,qualityPreset:X,activeDisplayId:Z,initialDims:$,registerFrameHandler:l,onSendControl:C,onSwitchControlMode:I,onChangeQuality:S,onRequestKeyframe:w,onClose:()=>{H.current=null,J(N=>N==="pip"?"sidebar":N),window.setTimeout(()=>w(),50)}});H.current=g,J("pip"),p("\u5DF2\u6253\u5F00\u72EC\u7ACB\u7F6E\u9876\u5C0F\u7A97")}catch(g){o(g instanceof Error?g.message:String(g))}},[Z,p,W,ae,X,l,w,C,S,o,I,$]),Ee=g=>{let N=g.target,ee=N?.closest("button, input, select, textarea, a"),we=!!N?.closest(".dshgb-drag-handle");if(g.button!==0||ee&&!we)return;let Pe=u.current;if(!Pe)return;let Je=Pe.getBoundingClientRect();fe.current={pointerId:g.pointerId,startX:g.clientX,startY:g.clientY,offsetX:g.clientX-Je.left,offsetY:g.clientY-Je.top,moved:!1};try{g.currentTarget.setPointerCapture(g.pointerId)}catch{}},wt=g=>{let N=fe.current;!N||N.pointerId!==g.pointerId||!N.moved&&Math.hypot(g.clientX-N.startX,g.clientY-N.startY)<4||(N.moved||(N.moved=!0,ne(!0)),K(ee=>Ce({...ee,left:Math.round(g.clientX-N.offsetX),top:Math.round(g.clientY-N.offsetY)},A)))},Ae=g=>{fe.current?.pointerId===g.pointerId&&(fe.current=null,ne(!1))},St=g=>{let N=g.shiftKey?48:16;g.key==="ArrowLeft"?(g.preventDefault(),K(ee=>Ce({...ee,left:ee.left-N},A)),p("\u60AC\u6D6E\u7A97\u5DF2\u5411\u5DE6\u79FB\u52A8")):g.key==="ArrowRight"?(g.preventDefault(),K(ee=>Ce({...ee,left:ee.left+N},A)),p("\u60AC\u6D6E\u7A97\u5DF2\u5411\u53F3\u79FB\u52A8")):g.key==="ArrowUp"?(g.preventDefault(),K(ee=>Ce({...ee,top:ee.top-N},A)),p("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0A\u79FB\u52A8")):g.key==="ArrowDown"&&(g.preventDefault(),K(ee=>Ce({...ee,top:ee.top+N},A)),p("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0B\u79FB\u52A8"))},Et=g=>{if(!(g.button!==0||A)){g.stopPropagation(),ge.current={pointerId:g.pointerId,startX:g.clientX,startY:g.clientY,startW:j.width,startH:j.height};try{g.currentTarget.setPointerCapture(g.pointerId)}catch{}}},Fn=g=>{let N=ge.current;if(!N||N.pointerId!==g.pointerId)return;let ee=N.startW+(g.clientX-N.startX),we=N.startH+(g.clientY-N.startY);K(Pe=>Ce({...Pe,width:Math.round(ee),height:Math.round(we)},!1))},zt=g=>{ge.current?.pointerId===g.pointerId&&(ge.current=null)},kt=g=>{let N=typeof window<"u"?window.innerWidth:1440,ee=typeof window<"u"?window.innerHeight:900;K(we=>{let Pe=A?240:we.width,Je=A?40:we.height,Gn=g==="center"?{left:Math.round((N-Pe)/2),top:Math.round((ee-Je)/2)}:g==="top-right"?{left:N-Pe-20,top:20}:{left:N-Pe-20,top:ee-Je-20};return Ce({...we,...Gn},A)}),p(g==="center"?"\u60AC\u6D6E\u7A97\u5DF2\u5C45\u4E2D":g==="top-right"?"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0A\u89D2":"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0B\u89D2")},Tt=(n?.displays??[]).find(g=>g.id!==0&&g.isDshBackground),Ot=M==="ready"?`${L>0?L:n?.qualityProfile?.maxFps??30}fps${n?.rttMs!==null&&n?.rttMs!==void 0?` \xB7 ${n.rttMs}ms`:""}`:M==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":M==="disconnected"?"\u5DF2\u65AD\u5F00":M==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",Xt=M==="ready"?"ready":M==="connecting"?"connecting":"idle",Wn=(0,s.useCallback)(()=>{let g=`${Qe}/screenshot.png?displayId=${Z}&t=${Date.now()}`,N=document.createElement("a");N.href=g,N.download=`phone-screen-${Date.now()}.png`,N.target="_blank",N.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[Z,o]),Yt=()=>s.default.createElement("div",{className:"dshgb-bottombar"},s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(W!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}C({type:"key",keyCode:4})}},"\u8FD4\u56DE"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(W!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}C({type:"key",keyCode:3})}},"\u4E3B\u9875"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(W!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}C({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(W!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let g=!Y;V(g),C({type:"screen-power",on:g})}},Y?"\u606F\u5C4F":"\u5524\u9192"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:Wn},"\u622A\u56FE")),jt=g=>s.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},s.default.createElement(Dn,{registerFrameHandler:l,controlMode:W,onSendControl:C,onRequestTakeover:()=>void I("takeover"),onRequestKeyframe:w,onSoftReconnect:D,onRetryScreen:()=>{se(async()=>{await a()})},onFpsChange:y,onDimensionsChange:he,state:M,activeDisplayId:Z,activeScreenTransport:n?.activeScreenTransport??null,scrcpyAvailable:n?.scrcpyAvailable??!0,scrcpyServerPath:n?.scrcpyServerPath,scrcpyAvailableReason:n?.scrcpyAvailableReason??null,screenError:n?.screenError??null,statusDetail:n?.statusDetail??null}),!g&&M==="ready"&&be&&!U&&s.default.createElement("div",{className:"dshgb-landscape-hint",onClick:N=>N.stopPropagation()},s.default.createElement("span",null,"\u6A2A\u5C4F\u753B\u9762"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-action",onClick:()=>ve()},"\u5F39\u51FA\u60AC\u6D6E\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-close","aria-label":"\u5173\u95ED\u6A2A\u5C4F\u63D0\u793A",onClick:()=>B(!0)},"\xD7")),Tt&&s.default.createElement("div",{className:"dshgb-display-capsule"},s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Z===0?"active":""}`,onClick:()=>void se(()=>h(0))},"\u4E3B\u5C4F"),s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Z===Tt.id?"active":""}`,onClick:()=>void se(()=>h(Tt.id))},"AI \u540E\u53F0\u5C4F")));return s.default.createElement("div",{className:"dshgb-panel"},s.default.createElement("div",{className:"dshgb-sr-only","aria-live":"polite"},le),s.default.createElement("div",{className:"dshgb-topbar"},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},s.default.createElement("button",{ref:_e,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":T,onClick:()=>E(g=>!g),style:{minWidth:0,maxWidth:"54%"}},s.default.createElement(Li,{size:14}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},ae)),s.default.createElement("span",{className:`dshgb-status-pill ${Xt}`},Ot)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:3,flexShrink:0}},M==="ready"&&s.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:X,disabled:_,onChange:g=>{let N=g.target.value;se(()=>S(N))}},Pi.map(g=>s.default.createElement("option",{key:g.id,value:g.id},g.label))),M==="ready"&&s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${R!=="sidebar"?"active":""}`,title:R==="sidebar"?"\u5F39\u51FA\u9875\u5185\u60AC\u6D6E\u7A97\uFF08\u6A2A\u5C4F\u66F4\u6E05\u6670\uFF09":"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:()=>{R==="sidebar"?ve():ue()}},s.default.createElement(Di,{size:13}),s.default.createElement("span",null,R==="sidebar"?"\u60AC\u6D6E":"\u6536\u56DE")),s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${W==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:M!=="ready",onClick:()=>{I(W==="takeover"?"view-only":"takeover").catch(N=>{o(N instanceof Error?N.message:String(N))})}},s.default.createElement(Ai,{size:13}),s.default.createElement("span",null,W==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),T&&s.default.createElement("div",{ref:xe,className:"dshgb-popover",role:"menu"},s.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{se(()=>P("phone-only")),E(!1)}},s.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),oe==="phone-only"&&s.default.createElement(nt,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{se(()=>P("collaborate")),E(!1)}},s.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),oe==="collaborate"&&s.default.createElement(nt,null)),M==="ready"&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-menu-divider"}),s.default.createElement("div",{className:"dshgb-menu-section"},"\u7A97\u53E3\u6A21\u5F0F"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ue(),E(!1)}},s.default.createElement("span",null,"\u53F3\u4FA7\u8FB9\u680F\u505C\u9760"),R==="sidebar"&&s.default.createElement(nt,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ve(),E(!1)}},s.default.createElement("span",null,"\u9875\u5185\u81EA\u7531\u60AC\u6D6E\u7A97"),R==="floating"&&s.default.createElement(nt,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ye(),E(!1)}},s.default.createElement("span",null,Bt()?"\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"),R==="pip"&&s.default.createElement(nt,null))),s.default.createElement("div",{className:"dshgb-menu-divider"}),M==="disconnected"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:_,onClick:()=>{se(async()=>{await f(),o("\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026")}),E(!1)}},s.default.createElement("span",null,"\u8FDE\u63A5\u624B\u673A")),(M==="ready"||M==="connecting")&&s.default.createElement(s.default.Fragment,null,s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:_,onClick:()=>{se(async()=>{await a(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F")}),E(!1)}},s.default.createElement("span",null,"\u91CD\u8BD5\u6295\u5C4F\u6D41")),M==="ready"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:_,onClick:()=>{se(async()=>{await v("other"),o("\u5DF2\u901A\u77E5\u624B\u673A\u7AEF\u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761")}),E(!1)}},s.default.createElement("span",null,"\u5173\u95ED\u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:_,onClick:()=>{se(async()=>{await d(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),E(!1)}},s.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:_,onClick:()=>{se(async()=>{await c(),o("\u5DF2\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09")}),E(!1)}},s.default.createElement("span",null,"\u65AD\u5F00\u8FDE\u63A5"))),M!=="unpaired"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:_,onClick:()=>{se(async()=>{await k({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),E(!1)}},s.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),s.default.createElement("div",{className:"dshgb-stage-wrap"},M==="unpaired"||M==="revoked"?s.default.createElement($t,{state:M,devices:n?.devices??[],errorMessage:n?.errorMessage??null,statusDetail:n?.statusDetail??null,scrcpyAvailable:n?.scrcpyAvailable??!0,busy:_,onPairUsb:async(g,N)=>{await se(async()=>{await x(g,N)})},onPairWireless:async(g,N)=>{await se(async()=>{await b(g,N)})},onRefresh:async()=>{await se(async()=>{await d()})}}):M==="disconnected"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},"\u5DF2\u65AD\u5F00\u4E0E ",ae," \u7684\u8FDE\u63A5"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF0C\u540E\u53F0\u81EA\u52A8\u91CD\u8FDE\u5DF2\u6682\u505C\u3002\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u6062\u590D\u6295\u5C4F\u4E0E\u624B\u673A\u5DE5\u5177\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:_,onClick:()=>void se(async()=>{await f(),o("\u6B63\u5728\u8FDE\u63A5\u624B\u673A\u2026")})},"\u8FDE\u63A5\u624B\u673A"),s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:_,onClick:()=>void se(async()=>{await k({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")})},"\u89E3\u9664\u914D\u5BF9"))):R!=="sidebar"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},R==="pip"?"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u684C\u9762\u7F6E\u9876\u5C0F\u7A97\u4E2D\u663E\u793A":"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u9875\u5185\u60AC\u6D6E\u7A97\u4E2D\u663E\u793A"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u60AC\u6D6E\u7A97\u652F\u6301\u81EA\u7531\u62D6\u62FD\u3001\u7F29\u653E\u5E76\u81EA\u52A8\u9002\u914D\u6A2A\u7AD6\u5C4F\u6BD4\u4F8B\uFF0C\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u5207\u6362\u6216\u6536\u56DE\u4FA7\u8FB9\u680F\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6,flexWrap:"wrap",justifyContent:"center"}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",onClick:ue},"\u6536\u56DE\u4FA7\u8FB9\u680F"),R==="floating"?s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:()=>void ye()},Bt()?"\u5207\u5230\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"):s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:ve},"\u5207\u56DE\u9875\u5185\u60AC\u6D6E\u7A97"))):jt(!1),n?.handoffAlert&&s.default.createElement("div",{className:"dshgb-stage-overlay"},s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",n.handoffAlert.reason?` \xB7 ${n.handoffAlert.reason}`:""),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void I("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!n?.handoffAlert&&e&&s.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},s.default.createElement("span",null,e))),M==="ready"&&R==="sidebar"&&Yt(),R==="floating"&&M!=="unpaired"&&M!=="revoked"&&M!=="disconnected"&&s.default.createElement("div",{ref:u,popover:"manual",className:"dshgb-floating-window","data-testid":"dshgb-floating-window",style:{left:`${j.left}px`,top:`${j.top}px`,width:A?"260px":`${j.width}px`,height:A?"40px":`${j.height}px`}},s.default.createElement("div",{className:`dshgb-floating-header ${te?"dragging":""}`,onPointerDown:Ee,onPointerMove:wt,onPointerUp:Ae,onPointerCancel:Ae,onLostPointerCapture:Ae},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,minWidth:0,flex:1}},s.default.createElement("button",{type:"button",className:`dshgb-drag-handle ${te?"dragging":""}`,"aria-label":"\u62D6\u52A8\u624B\u673A\u60AC\u6D6E\u7A97\uFF0C\u53EF\u4F7F\u7528\u65B9\u5411\u952E\u79FB\u52A8\uFF0CShift \u52A0\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8",title:"\u62D6\u52A8\u79FB\u52A8\u7A97\u53E3\uFF08\u805A\u7126\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF09",onKeyDown:St},s.default.createElement(Mi,{size:13}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",maxWidth:110}},ae)),s.default.createElement("span",{className:`dshgb-status-pill ${Xt}`},Ot)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:2,flexShrink:0}},!A&&s.default.createElement(s.default.Fragment,null,s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${W==="takeover"?"active":""}`,style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",onClick:()=>{I(W==="takeover"?"view-only":"takeover").catch(N=>{o(N instanceof Error?N.message:String(N))})}},W==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u5F39\u51FA\u7CFB\u7EDF\u7EA7\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (Document Picture-in-Picture)",onClick:()=>void ye()},"\u7F6E\u9876\u5C0F\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 5px",fontSize:11.5},title:"\u60AC\u6D6E\u7A97\u4F4D\u7F6E\u4E0E\u5FEB\u6377\u952E\u5E2E\u52A9",onClick:()=>re(g=>!g)},"?")),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:A?"\u5C55\u5F00\u60AC\u6D6E\u7A97":"\u6298\u53E0\u6210\u8FF7\u4F60\u6761",onClick:()=>{let g=!A;z(g),K(N=>Ce(N,g))}},A?"\u5C55\u5F00":"\u6298\u53E0"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:ue},"\u6536\u56DE"))),!A&&ie&&s.default.createElement("div",{style:{padding:"6px 10px",fontSize:11.5,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",borderBottom:"1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08))",background:"var(--dsw-alias-bg-layer-2, #ffffff)"}},s.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u805A\u7126\u62D6\u52A8\u624B\u67C4\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF08Shift+\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8\uFF09\uFF0C\u53F3\u4E0B\u89D2\u53EF\u62C9\u4F38\u7F29\u653E\u3002"),s.default.createElement("div",{style:{display:"flex",gap:4}},s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>kt("center")},"\u5C45\u4E2D"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>kt("top-right")},"\u53F3\u4E0A"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>kt("bottom-right")},"\u53F3\u4E0B"))),!A&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-stage-wrap",style:{padding:"6px 8px 4px"}},jt(!0)),Yt(),s.default.createElement("div",{className:"dshgb-resize-grip",title:"\u62D6\u62FD\u8C03\u6574\u60AC\u6D6E\u7A97\u5927\u5C0F",onPointerDown:Et,onPointerMove:Fn,onPointerUp:zt,onPointerCancel:zt},s.default.createElement("svg",{width:"10",height:"10",viewBox:"0 0 10 10",stroke:"currentColor",strokeWidth:"1.2","aria-hidden":"true"},s.default.createElement("line",{x1:"9",y1:"3",x2:"3",y2:"9"}),s.default.createElement("line",{x1:"9",y1:"6.5",x2:"6.5",y2:"9"}))))))}var F=Ue(Ge("react"),1);var Ni={unpaired:"\u672A\u914D\u5BF9",disconnected:"\u5DF2\u624B\u52A8\u65AD\u5F00",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function In(){let{state:t,connect:e,disconnect:r,reconnect:i,retryScreen:o,pairUsb:n,pairWireless:l,unpair:f,setToolScope:c,setQualityPreset:d}=vt(),[a,v]=(0,F.useState)(""),[x,b]=(0,F.useState)(""),[k,C]=(0,F.useState)(!1),[w,D]=(0,F.useState)(!1),[I,P]=(0,F.useState)(null);(0,F.useEffect)(()=>{Re()},[]);let S=async _=>{D(!0),P(null);try{await _()}catch(m){P({kind:"error",text:m instanceof Error?m.message:String(m)})}finally{D(!1)}},h=t?.toolScope??"phone-only",T=t?.qualityPreset??"balanced",E=t?.pairedDevices??[];return F.default.createElement("div",{className:"dshgb-settings"},I&&F.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:I.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},F.default.createElement("span",null,I.text)),F.default.createElement("section",{className:"dshgb-settings-section"},F.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),F.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),F.default.createElement("div",{className:"dshgb-row-card"},F.default.createElement("div",null,F.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",Ni[t?.state??"unpaired"]??t?.state),F.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},t?.health?.deviceName?`${t.health.deviceName} \xB7 ${t.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${t.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:t?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),F.default.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},t?.state==="disconnected"&&F.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:w,onClick:()=>void S(async()=>{await e(),P({kind:"info",text:"\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026"})})},"\u8FDE\u63A5\u624B\u673A"),(t?.state==="ready"||t?.state==="connecting")&&F.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void S(async()=>{await r(),P({kind:"info",text:"\u5DF2\u624B\u52A8\u65AD\u5F00\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09"})})},"\u65AD\u5F00\u8FDE\u63A5"),F.default.createElement("button",{type:"button",className:t?.state==="disconnected"?"dshgb-btn-outline":"dshgb-btn-primary",disabled:w,onClick:()=>void S(async()=>{await n(void 0,!0),P({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),F.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void S(async()=>{await i(),P({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),F.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:_=>{_.preventDefault(),!(!a.trim()||!x.trim()||w)&&S(async()=>{await l(a,x),v(""),b(""),P({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},F.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:a,onChange:_=>v(_.target.value)}),F.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:x,onChange:_=>b(_.target.value)}),F.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:w||!a.trim()||!x.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),F.default.createElement("section",{className:"dshgb-settings-section"},F.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),F.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(_=>F.default.createElement("button",{key:_.id,type:"button",role:"radio","aria-checked":T===_.id,className:`dshgb-segmented-btn ${T===_.id?"active":""}`,disabled:w,onClick:()=>void S(async()=>{await d(_.id),P({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${_.label}\u300D`})})},_.label)))),F.default.createElement("section",{className:"dshgb-settings-section"},F.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),F.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0D\u4F1A\u6302\u8F7D\u624B\u673A\u5DE5\u5177\u3002"),F.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},F.default.createElement("button",{type:"button",role:"radio","aria-checked":h==="phone-only",className:`dshgb-segmented-btn ${h==="phone-only"?"active":""}`,disabled:w,onClick:()=>void S(async()=>{await c("phone-only"),P({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),F.default.createElement("button",{type:"button",role:"radio","aria-checked":h==="collaborate",className:`dshgb-segmented-btn ${h==="collaborate"?"active":""}`,disabled:w,onClick:()=>void S(async()=>{await c("collaborate"),P({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),F.default.createElement("section",{className:"dshgb-settings-section"},F.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u8BBE\u5907"),E.length===0?F.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):E.map(_=>F.default.createElement("div",{key:_.bridgeInstanceId,className:"dshgb-row-card"},F.default.createElement("div",{style:{minWidth:0}},F.default.createElement("div",{style:{fontWeight:500}},_.deviceName),F.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},_.lastWirelessEndpoint||_.lastWlanIp||_.lastSerial||_.bridgeInstanceId)),F.default.createElement("div",{style:{display:"flex",gap:6,flexShrink:0}},t?.state==="disconnected"?F.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:w,onClick:()=>void S(async()=>{await e(),P({kind:"info",text:`\u6B63\u5728\u8FDE\u63A5 ${_.deviceName}\u2026`})})},"\u8FDE\u63A5"):F.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void S(async()=>{await r(),P({kind:"info",text:`\u5DF2\u65AD\u5F00 ${_.deviceName} \u8FDE\u63A5`})})},"\u65AD\u5F00"),F.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:w,onClick:()=>void S(async()=>{await f({revokeOnPhone:!0,bridgeInstanceId:_.bridgeInstanceId}),P({kind:"info",text:`\u5DF2\u89E3\u9664 ${_.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9"))))),F.default.createElement("section",{className:"dshgb-settings-section"},F.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>C(_=>!_)},k?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),k&&F.default.createElement("div",{className:"dshgb-diag-box"},F.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",t?.activeSerial||"\u65E0"),F.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",t?.localBridgePort??"\u672A\u5EFA\u7ACB"),F.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",t?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",t?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),t?.scrcpyServerPath&&F.default.createElement("div",null,"scrcpy \u8DEF\u5F84\uFF1A",t.scrcpyServerPath),t?.screenError&&F.default.createElement("div",{style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"}},"\u6295\u5C4F\u72B6\u6001\uFF1A",t.screenError),F.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",t?.rttMs!==null&&t?.rttMs!==void 0?`${t.rttMs}ms`:"-"),F.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",t?.syncedTools?.length??0),F.default.createElement("div",{style:{marginTop:6}},F.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void S(async()=>{await o(),P({kind:"info",text:"\u5DF2\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F\u5F15\u64CE"})})},"\u91CD\u8BD5\u6295\u5C4F")))))}var Bn="dsh-go-bridge",yt="dsh-go-bridge",Gt="dsh-go-bridge",xt="dsh-go-phone",Ii="dsh-go";function Un({size:t=15}){return Le.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},Le.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),Le.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Bi({size:t=22}){return Le.default.createElement(Un,{size:t})}function Ui(){return Le.default.createElement(Nn,{layout:"sidebar"})}function Hi(){return Le.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},Le.default.createElement(Un,{size:14}),Le.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function it(t,e){return t?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===Ii}function Fi(t,e){if(e)return t;let r=t.groups.filter(o=>o.id!==xt).map(o=>o.models.some(l=>l.provider===xt)?{...o,models:o.models.filter(l=>l.provider!==xt)}:o).filter(o=>o.models.length>0||t.groups.some(n=>n.id===o.id&&n.models.length===0)),i=t.routable===null?null:t.current!==null&&r.some(o=>o.id===t.current.provider&&o.models.some(n=>n.id===t.current.model));return{...t,groups:r,routable:i}}var Ft=new WeakSet,Wt=new WeakSet;function Rt(t){let e=[],r=(i,o)=>{if(!i||typeof i.directoryFor!="function"||Ft.has(i))return;Ft.add(i);let n=i.directoryFor.bind(i),l=new Set,f=(d,a)=>{if(!a||!a.store||Wt.has(a))return a;Wt.add(a);let v=a.store.getSnapshot.bind(a.store),x=a.store.subscribe.bind(a.store),b=Object.prototype.hasOwnProperty.call(a,"load"),k=typeof a.load=="function"?a.load.bind(a):void 0,C=new Set,w,D,I,P=()=>{let m=v(),L=it(o,d);return I!==void 0&&w===m&&D===L||(w=m,D=L,I=Fi(m,L)),I},S=()=>{if(!o.list?.getSnapshot?.().byId?.[d]?.blank||it(o,d))return;let L=v();if(L.current?.provider!==xt)return;let Y=P().groups.find(J=>J.models.length>0),V=Y?.models[0];if(!Y||!V||typeof a.select!="function")return;let R=`${d}:${L.current.provider}/${L.current.model}`;l.has(R)||(l.add(R),a.select({provider:Y.id,model:V.id}).catch(()=>{}))};a.store.getSnapshot=P,a.store.subscribe=m=>{C.add(m);let L=x(m);return()=>{C.delete(m),L()}},k&&(a.load=async()=>(await k(),P()));let h=it(o,d),T=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let m=it(o,d);if(m!==h)if(h=m,S(),typeof a.syncInputs=="function"&&!a.disposed)a.syncInputs();else for(let L of C)L()}):()=>{},E=Object.prototype.hasOwnProperty.call(a,"dispose"),_=typeof a.dispose=="function"?a.dispose.bind(a):void 0;return _&&(a.dispose=()=>{T(),_()}),e.push(()=>{T(),a.store.getSnapshot=v,a.store.subscribe=x,k&&(b?a.load=k:delete a.load),_&&(E?a.dispose=_:delete a.dispose),Wt.delete(a),typeof a.syncInputs=="function"&&!a.disposed&&a.syncInputs()}),a},c=i.live?.directories?.values;if(c&&typeof c[Symbol.iterator]=="function")for(let d of c)d&&typeof d.sessionId=="string"&&(f(d.sessionId,d),typeof d.syncInputs=="function"&&!d.disposed&&d.syncInputs());i.directoryFor=d=>{let a=n(d);return f(d,a)},e.push(()=>{i.directoryFor=n,Ft.delete(i)})};if(typeof t.inject=="function")t.inject(["modelDirectories","sessions"],i=>{i.modelDirectories&&i.sessions&&r(i.modelDirectories,i.sessions)});else{let i=t.get?.("modelDirectories")??t.modelDirectories,o=t.get?.("sessions")??t.sessions;i&&o&&r(i,o)}return()=>{for(let i of e)try{i()}catch{}e.length=0}}function Wi(t){let e=[],r=new Set,i=(o,n)=>{let l=()=>t.get?.("uiSession")??t.uiSession,f=()=>{let a=l()?.adapter?.current?.getSnapshot?.()?.key;if(a)return a;let v=n.list?.getSnapshot?.().byId??{};return Object.values(v).find(x=>x&&(x.retainedBy?.mainView??0)>0)?.id},c=()=>{let a=f();if(!a||!it(n,a)||r.has(a)||o.mounted&&o.mounted.getSnapshot()!==a)return;if((o.tabsIn?.(a)??[]).some(b=>b.kind===Gt)&&(o.isExpanded?o.isExpanded():!0)){r.add(a);return}if(typeof o.openTab=="function")try{o.openTab(Gt),r.add(a)}catch{}};typeof n.list?.subscribe=="function"&&e.push(n.list.subscribe(c));let d=l()?.adapter?.current;d&&typeof d.subscribe=="function"&&e.push(d.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof t.inject=="function")t.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=t.get?.("sidebarRight")??t.sidebarRight,n=t.get?.("sessions")??t.sessions;o&&n&&i(o,n)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function Hn(t){Re();let e=[],r=n=>{typeof n=="function"&&e.push(n)},i=n=>{typeof n.register=="function"&&r(n.register({id:yt,kind:Gt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:Bi}]}))},o=n=>{if(typeof n.inject!="function")return;let l=(f,c,d)=>{typeof n.register=="function"?r(n.inject(f,()=>n.register({name:f,...c},d))):r(n.inject(f,{...c,render:()=>Le.default.createElement(d,null)}))};l("sidebar.right.pane.tab",{key:yt},Ui),l("sidebar.right.pane.tab.title",{key:yt},Hi),l("settings.plugins.tab",{id:yt,order:60,label:()=>"DSH Go"},In)};typeof t.inject=="function"?(t.inject(["sidebarRightTabs"],n=>{n.sidebarRightTabs&&i(n.sidebarRightTabs)}),t.inject(["slots"],n=>{n.slots&&o(n.slots)})):(t.sidebarRightTabs&&i(t.sidebarRightTabs),t.slots&&o(t.slots)),r(Rt(t)),r(Wi(t)),t.effect?.(()=>()=>{for(let n of e)try{n()}catch{}e.length=0},"dsh-go-bridge: web client")}var Gi={name:Bn,apply:Hn,installDshGoModelFilter:Rt};return qn(Ri);})();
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
