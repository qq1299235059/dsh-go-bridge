window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var gn=Object.create;var qe=Object.defineProperty;var bn=Object.getOwnPropertyDescriptor;var _n=Object.getOwnPropertyNames;var vn=Object.getPrototypeOf,yn=Object.prototype.hasOwnProperty;var Ee=(n=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(n,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):n)(function(n){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+n+'" is not supported')});var be=(n,e)=>()=>(e||n((e={exports:{}}).exports,e),e.exports),xn=(n,e)=>{for(var r in e)qe(n,r,{get:e[r],enumerable:!0})},Et=(n,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of _n(e))!yn.call(n,o)&&o!==r&&qe(n,o,{get:()=>e[o],enumerable:!(i=bn(e,o))||i.enumerable});return n};var ye=(n,e,r)=>(r=n!=null?gn(vn(n)):{},Et(e||!n||!n.__esModule?qe(r,"default",{value:n,enumerable:!0}):r,n)),wn=n=>Et(qe({},"__esModule",{value:!0}),n);var Ft=be((vr,Gt)=>{var Rt={validateDimension:function(n){if(n<=0||n!==(n|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(n){if(n<0||n!==(n|0))throw"YUV plane offsets must be a non-negative integer"},format:function(n){var e=n.width,r=n.height,i=n.chromaWidth||e,o=n.chromaHeight||r,t=n.cropLeft||0,l=n.cropTop||0,p=n.cropWidth||e-t,c=n.cropHeight||r-l,a=n.displayWidth||p,s=n.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(t),this.validateOffset(l),this.validateDimension(p),this.validateDimension(c),this.validateDimension(a),this.validateDimension(s),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:t,cropTop:l,cropWidth:p,cropHeight:c,displayWidth:a,displayHeight:s}},suitableStride:function(n){Rt.validateDimension(n);var e=4,r=n%e;return r==0?n:n+(e-r)},allocPlane:function(n,e,r,i,o){var t,l;if(this.validateDimension(n),this.validateDimension(e),o=o||0,i=i||this.suitableStride(n),this.validateDimension(i),i<n)throw"Invalid input stride for YUV plane; must be larger than width";if(t=i*e,r){if(r.length-o<t)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";l=r.slice(o,o+t)}else l=new Uint8Array(t),i=i||this.suitableStride(n);return{bytes:l,stride:i}},lumaPlane:function(n,e,r,i){return this.allocPlane(n.width,n.height,e,r,i)},chromaPlane:function(n,e,r,i){return this.allocPlane(n.chromaWidth,n.chromaHeight,e,r,i)},frame:function(n,e,r,i){return e=e||this.lumaPlane(n),r=r||this.chromaPlane(n),i=i||this.chromaPlane(n),{format:n,y:e,u:r,v:i}},copyPlane:function(n){return{bytes:n.bytes.slice(),stride:n.stride}},copyFrame:function(n){return{format:n.format,y:this.copyPlane(n.y),u:this.copyPlane(n.u),v:this.copyPlane(n.v)}},transferables:function(n){return[n.y.bytes.buffer,n.u.bytes.buffer,n.v.bytes.buffer]}};Gt.exports=Rt});var rt=be((yr,Ht)=>{(function(){"use strict";function n(e,r){throw new Error("abstract")}n.prototype.drawFrame=function(e){throw new Error("abstract")},n.prototype.clear=function(){throw new Error("abstract")},Ht.exports=n})()});var Ot=be((xr,Wt)=>{(function(){"use strict";function n(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}Wt.exports=n})()});var Xt=be((wr,zt)=>{(function(){"use strict";var n=Ot();function e(r,i){var o=r.format.width|0,t=r.format.height|0,l=n(r.format.width/r.format.chromaWidth)|0,p=n(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,a=r.u.bytes,s=r.v.bytes,_=r.y.stride|0,g=r.u.stride|0,u=r.v.stride|0,E=o<<2,S=0,y=0,C=0,N=0,x=0,w=0,d=0,P=0,k=0,h=0,m=0,T=0,v=0,Y=0,z=0,W=0,q=0,V=0;if(l==1&&p==1)for(d=0,P=E,V=0,W=0;W<t;W+=2){for(y=W*_|0,C=y+_|0,N=V*g|0,x=V*u|0,z=0;z<o;z+=2)k=a[N++]|0,h=s[x++]|0,T=(409*h|0)-57088|0,v=(100*k|0)+(208*h|0)-34816|0,Y=(516*k|0)-70912|0,m=298*c[y++]|0,i[d]=m+T>>8,i[d+1]=m-v>>8,i[d+2]=m+Y>>8,d+=4,m=298*c[y++]|0,i[d]=m+T>>8,i[d+1]=m-v>>8,i[d+2]=m+Y>>8,d+=4,m=298*c[C++]|0,i[P]=m+T>>8,i[P+1]=m-v>>8,i[P+2]=m+Y>>8,P+=4,m=298*c[C++]|0,i[P]=m+T>>8,i[P+1]=m-v>>8,i[P+2]=m+Y>>8,P+=4;d+=E,P+=E,V++}else for(w=0,W=0;W<t;W++)for(q=0,V=W>>p,S=W*_|0,N=V*g|0,x=V*u|0,z=0;z<o;z++)q=z>>l,k=a[N+q]|0,h=s[x+q]|0,T=(409*h|0)-57088|0,v=(100*k|0)+(208*h|0)-34816|0,Y=(516*k|0)-70912|0,m=298*c[S++]|0,i[w]=m+T>>8,i[w+1]=m-v>>8,i[w+2]=m+Y>>8,w+=4}zt.exports={convertYCbCr:e}})()});var Yt=be((Sr,jt)=>{(function(){"use strict";var n=rt(),e=Xt();function r(i){var o=this,t=i.getContext("2d"),l=null,p=null,c=null;function a(_,g){l=t.createImageData(_,g);for(var u=l.data,E=_*g*4,S=0;S<E;S+=4)u[S+3]=255}function s(_,g){p=document.createElement("canvas"),p.width=_,p.height=g,c=p.getContext("2d")}return o.drawFrame=function(g){var u=g.format;(i.width!==u.displayWidth||i.height!==u.displayHeight)&&(i.width=u.displayWidth,i.height=u.displayHeight),(l===null||l.width!=u.width||l.height!=u.height)&&a(u.width,u.height),e.convertYCbCr(g,l.data);var E=u.cropWidth!=u.displayWidth||u.cropHeight!=u.displayHeight,S;E?(p||s(u.cropWidth,u.cropHeight),S=c):S=t,S.putImageData(l,-u.cropLeft,-u.cropTop,u.cropLeft,u.cropTop,u.cropWidth,u.cropHeight),E&&t.drawImage(p,0,0,u.displayWidth,u.displayHeight)},o.clear=function(){t.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(n.prototype),jt.exports=r})()});var Vt=be((Er,qt)=>{qt.exports={vertex:`precision mediump float;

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
`}});var Kt=be((Tr,$t)=>{(function(){"use strict";var n=rt(),e=Vt();function r(i){var o=this,t=r.contextForCanvas(i),l=!1;if(t===null)throw new Error("WebGL unavailable");function p(){if(l&&(_=t.getError(),_!==0))throw new Error("GL error "+_)}function c(L,U){var B=t.createShader(L);if(t.shaderSource(B,U),t.compileShader(B),!t.getShaderParameter(B,t.COMPILE_STATUS)){var R=t.getShaderInfoLog(B);throw t.deleteShader(B),new Error("GL shader compilation for "+L+" failed: "+R)}return B}var a,s,_,g=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),u={},E={},S={},y,C,N,x,w,d,P,k,h,m,T;function v(L,U){return(!u[L]||U)&&(u[L]=t.createTexture()),u[L]}function Y(L,U,B,R,M){var K=!u[L]||U,Z=v(L,U);if(t.activeTexture(t.TEXTURE0),r.stripe){var j=!u[L+"_temp"]||U,ne=v(L+"_temp",U);t.bindTexture(t.TEXTURE_2D,ne),j?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B/4,R,0,t.RGBA,t.UNSIGNED_BYTE,M)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B/4,R,t.RGBA,t.UNSIGNED_BYTE,M);var $=u[L+"_stripe"],ee=!$||U;ee&&($=v(L+"_stripe",U)),t.bindTexture(t.TEXTURE_2D,$),ee&&(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,1,0,t.RGBA,t.UNSIGNED_BYTE,q(B,1)))}else t.bindTexture(t.TEXTURE_2D,Z),K?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.ALPHA,B,R,0,t.ALPHA,t.UNSIGNED_BYTE,M)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B,R,t.ALPHA,t.UNSIGNED_BYTE,M)}function z(L,U,B,R){var M=u[L];t.useProgram(s);var K=E[L];(!K||U)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,M),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,R,0,t.RGBA,t.UNSIGNED_BYTE,null),K=E[L]=t.createFramebuffer()),t.bindFramebuffer(t.FRAMEBUFFER,K),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,M,0);var Z=u[L+"_temp"];t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,Z),t.uniform1i(P,1);var j=u[L+"_stripe"];t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,j),t.uniform1i(d,2),t.bindBuffer(t.ARRAY_BUFFER,y),t.enableVertexAttribArray(C),t.vertexAttribPointer(C,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,x),t.enableVertexAttribArray(w),t.vertexAttribPointer(w,2,t.FLOAT,!1,0,0),t.viewport(0,0,B,R),t.drawArrays(t.TRIANGLES,0,g.length/2),t.bindFramebuffer(t.FRAMEBUFFER,null)}function W(L,U,B){t.activeTexture(U),t.bindTexture(t.TEXTURE_2D,u[L]),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.uniform1i(t.getUniformLocation(a,L),B)}function q(L){if(S[L])return S[L];for(var U=L,B=new Uint32Array(U),R=0;R<U;R+=4)B[R]=255,B[R+1]=65280,B[R+2]=16711680,B[R+3]=4278190080;return S[L]=new Uint8Array(B.buffer)}function V(L,U){var B=c(t.VERTEX_SHADER,L),R=c(t.FRAGMENT_SHADER,U),M=t.createProgram();if(t.attachShader(M,B),t.attachShader(M,R),t.linkProgram(M),!t.getProgramParameter(M,t.LINK_STATUS)){var K=t.getProgramInfoLog(M);throw t.deleteProgram(M),new Error("GL program linking failed: "+K)}return M}function X(){if(r.stripe){s=V(e.vertexStripe,e.fragmentStripe),N=t.getAttribLocation(s,"aPosition"),x=t.createBuffer();var L=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);t.bindBuffer(t.ARRAY_BUFFER,x),t.bufferData(t.ARRAY_BUFFER,L,t.STATIC_DRAW),w=t.getAttribLocation(s,"aTexturePosition"),d=t.getUniformLocation(s,"uStripe"),P=t.getUniformLocation(s,"uTexture")}a=V(e.vertex,e.fragment),y=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,y),t.bufferData(t.ARRAY_BUFFER,g,t.STATIC_DRAW),C=t.getAttribLocation(a,"aPosition"),k=t.createBuffer(),h=t.getAttribLocation(a,"aLumaPosition"),m=t.createBuffer(),T=t.getAttribLocation(a,"aChromaPosition")}return o.drawFrame=function(L){var U=L.format,B=!a||i.width!==U.displayWidth||i.height!==U.displayHeight;if(B&&(i.width=U.displayWidth,i.height=U.displayHeight,o.clear()),a||X(),B){var R=function(M,K,Z){var j=U.cropLeft/Z,ne=(U.cropLeft+U.cropWidth)/Z,$=(U.cropTop+U.cropHeight)/U.height,ee=U.cropTop/U.height,A=new Float32Array([j,$,ne,$,j,ee,j,ee,ne,$,ne,ee]);t.bindBuffer(t.ARRAY_BUFFER,M),t.bufferData(t.ARRAY_BUFFER,A,t.STATIC_DRAW)};R(k,h,L.y.stride),R(m,T,L.u.stride*U.width/U.chromaWidth)}Y("uTextureY",B,L.y.stride,U.height,L.y.bytes),Y("uTextureCb",B,L.u.stride,U.chromaHeight,L.u.bytes),Y("uTextureCr",B,L.v.stride,U.chromaHeight,L.v.bytes),r.stripe&&(z("uTextureY",B,L.y.stride,U.height),z("uTextureCb",B,L.u.stride,U.chromaHeight),z("uTextureCr",B,L.v.stride,U.chromaHeight)),t.useProgram(a),t.viewport(0,0,i.width,i.height),W("uTextureY",t.TEXTURE0,0),W("uTextureCb",t.TEXTURE1,1),W("uTextureCr",t.TEXTURE2,2),t.bindBuffer(t.ARRAY_BUFFER,y),t.enableVertexAttribArray(C),t.vertexAttribPointer(C,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,k),t.enableVertexAttribArray(h),t.vertexAttribPointer(h,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,m),t.enableVertexAttribArray(T),t.vertexAttribPointer(T,2,t.FLOAT,!1,0,0),t.drawArrays(t.TRIANGLES,0,g.length/2)},o.clear=function(){t.viewport(0,0,i.width,i.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var t=o.TEXTURE0,l=4,p=4,c=o.createTexture(),a=new Uint8Array(l*p),s=r.stripe?l/4:l,_=r.stripe?o.RGBA:o.ALPHA,g=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(t),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,g),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,g),o.texImage2D(o.TEXTURE_2D,0,_,s,p,0,_,o.UNSIGNED_BYTE,a);var u=o.getError();return!u}else return!1},r.prototype=Object.create(n.prototype),$t.exports=r})()});var Jt=be((kr,Qt)=>{(function(){"use strict";var n=rt(),e=Yt(),r=Kt(),i={FrameSink:n,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,t){t=t||{};var l="webGL"in t?t.webGL:r.isAvailable();return l?new r(o,t):new e(o,t)}};Qt.exports=i})()});var pi={};xn(pi,{apply:()=>pn,default:()=>ui,installDshGoModelFilter:()=>St,name:()=>dn});var pe=ye(Ee("react"),1);var b=ye(Ee("react"),1);var Sn=`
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
`;function Te(){if(typeof document>"u")return;let n="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${n}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=n,e.textContent=Sn,document.head.appendChild(e)}var G=ye(Ee("react"),1);function Tt(n){let{state:e,devices:r,errorMessage:i,statusDetail:o,scrcpyAvailable:t,busy:l,onPairUsb:p,onPairWireless:c,onRefresh:a}=n,[s,_]=(0,G.useState)(!0),[g,u]=(0,G.useState)(""),[E,S]=(0,G.useState)(""),[y,C]=(0,G.useState)(!1),x=r.filter(w=>w.state==="device"&&w.transport==="usb")[0];return G.default.createElement("div",{className:"dshgb-onboarding"},G.default.createElement("div",{className:"dshgb-onboarding-header"},G.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),G.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),i&&G.default.createElement("div",{className:"dshgb-error-banner"},i),G.default.createElement("div",{className:"dshgb-card"},G.default.createElement("div",{className:"dshgb-card-head"},G.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),G.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),G.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),G.default.createElement("label",{className:"dshgb-checkbox-row"},G.default.createElement("input",{type:"checkbox",checked:s,onChange:w=>_(w.target.checked)}),G.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),G.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},G.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:l,onClick:()=>void p(x?.serial,s)},x?`\u4E00\u952E\u914D\u5BF9 ${x.model||x.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),G.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:l,onClick:()=>void a()},"\u5237\u65B0"))),G.default.createElement("div",{className:"dshgb-card"},G.default.createElement("div",{className:"dshgb-card-head"},G.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),G.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),G.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:w=>{w.preventDefault(),!(!g.trim()||!E.trim()||l)&&c(g,E)}},G.default.createElement("div",{style:{display:"flex",gap:6}},G.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:g,onChange:w=>u(w.target.value)}),G.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:E,onChange:w=>S(w.target.value)})),G.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:l||!g.trim()||!E.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),G.default.createElement("div",{className:"dshgb-diag-wrap"},G.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>C(w=>!w)},y?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),y&&G.default.createElement("div",{className:"dshgb-diag-box"},G.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&G.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),G.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),G.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",t?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var I=ye(Ee("react"),1);var ke={H264:1748121140,H265:1748121141,AV1:6387249};var xe=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function kt(n,e){return(n[e]|n[e+1]<<8|n[e+2]<<16|n[e+3]<<24)>>>0}var{AbortController:Ui}=globalThis;var{WritableStream:Ve,TransformStream:Bi}=globalThis;var Gi={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},pt=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},En={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},Tn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},kn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},Pn={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},we=class n extends pt{static ObuType=En;static ColorPrimaries=Tn;static TransferCharacteristics=kn;static MatrixCoefficients=Pn;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==n.ObuType.SequenceHeader&&r.obu_type!==n.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),a=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!a){this.skip(Number(i));return}}let t;switch(r.obu_type){case n.ObuType.SequenceHeader:t=this.sequenceHeaderObu();break}let l=this.getPosition(),p=(l[0]-o[0])*8+(o[1]-l[1]);return i>0&&this.skip(Number(i)*8-p),{obu_header:r,obu_size:i,sequence_header_obu:t}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let t;return i&&(t=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:t}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,t,l=!1,p,c=!1,a=0,s=[],_=[],g=[],u=[],E=[],S,y;if(i)s[0]=0,_[0]=this.f(5),g[0]=0,u[0]=!1,E[0]=!1;else{o=!!this.f1(),o&&(t=this.timingInfo(),l=!!this.f1(),l&&(p=this.decoderModelInfo(),S=[])),c=!!this.f1(),c&&(y=[]),a=this.f(5);for(let A=0;A<=a;A+=1)s[A]=this.f(12),_[A]=this.f(5),_[A]>7?g[A]=this.f1():g[A]=0,l?(u[A]=!!this.f1(),u[A]&&(S[A]=this.operatingParametersInfo(p))):u[A]=!1,c&&(E[A]=!!this.f1(),E[A]&&(y[A]=this.f(4)))}let C=this.chooseOperatingPoint();this.#t=s[C];let N=this.f(4),x=this.f(4),w=this.f(N+1),d=this.f(x+1),P=!1,k,h;i||(P=!!this.f1(),P&&(k=this.f(4),h=this.f(3)));let m=!!this.f1(),T=!!this.f1(),v=!!this.f1(),Y=!1,z=!1,W=!1,q=!1,V=!1,X=!1,L=!1,U=!1,B=n.SelectScreenContentTools,R=!1,M=n.SelectIntegerMv,K;i||(Y=!!this.f1(),z=!!this.f1(),W=!!this.f1(),q=!!this.f1(),V=!!this.f1(),V&&(X=!!this.f1(),L=!!this.f1()),U=!!this.f1(),U||(B=this.f1()),B>0&&(R=!!this.f1(),R||(M=this.f1())),V&&(K=this.f(3)));let Z=!!this.f1(),j=!!this.f1(),ne=!!this.f1(),$=this.colorConfig(e),ee=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:t,decoder_model_info_present_flag:l,decoder_model_info:p,initial_display_delay_present_flag:c,initial_display_delay_minus_1:y,operating_points_cnt_minus_1:a,operating_point_idc:s,seq_level_idx:_,seq_tier:g,decoder_model_present_for_this_op:u,operating_parameters_info:S,initial_display_delay_present_for_this_op:E,frame_width_bits_minus_1:N,frame_height_bits_minus_1:x,max_frame_width_minus_1:w,max_frame_height_minus_1:d,frame_id_numbers_present_flag:P,delta_frame_id_length_minus_2:k,additional_frame_id_length_minus_1:h,use_128x128_superblock:m,enable_filter_intra:T,enable_intra_edge_filter:v,enable_interintra_compound:Y,enable_masked_compound:z,enable_warped_motion:W,enable_dual_filter:q,enable_order_hint:V,enable_jnt_comp:X,enable_ref_frame_mvs:L,seq_choose_screen_content_tools:U,seq_force_screen_content_tools:B,seq_choose_integer_mv:R,seq_force_integer_mv:M,order_hint_bits_minus_1:K,enable_superres:Z,enable_cdef:j,enable_restoration:ne,color_config:$,film_grain_params_present:ee}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),t=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:t}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let t=!1;e===1&&(t=!!this.f1());let l=!!this.f1(),p=n.ColorPrimaries.Unspecified,c=n.TransferCharacteristics.Unspecified,a=n.MatrixCoefficients.Unspecified;l&&(p=this.f(8),c=this.f(8),a=this.f(8));let s=!1,_,g,u=0,E=!1;if(t)s=!!this.f1(),_=!0,g=!0;else{if(p===n.ColorPrimaries.Bt709&&c===n.TransferCharacteristics.Srgb&&a===n.MatrixCoefficients.Identity)s=!0,_=!1,g=!1;else{switch(s=!!this.f1(),e){case 0:_=!0,g=!0;break;case 1:_=!1,g=!1;break;default:o==12?(_=!!this.f1(),_?g=!!this.f1():g=!1):(_=!0,g=!1);break}_&&g&&(u=this.f(2))}E=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:t,color_description_present_flag:l,color_primaries:p,transfer_characteristics:c,matrix_coefficients:a,color_range:s,subsampling_x:_,subsampling_y:g,chroma_sample_position:u,separate_uv_delta_q:E}}};function*$e(n){let e=-1,r=0,i=!1;for(let o=0;o<n.length;o+=1){let t=n[o];if(i){if(t>3)throw new Error("Invalid data");i=!1;continue}if(t===0){r+=1;continue}let l=r;if(r=0,e===-1){if(l>=2&&t===1){e=o+1;continue}throw new Error("Invalid data")}if(!(l<2)){if(t===1){yield n.subarray(e,o-l),e=o+1;continue}if(l>2)throw new Error("Invalid data");switch(t){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield n.subarray(e,n.length)}var _e=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#c(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#c(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#c(),i=this.readBytes(e);return this.#p(r),i}};var Pt={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},Ct={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function Cn(n){let e=new _e(n);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),t=e.peek(8),l=!!e.next(),p=!!e.next(),c=!!e.next(),a=!!e.next(),s=!!e.next(),_=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let g=e.read(8),u=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let h=e.decodeExponentialGolombNumber();if(h===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let T=[];for(let v=0;v<(h!==3?8:12);v+=1)T[v]=!!e.next(),T[v]&&v<6}}e.decodeExponentialGolombNumber();let E=e.decodeExponentialGolombNumber();if(E===0)e.decodeExponentialGolombNumber();else if(E===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let h=e.decodeExponentialGolombNumber(),m=[];for(let T=0;T<h;T+=1)m[T]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let S=e.decodeExponentialGolombNumber(),y=e.decodeExponentialGolombNumber(),C=e.next();C||e.next(),e.next();let N=!!e.next(),x,w,d,P;N?(x=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber(),d=e.decodeExponentialGolombNumber(),P=e.decodeExponentialGolombNumber()):(x=0,w=0,d=0,P=0);let k=!!e.next();return{profile_idc:o,constraint_set:t,constraint_set0_flag:l,constraint_set1_flag:p,constraint_set2_flag:c,constraint_set3_flag:a,constraint_set4_flag:s,constraint_set5_flag:_,level_idc:g,seq_parameter_set_id:u,pic_width_in_mbs_minus1:S,pic_height_in_map_units_minus1:y,frame_mbs_only_flag:C,frame_cropping_flag:N,frame_crop_left_offset:x,frame_crop_right_offset:w,frame_crop_top_offset:d,frame_crop_bottom_offset:P}}function Ln(n){let e,r;for(let i of $e(n))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function Ke(n){let{sequenceParameterSet:e,pictureParameterSet:r}=Ln(n),{profile_idc:i,constraint_set:o,level_idc:t,pic_width_in_mbs_minus1:l,pic_height_in_map_units_minus1:p,frame_mbs_only_flag:c,frame_crop_left_offset:a,frame_crop_right_offset:s,frame_crop_top_offset:_,frame_crop_bottom_offset:g}=Cn(e),u=(l+1)*16,E=(p+1)*(2-c)*16,S=a*2,y=s*2,C=_*2,N=g*2,x=u-S-y,w=E-C-N;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:t,encodedWidth:u,encodedHeight:E,cropLeft:S,cropRight:y,cropTop:C,cropBottom:N,croppedWidth:x,croppedHeight:w}}var Xi={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function An(n){switch(n){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Nn(n){switch(n){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Dn(n){let e=new _e(n);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function In(n){let e=new _e(n),r=e.read(4),i=!!e.next(),o=!!e.next(),t=e.read(6),l=e.read(3),p=!!e.next();e.skip(16);let c=Dt(e,!0,l),a=!!e.next(),s=[],_=[],g=[];for(let T=a?0:l;T<=l;T+=1)s[T]=e.decodeExponentialGolombNumber(),_[T]=e.decodeExponentialGolombNumber(),g[T]=e.decodeExponentialGolombNumber();let u=e.read(6),E=e.decodeExponentialGolombNumber(),S=[];for(let T=1;T<=E;T+=1){S[T]=[];for(let v=0;v<=u;v+=1)S[T][v]=!!e.next()}let y=!!e.next(),C,N,x,w,d,P,k,h;if(y){C=e.read(32),N=e.read(32),x=!!e.next(),x&&(w=e.decodeExponentialGolombNumber()),d=e.decodeExponentialGolombNumber(),P=[],k=[!0],h=[];for(let T=0;T<d;T+=1)P[T]=e.decodeExponentialGolombNumber(),T>0&&(k[T]=!!e.next()),h[T]=It(e,k[T],l)}let m=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:t,vps_max_sub_layers_minus1:l,vps_temporal_id_nesting_flag:p,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:a,vps_max_dec_pic_buffering_minus1:s,vps_max_num_reorder_pics:_,vps_max_latency_increase_plus1:g,vps_max_layer_id:u,vps_num_layer_sets_minus1:E,layer_id_included_flag:S,vps_timing_info_present_flag:y,vps_num_units_in_tick:C,vps_time_scale:N,vps_poc_proportional_to_timing_flag:x,vps_num_ticks_poc_diff_one_minus1:w,vps_num_hrd_parameters:d,hrd_layer_set_idx:P,cprms_present_flag:k,hrdParameters:h,vps_extension_flag:m}}function Un(n){let e=new _e(n),r=e.read(4),i=e.read(3),o=!!e.next(),t=Dt(e,!0,i),l=e.decodeExponentialGolombNumber(),p=e.decodeExponentialGolombNumber(),c;p===3&&(c=!!e.next());let a=e.decodeExponentialGolombNumber(),s=e.decodeExponentialGolombNumber(),_=!!e.next(),g,u,E,S;_&&(g=e.decodeExponentialGolombNumber(),u=e.decodeExponentialGolombNumber(),E=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber());let y=e.decodeExponentialGolombNumber(),C=e.decodeExponentialGolombNumber(),N=e.decodeExponentialGolombNumber(),x=[],w=[],d=[],P=!!e.next();for(let F=P?0:i;F<=i;F+=1)x[F]=e.decodeExponentialGolombNumber(),w[F]=e.decodeExponentialGolombNumber(),d[F]=e.decodeExponentialGolombNumber();let k=e.decodeExponentialGolombNumber(),h=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),T=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber(),Y=e.decodeExponentialGolombNumber(),z=!!e.next(),W,q;z&&(W=!!e.next(),W&&(q=Bn(e)));let V=!!e.next(),X=!!e.next(),L=!!e.next(),U,B,R,M,K;L&&(U=e.read(4),B=e.read(4),R=e.decodeExponentialGolombNumber(),M=e.decodeExponentialGolombNumber(),K=!!e.next());let Z=e.decodeExponentialGolombNumber(),j=[];for(let F=0;F<Z;F+=1)j[F]=Mn(e,F,Z,j);let ne=!!e.next(),$,ee,A;if(ne){$=e.decodeExponentialGolombNumber(),ee=[],A=[];for(let F=0;F<$;F+=1)ee[F]=e.read(N+4),A[F]=!!e.next()}let O=!!e.next(),ve=!!e.next(),ge=!!e.next(),je;ge&&(je=Gn(e,i));let Be=!!e.next(),Me,Re,Ge,f,H;if(Be&&(Me=!!e.next(),Re=!!e.next(),Ge=!!e.next(),f=!!e.next(),H=e.read(4)),Me)throw new Error("Not implemented");let Q;Re&&(Q=Hn(e));let ie;if(Ge&&(ie=Wn(e)),f)throw new Error("Not implemented");let se;if(H){se=[];let F=0;for(;!e.ended;)se[F]=!!e.next(),F+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:t,sps_seq_parameter_set_id:l,chroma_format_idc:p,separate_colour_plane_flag:c,pic_width_in_luma_samples:a,pic_height_in_luma_samples:s,conformance_window_flag:_,conf_win_left_offset:g,conf_win_right_offset:u,conf_win_top_offset:E,conf_win_bottom_offset:S,bit_depth_luma_minus8:y,bit_depth_chroma_minus8:C,log2_max_pic_order_cnt_lsb_minus4:N,sps_sub_layer_ordering_info_present_flag:P,sps_max_dec_pic_buffering_minus1:x,sps_max_num_reorder_pics:w,sps_max_latency_increase_plus1:d,log2_min_luma_coding_block_size_minus3:k,log2_diff_max_min_luma_coding_block_size:h,log2_min_luma_transform_block_size_minus2:m,log2_diff_max_min_luma_transform_block_size:T,max_transform_hierarchy_depth_inter:v,max_transform_hierarchy_depth_intra:Y,scaling_list_enabled_flag:z,sps_scaling_list_data_present_flag:W,scalingListData:q,amp_enabled_flag:V,sample_adaptive_offset_enabled_flag:X,pcm_enabled_flag:L,pcm_sample_bit_depth_luma_minus1:U,pcm_sample_bit_depth_chroma_minus1:B,log2_min_pcm_luma_coding_block_size_minus3:R,log2_diff_max_min_pcm_luma_coding_block_size:M,pcm_loop_filter_disabled_flag:K,num_short_term_ref_pic_sets:Z,shortTermRefPicSets:j,long_term_ref_pics_present_flag:ne,num_long_term_ref_pics_sps:$,lt_ref_pic_poc_lsb_sps:ee,used_by_curr_pic_lt_sps_flag:A,sps_temporal_mvp_enabled_flag:O,strong_intra_smoothing_enabled_flag:ve,vui_parameters_present_flag:ge,vuiParameters:je,sps_extension_present_flag:Be,sps_range_extension_flag:Me,sps_multilayer_extension_flag:Re,sps_3d_extension_flag:Ge,sps_scc_extension_flag:f,sps_extension_4bits:H,spsMultilayerExtension:Q,sps3dExtension:ie,sps_extension_data_flag:se}}function Lt(n){let e=n.read(2),r=!!n.next(),i=n.read(5),o=n.peekBytes(4),t=[];for(let P=0;P<32;P+=1)t[P]=!!n.next();let l=n.peekBytes(6),p=!!n.next(),c=!!n.next(),a=!!n.next(),s=!!n.next(),_,g,u,E,S,y,C,N,x,w;i===4||t[4]||i===5||t[5]||i===6||t[6]||i===7||t[7]||i===8||t[8]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(_=!!n.next(),g=!!n.next(),u=!!n.next(),E=!!n.next(),S=!!n.next(),y=!!n.next(),C=!!n.next(),N=!!n.next(),x=!!n.next(),i===5||t[5]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(w=!!n.next(),n.skip(33)):n.skip(34)):i===2||t[2]?(n.skip(7),N=!!n.next(),n.skip(35)):n.skip(43);let d;return i===1||t[1]||i===2||t[2]||i===3||t[3]||i===4||t[4]||i===5||t[5]||i===9||t[9]||i===11||t[11]?d=!!n.next():n.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:t,constraintSet:l,progressive_source_flag:p,interlaced_source_flag:c,non_packed_constraint_flag:a,frame_only_constraint_flag:s,max_12bit_constraint_flag:_,max_10bit_constraint_flag:g,max_8bit_constraint_flag:u,max_422chroma_constraint_flag:E,max_420chroma_constraint_flag:S,max_monochrome_constraint_flag:y,intra_constraint_flag:C,one_picture_only_constraint_flag:N,lower_bit_rate_constraint_flag:x,max_14bit_constraint_flag:w,inbld_flag:d}}function Dt(n,e,r){let i;e&&(i=Lt(n));let o=n.read(8),t=[],l=[];for(let a=0;a<r;a+=1)t[a]=!!n.next(),l[a]=!!n.next();if(r>0)for(let a=r;a<8;a+=1)n.read(2);let p=[],c=[];for(let a=0;a<r;a+=1)t[a]&&(p[a]=Lt(n)),l[a]&&(c[a]=n.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:t,sub_layer_level_present_flag:l,subLayerProfileTier:p,sub_layer_level_idc:c}}function Bn(n){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!n.next())n.decodeExponentialGolombNumber();else{let t=8,l=Math.min(64,1<<4+(r<<1));r>1&&(t=n.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let p=0;p<l;p+=1){let c=n.decodeExponentialGolombNumber();t=(t+c+256)%256,e[r][i][p]=t}}}return e}function Mn(n,e,r,i){let o=!1;e!==0&&(o=!!n.next());let t=0,l=!1,p=0,c=[],a=[],s=0,_=0,g=[],u=[],E=[],S=[];if(o){e===r&&(t=n.decodeExponentialGolombNumber()),l=!!n.next(),p=n.decodeExponentialGolombNumber();let y=e-(t+1),C=i[y],N=C.num_negative_pics+C.num_positive_pics;for(let v=0;v<=N;v+=1)c[v]=!!n.next(),c[v]?a[v]=!0:a[v]=!!n.next();let x=(1-2*Number(l))*(p+1),w=[],d=[],P=[],k=[],h=0;for(let v=0;v<C.num_negative_pics;v+=1)h-=C.delta_poc_s0_minus1[v]+1,w[v]=h;h=0;for(let v=0;v<C.num_positive_pics;v+=1)h+=C.delta_poc_s1_minus1[v]+1,d[v]=h;let m=0;if(C.num_positive_pics>0)for(let v=C.num_positive_pics-1;v>=0;v-=1)h=d[v]+x,h<0&&a[C.num_negative_pics+v]&&(P[m]=h,u[m]=c[C.num_negative_pics+v],m+=1);x<0&&a[N]&&(P[m]=x,u[m]=c[N],m+=1);for(let v=0;v<C.num_negative_pics;v+=1)h=w[v]+x,h<0&&a[v]&&(P[m]=h,u[m]=c[v],m+=1);s=m;let T=0;for(m=0;m<s;m+=1){let v=P[m];g[m]=-(v-T-1),T=v}if(m=0,C.num_negative_pics>0)for(let v=C.num_negative_pics-1;v>=0;v-=1)h=w[v]+x,h>0&&a[v]&&(k[m]=h,S[m]=c[v],m+=1);x>0&&a[N]&&(k[m]=x,S[m]=c[N],m+=1);for(let v=0;v<C.num_positive_pics;v+=1)h=d[v]+x,h>0&&a[C.num_negative_pics+v]&&(k[m]=h,S[m]=c[C.num_negative_pics+v],m+=1);for(_=m,T=0,m=0;m<_;m+=1){let v=k[m];E[m]=v-T-1,T=v}}else{s=n.decodeExponentialGolombNumber(),_=n.decodeExponentialGolombNumber();for(let y=0;y<s;y+=1)g[y]=n.decodeExponentialGolombNumber(),u[y]=!!n.next();for(let y=0;y<_;y+=1)E[y]=n.decodeExponentialGolombNumber(),S[y]=!!n.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:t,delta_rps_sign:l,abs_delta_rps_minus1:p,used_by_curr_pic_flag:c,use_delta_flag:a,num_negative_pics:s,num_positive_pics:_,delta_poc_s0_minus1:g,used_by_curr_pic_s0_flag:u,delta_poc_s1_minus1:E,used_by_curr_pic_s1_flag:S}}var Rn={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function Gn(n,e){let r=!!n.next(),i,o,t;r&&(i=n.read(8),i===Rn.Extended&&(o=n.read(16),t=n.read(16)));let l=!!n.next(),p;l&&(p=!!n.next());let c=!!n.next(),a,s,_,g,u,E;c&&(a=n.read(3),s=!!n.next(),_=!!n.next(),_&&(g=n.read(8),u=n.read(8),E=n.read(8)));let S=!!n.next(),y,C;S&&(y=n.decodeExponentialGolombNumber(),C=n.decodeExponentialGolombNumber());let N=!!n.next(),x=!!n.next(),w=!!n.next(),d=!!n.next(),P,k,h,m;d&&(P=n.decodeExponentialGolombNumber(),k=n.decodeExponentialGolombNumber(),h=n.decodeExponentialGolombNumber(),m=n.decodeExponentialGolombNumber());let T=!!n.next(),v,Y,z,W,q,V;T&&(v=n.read(32),Y=n.read(32),z=!!n.next(),z&&(W=n.decodeExponentialGolombNumber()),q=!!n.next(),q&&(V=It(n,!0,e)));let X=!!n.next(),L,U,B,R,M,K,Z,j;return X&&(L=!!n.next(),U=!!n.next(),B=!!n.next(),R=n.decodeExponentialGolombNumber(),M=n.decodeExponentialGolombNumber(),K=n.decodeExponentialGolombNumber(),Z=n.decodeExponentialGolombNumber(),j=n.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:t,overscan_info_present_flag:l,overscan_appropriate_flag:p,video_signal_type_present_flag:c,video_format:a,video_full_range_flag:s,colour_description_present_flag:_,colour_primaries:g,transfer_characteristics:u,matrix_coeffs:E,chroma_loc_info_present_flag:S,chroma_sample_loc_type_top_field:y,chroma_sample_loc_type_bottom_field:C,neutral_chroma_indication_flag:N,field_seq_flag:x,frame_field_info_present_flag:w,default_display_window_flag:d,def_disp_win_left_offset:P,def_disp_win_right_offset:k,def_disp_win_top_offset:h,def_disp_win_bottom_offset:m,vui_timing_info_present_flag:T,vui_num_units_in_tick:v,vui_time_scale:Y,vui_poc_proportional_to_timing_flag:z,vui_num_ticks_poc_diff_one_minus1:W,vui_hrd_parameters_present_flag:q,vui_hrd_parameters:V,bitstream_restriction_flag:X,tiles_fixed_structure_flag:L,motion_vectors_over_pic_boundaries_flag:U,restricted_ref_pic_lists_flag:B,min_spatial_segmentation_idc:R,max_bytes_per_pic_denom:M,max_bits_per_min_cu_denom:K,log2_max_mv_length_horizontal:Z,log2_max_mv_length_vertical:j}}function It(n,e,r){let i,o,t,l,p,c,a,s,_,g,u,E,S;e&&(i=!!n.next(),o=!!n.next(),(i||o)&&(t=!!n.next(),t&&(l=n.read(8),p=n.read(5),c=!!n.next(),a=n.read(5)),s=n.read(4),_=n.read(4),t&&(g=n.read(4)),u=n.read(5),E=n.read(5),S=n.read(5)));let y=[],C=[],N=[],x=[],w=[],d=[],P=[];for(let k=0;k<=r;k+=1)y[k]=!!n.next(),y[k]||(C[k]=!!n.next()),C[k]?N[k]=n.decodeExponentialGolombNumber():x[k]=!!n.next(),x[k]||(w[k]=n.decodeExponentialGolombNumber()),i&&(d[k]=At(n,k,Nt(w[k]))),o&&(P[k]=At(n,k,Nt(w[k])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:t,tick_divisor_minus2:l,du_cpb_removal_delay_increment_length_minus1:p,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:a,bit_rate_scale:s,cpb_size_scale:_,cpb_size_du_scale:g,initial_cpb_removal_delay_length_minus1:u,au_cpb_removal_delay_length_minus1:E,dpb_output_delay_length_minus1:S,fixed_pic_rate_general_flag:y,fixed_pic_rate_within_cvs_flag:C,elemental_duration_in_tc_minus1:N,low_delay_hrd_flag:x,cpb_cnt_minus1:w,nalHrdParameters:d,vclHrdParameters:P}}function At(n,e,r){let i=[],o=[],t=[],l=[],p=[];for(let c=0;c<r;c+=1)i[c]=n.decodeExponentialGolombNumber(),o[c]=n.decodeExponentialGolombNumber(),e>0&&(p[c]=!!n.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:t,bit_rate_du_value_minus1:l,cbr_flag:p}}function Nt(n){return n+1}function Fn(n){let e,r,i,o=0;for(let t of $e(n)){let l=Dn(t),p={...l,data:t,rbsp:t.subarray(2)};switch(l.nal_unit_type){case 32:e=p;break;case 33:r=p;break;case 34:i=p;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function Hn(n){return{inter_view_mv_vert_constraint_flag:!!n.next()}}function Wn(n){let e=[],r=[];e[0]=!!n.next(),r[0]=!!n.next();let i=n.decodeExponentialGolombNumber(),o=!!n.next(),t=!!n.next(),l=!!n.next(),p=!!n.next();e[1]=!!n.next(),r[1]=!!n.next();let c=!!n.next(),a=n.decodeExponentialGolombNumber(),s=!!n.next(),_=!!n.next(),g=!!n.next(),u=!!n.next(),E=!!n.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:t,vsp_mc_enabled_flag:l,dbbp_enabled_flag:p,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:a,intra_contour_enabled_flag:s,intra_dc_only_wedge_enabled_flag:_,cqt_cu_part_pred_enabled_flag:g,inter_dc_only_enabled_flag:u,skip_intra_enabled_flag:E}}function Ut(n){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=Fn(n),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:t,profile_idc:l,profileCompatibilitySet:p,constraintSet:c},general_level_idc:a}}=In(e.rbsp),{chroma_format_idc:s,pic_width_in_luma_samples:_,pic_height_in_luma_samples:g,conf_win_left_offset:u=0,conf_win_right_offset:E=0,conf_win_top_offset:S=0,conf_win_bottom_offset:y=0}=Un(r.rbsp),C=An(s),N=Nn(s),x=_-C*(u+E),w=g-N*(S+y);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:l,generalProfileCompatibilitySet:p,generalTierFlag:t,generalLevelIndex:a,generalConstraintSet:c,encodedWidth:_,encodedHeight:g,cropLeft:u,cropRight:E,cropTop:S,cropBottom:y,croppedWidth:x,croppedHeight:w}}function ft(n){return n.toString(16).toUpperCase()}function Qe(n){return n.toString(16).toUpperCase().padStart(2,"0")}function Pe(n){return n.toString(10).padStart(2,"0")}var Je=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new we(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[t=0],max_frame_width_minus_1:l,max_frame_height_minus_1:p,color_config:{BitDepth:c,mono_chrome:a,subsampling_x:s,subsampling_y:_,chroma_sample_position:g,color_description_present_flag:u}}=i,E,S,y,C;u?{color_primaries:E,transfer_characteristics:S,matrix_coefficients:y,color_range:C}=i.color_config:(E=we.ColorPrimaries.Bt709,S=we.TransferCharacteristics.Bt709,y=we.MatrixCoefficients.Bt709,C=!1);let N=l+1,x=p+1;this.#t(N,x);let w=["av01",o.toString(16),Pe(t)+(i.seq_tier[0]?"H":"M"),Pe(c),a?"1":"0",(s?"1":"0")+(_?"1":"0")+g.toString(),Pe(E),Pe(S),Pe(y),C?"1":"0"].join(".");this.#n={codec:w,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var Ce=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var Ze=class extends Ce{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:t,croppedHeight:l}=Ke(e);return this.#e(t,l),{codec:"avc1."+Qe(r)+Qe(i)+Qe(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var et=class extends Ce{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:t,generalLevelIndex:l,generalConstraintSet:p,croppedWidth:c,croppedHeight:a}=Ut(e);return this.#e(c,a),{codec:["hev1",["","A","B","C"][r]+i.toString(),ft(kt(o,0)),(t?"H":"L")+l.toString(),...Array.from(p,ft)].join("."),codedWidth:c,codedHeight:a,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var tt=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var Le=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var Bt=Symbol("undefined"),Ae=class extends Le{#e=Bt;addEventListener(e){return this.#e!==Bt&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var nt=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var it=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(t=>{t?i(t):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var Mt=new nt(()=>new it,4),Fe=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#c=0;get framesSkipped(){return this.#c}#p=new Ae;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#d;#f;#_=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#d&&(this.#d.close(),this.#c+=1),this.#d=o;return}this.#y(o)},error:o=>{this.#v(o)}}),this.#e){case ke.H264:this.#n=new Ze(this.#u,this.#h,this.#i);break;case ke.H265:this.#n=new et(this.#u,this.#h,this.#i);break;case ke.AV1:this.#n=new Je(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new Ve({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#x()}#v(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#y(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#d){let r=this.#d;this.#d=void 0,await this.#y(r)}this.#m=!1}catch(r){this.#v(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#x=()=>{this.#s>0&&(this.#a+=1,this.#c+=this.#s-1,this.#s=0),this.#_=requestAnimationFrame(this.#x)};async snapshot(){let e=this.#f;if(!e)return;let r=await Mt.borrow(),i=await r.capture(e);return Mt.return(r),i}dispose(){cancelAnimationFrame(this.#_),this.#u.state!=="closed"&&this.#u.close(),this.#d?.close(),this.#f?.close()}};var Ne=ye(Ft(),1),nn=ye(Jt(),1);var zn={},He,Zt=!1,ht=[],ot=0,mt=new Map;function On(n,e){return mt.set(n,e),{dispose(){mt.delete(n)}}}var st=class extends tt{streamId;#e=new Le;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(On(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){He.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),He.postMessage({type:"release",renderStateId:this.streamId})}};function en(){if(He||(He=new Worker(new URL("./worker.js",zn.url),{type:"module"}),He.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":Zt=!0;for(let r of ht)r.resolve(new st(ot)),ot+=1;ht.length=0;break;case"pictureReady":mt.get(e.renderStateId)?.(e);break}})),!Zt){let e=new xe;return ht.push(e),e.promise}let n=new st(ot);return ot+=1,Promise.resolve(n)}var Xn=()=>{};function De(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var tn=class{static capabilities={h264:{maxProfile:Pt.Baseline,maxLevel:Ct.Level4}};#e;get renderer(){return this.#e}#t=new Ae;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=De(),this.#l=new Ve({write:async r=>{switch(r.type){case"configuration":await this.#c(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#c(e){if(this.dispose(),this.#a=new xe,!this.#s){let E=De(),S={failIfMajorPerformanceCaveat:!0},y=E.getContext("webgl2",S)||E.getContext("webgl",S);this.#s=nn.default.attach(this.#e,{webGL:!!y})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:t,cropLeft:l,cropTop:p}=Ke(e);this.#i=o,this.#n=t,this.#t.fire({width:o,height:t});let c=r/2,a=i/2,s=Ne.default.format({width:r,height:i,chromaWidth:c,chromaHeight:a,cropLeft:l,cropTop:p,cropWidth:o,cropHeight:t,displayWidth:o,displayHeight:t}),_=await en();this.#a.resolve(_);let g=r*i,u=g+c*a;_.onPictureReady(({data:E})=>{this.#o+=1;let S=new Uint8Array(E),y=Ne.default.frame(s,Ne.default.lumaPlane(s,S,r,0),Ne.default.chromaPlane(s,S,c,g),Ne.default.chromaPlane(s,S,c,u));this.#s.drawFrame(y)}),_.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Xn),this.#a=void 0}};var Ie=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=De()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var at=class extends Ie{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var jn=Promise.resolve();function rn(n,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return n.getContext("webgl2",r)||n.getContext("webgl",r)}var We=class n extends Ie{static vertexShaderSource=`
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
`;static get isSupported(){let e=De();return!!rn(e)}#e;constructor(e,r){super(e);let i=rn(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,n.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let t=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(t,n.fragmentShaderSource),i.compileShader(t),!i.getShaderParameter(t,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(t));let l=i.createProgram();if(i.attachShader(l,o),i.attachShader(l,t),i.linkProgram(l),!i.getProgramParameter(l,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(l));i.useProgram(l);let p=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,p),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let c=i.getAttribLocation(l,"xy");i.vertexAttribPointer(c,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(c);let a=i.createTexture();i.bindTexture(i.TEXTURE_2D,a),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),jn}};var Yn=4,qn=1e3,Vn=4e3,$n=8e3;function Kn(n){return n===2?"image/jpeg":n===3?"image/webp":"image/png"}function on(n){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,onRequestKeyframe:t,onSoftReconnect:l,onRetryScreen:p,onFpsChange:c,state:a,activeDisplayId:s,activeScreenTransport:_,scrcpyAvailable:g=!0,scrcpyServerPath:u,scrcpyAvailableReason:E,screenError:S,statusDetail:y}=n,C=(0,I.useRef)(null),N=(0,I.useRef)(null),x=(0,I.useRef)(null),w=(0,I.useRef)(null),d=(0,I.useRef)(null),P=(0,I.useRef)({width:1080,height:2400}),k=(0,I.useRef)(null),h=(0,I.useRef)(0),m=(0,I.useRef)(0),T=(0,I.useRef)({count:0,lastMark:performance.now()}),v=(0,I.useRef)(null),Y=(0,I.useRef)(!1),[z,W]=(0,I.useState)(!1),[q,V]=(0,I.useState)(null),[X,L]=(0,I.useState)(!1),[U,B]=(0,I.useState)(!1),[R,M]=(0,I.useState)(!1),[K,Z]=(0,I.useState)({width:1080,height:2400}),j=z||q!==null,ne=(0,I.useCallback)(()=>{d.current&&(URL.revokeObjectURL(d.current),d.current=null),V(null)},[]),$=(0,I.useCallback)(()=>{let f=x.current;if(x.current=null,!!f){try{f.disposeSizeListener?.()}catch{}try{f.writer.releaseLock()}catch{}try{f.decoder.dispose()}catch{}}},[]),ee=(0,I.useCallback)(()=>{let f=N.current;if(!f||!Fe.isSupported)return null;try{let H=We.isSupported?new We(f,!1):new at(f),Q=new Fe({codec:ke.H264,renderer:H}),ie=Q.sizeChanged(({width:oe,height:fe})=>{oe>0&&fe>0&&(P.current={width:oe,height:fe},Z(he=>he.width===oe&&he.height===fe?he:{width:oe,height:fe}))}),se=Q.writable.getWriter(),F={decoder:Q,writer:se,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof ie=="function"?ie:void 0};return x.current=F,F}catch{return null}},[]),A=(0,I.useCallback)(()=>{if(!Y.current){Y.current=!0;try{$();let f=ee(),H=w.current;f&&H&&H.byteLength>0&&(f.configured=!0,f.waitingForKeyframe=!0,f.writer.write({type:"configuration",data:H.slice()}).catch(()=>{$()})),t()}finally{Y.current=!1}}},[ee,$,t]);(0,I.useEffect)(()=>{let f=e(H=>{if(H.byteLength===0)return;let Q=performance.now(),ie=new DataView(H),se=ie.getUint8(0);if(H.byteLength===1&&se===Yn){m.current=Q;return}if(H.byteLength<=14)return;m.current=Q;let F=ie.getUint32(1,!1),oe=ie.getUint32(5,!1),fe=ie.getUint8(13),he=new Uint8Array(H,14);if(se===1){let me=P.current,re=F>0&&oe>0&&(F!==me.width||oe!==me.height);F>0&&oe>0&&(P.current={width:F,height:oe},Z({width:F,height:oe}));let de=w.current,ue=he.slice(),fn=!de||de.byteLength!==ue.byteLength||de.some((hn,mn)=>hn!==ue[mn]);w.current=ue,(re||fn||!x.current)&&($(),ee());let Ye=x.current;if(!Ye)return;Ye.configured=!0,Ye.waitingForKeyframe=!0,ne(),L(!1),W(!0),Ye.writer.write({type:"configuration",data:ue}).catch(()=>{A()});return}if(se===3){F>0&&oe>0&&(P.current={width:F,height:oe},Z({width:F,height:oe}));let me=Kn(fe),re=new Blob([he.slice()],{type:me}),de=URL.createObjectURL(re);if(d.current&&URL.revokeObjectURL(d.current),d.current=de,V(de),L(!1),W(!1),T.current.count+=1,Q-T.current.lastMark>=1e3){let ue=Math.max(1,Math.round(T.current.count*1e3/(Q-T.current.lastMark)));c?.(ue),T.current={count:0,lastMark:Q}}return}if(se===2){let me=(fe&1)!==0,re=x.current;if(!re){if(re=ee(),!re)return;if(w.current)re.configured=!0,re.waitingForKeyframe=!0,re.writer.write({type:"configuration",data:w.current.slice()}).catch(()=>{A()});else{t();return}}if(!re.configured)if(w.current)re.configured=!0,re.waitingForKeyframe=!0,re.writer.write({type:"configuration",data:w.current.slice()}).catch(()=>{A()});else{t();return}if(re.waitingForKeyframe){if(!me)return;re.waitingForKeyframe=!1}W(!0),L(!1),d.current&&ne();let de=BigInt(Math.round(Q))*1000n;if(re.writer.write({type:"data",keyframe:me,pts:de,data:he.slice()}).catch(()=>{A()}),T.current.count+=1,Q-T.current.lastMark>=1e3){let ue=Math.round(T.current.count*1e3/(Q-T.current.lastMark));c?.(ue),T.current={count:0,lastMark:Q}}}});return()=>{f(),$(),ne(),v.current!==null&&window.clearTimeout(v.current)}},[ne,ee,$,c,t,A,e]),(0,I.useEffect)(()=>{if(a!=="ready"||j){L(!1);return}let f=window.setTimeout(()=>{L(!0)},$n);return()=>window.clearTimeout(f)},[j,a]),(0,I.useEffect)(()=>{if(a!=="ready"){c?.(0),(a==="unpaired"||a==="revoked"||a==="disconnected")&&($(),ne(),w.current=null,W(!1));return}m.current=performance.now();let f=window.setInterval(()=>{performance.now()-m.current>=Vn&&(m.current=performance.now(),c?.(0),t(),l?.())},qn);return()=>window.clearInterval(f)},[ne,$,c,t,l,a]),(0,I.useEffect)(()=>{r==="view-only"&&(k.current=null)},[r]);let O=(f,H)=>{let Q=C.current;if(!Q)return null;let ie=Q.getBoundingClientRect(),{width:se,height:F}=P.current;if(ie.width<=0||ie.height<=0||se<=0||F<=0)return null;let oe=Math.min(ie.width/se,ie.height/F),fe=se*oe,he=F*oe,me=ie.left+(ie.width-fe)/2,re=ie.top+(ie.height-he)/2,de=Math.max(0,Math.min(se-1,Math.round((f-me)/oe))),ue=Math.max(0,Math.min(F-1,Math.round((H-re)/oe)));return{x:de,y:ue,width:se,height:F}},ve=()=>{B(!0),v.current!==null&&window.clearTimeout(v.current),v.current=window.setTimeout(()=>B(!1),2200)},ge=f=>{if(!j)return;if(C.current?.focus(),f.button===2){r==="takeover"&&(f.preventDefault(),i({type:"key",keyCode:4}));return}if(f.button!==0)return;if(r!=="takeover"){ve();return}let H=O(f.clientX,f.clientY);H&&(f.currentTarget.setPointerCapture(f.pointerId),k.current=f.pointerId,i({type:"touch-down",pointerId:f.pointerId,...H}))},je=f=>{if(r!=="takeover"||k.current!==f.pointerId)return;let H=performance.now();if(H-h.current<14)return;h.current=H;let Q=O(f.clientX,f.clientY);Q&&i({type:"touch-move",pointerId:f.pointerId,...Q})},Be=f=>{if(k.current!==f.pointerId)return;if(k.current=null,f.currentTarget.hasPointerCapture(f.pointerId))try{f.currentTarget.releasePointerCapture(f.pointerId)}catch{}if(r!=="takeover")return;let H=O(f.clientX,f.clientY);H&&i({type:"touch-up",pointerId:f.pointerId,...H})},Me=f=>{if(!j||r!=="takeover")return;let H=O(f.clientX,f.clientY);H&&(f.preventDefault(),i({type:"scroll",...H,deltaX:Math.max(-1,Math.min(1,-f.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-f.deltaY/120))}))},Re=f=>{!j||r!=="takeover"||f.ctrlKey&&f.shiftKey&&f.key.toLowerCase()==="t"||f.nativeEvent.isComposing||(f.key==="Backspace"?(f.preventDefault(),i({type:"key",keyCode:67})):f.key==="Enter"?(f.preventDefault(),i({type:"key",keyCode:66})):f.key==="Escape"?(f.preventDefault(),i({type:"key",keyCode:4})):f.key==="ArrowUp"?(f.preventDefault(),i({type:"key",keyCode:19})):f.key==="ArrowDown"?(f.preventDefault(),i({type:"key",keyCode:20})):f.key==="ArrowLeft"?(f.preventDefault(),i({type:"key",keyCode:21})):f.key==="ArrowRight"?(f.preventDefault(),i({type:"key",keyCode:22})):f.key.length===1&&!f.ctrlKey&&!f.metaKey&&!f.altKey&&(f.preventDefault(),i({type:"text",text:f.key})))},Ge=f=>{if(!j||r!=="takeover")return;let H=f.clipboardData.getData("text");H&&(f.preventDefault(),i({type:"clipboard-set",text:H,paste:!0}))};return I.default.createElement("div",{ref:C,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":K.width,"data-video-height":K.height,style:{cursor:j&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:f=>{r==="takeover"&&f.preventDefault()},onPointerDown:ge,onPointerMove:je,onPointerUp:Be,onPointerCancel:Be,onWheel:Me,onKeyDown:Re,onPaste:Ge},I.default.createElement("canvas",{ref:N,"data-testid":"dshgb-screen-canvas",style:{display:z?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),q&&!z&&I.default.createElement("img",{src:q,alt:"\u624B\u673A\u753B\u9762\uFF08\u964D\u7EA7\u9759\u5E27\uFF09",draggable:!1,"data-testid":"dshgb-screen-snapshot",style:{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),q&&!z&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",left:10,right:40,padding:"6px 10px",gap:8,justifyContent:"space-between"},onClick:f=>f.stopPropagation()},I.default.createElement("span",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u964D\u7EA7\u9759\u5E27\u6A21\u5F0F",S?` \xB7 ${S}`:""),p&&I.default.createElement("button",{type:"button",className:"dshgb-btn-outline",style:{height:22,padding:"0 8px",fontSize:11,flexShrink:0},onClick:()=>p()},"\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F")),!j&&I.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},a==="ready"&&(!g||S||X)?I.default.createElement(I.default.Fragment,null,I.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-state-error-primary, #ec1313)"}},g?"\u6295\u5C4F\u89C6\u9891\u6D41\u542F\u52A8\u5F02\u5E38":"\u7F3A\u5C11\u786C\u4EF6\u6295\u5C4F\u7EC4\u4EF6 (scrcpy-server.jar)"),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)",wordBreak:"break-word"}},S||E||"8 \u79D2\u5185\u672A\u6536\u5230\u624B\u673A H.264 \u89C6\u9891\u5E27\uFF0C\u8BF7\u68C0\u67E5 ADB \u8FDE\u63A5\u6216\u91CD\u8BD5\u3002"),!g&&u&&I.default.createElement("div",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)",wordBreak:"break-all"}},"\u9884\u671F\u8DEF\u5F84\uFF1A",u),p&&I.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{marginTop:4,height:28,padding:"0 12px",fontSize:12},onClick:f=>{f.stopPropagation(),L(!1),p()}},"\u91CD\u8BD5\u6295\u5C4F")):I.default.createElement(I.default.Fragment,null,I.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},a==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},y||(_==="adb-snapshot"?"\u6B63\u5728\u83B7\u53D6 ADB \u964D\u7EA7\u9759\u5E27":s===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${s}`)))),j&&I.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:f=>{f.stopPropagation(),M(H=>!H)}},"?"),R&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:f=>f.stopPropagation()},I.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},I.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),I.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>M(!1)},"\u5173\u95ED")),I.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",I.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),U&&r==="view-only"&&j&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},I.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&I.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:f=>{f.stopPropagation(),B(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var J=Ee("react"),lt="/dsh-go-bridge/api",Qn="/dsh-go-bridge/ws";async function sn(n){let e=await fetch(`${lt}${n}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function le(n,e={}){let r=await fetch(`${lt}${n}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var ce=null,ze=!1,te=null,Ue=null,Se=0,gt=new Set,bt=new Set,_t=new Set;function Oe(){for(let n of gt)n()}function ae(n){ce=n,Oe()}function vt(){if(typeof window>"u"||Se<=0||te&&(te.readyState===WebSocket.OPEN||te.readyState===WebSocket.CONNECTING))return;let n=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${n}//${location.host}${Qn}`);e.binaryType="arraybuffer",te=e,e.onopen=()=>{ze=!0,Oe()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of bt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)ce=i.state,Oe();else if(i.type==="control-rejected"&&i.message)for(let o of _t)o(i.message)}catch{}},e.onclose=()=>{te===e&&(te=null),ze=!1,Oe(),Se>0&&Ue===null&&(Ue=window.setTimeout(()=>{Ue=null,vt()},1200))},e.onerror=()=>{e.close()}}function Jn(){if(te){try{te.close()}catch{}te=null}vt()}function Zn(){return Se+=1,Se===1&&(sn("/state").then(n=>{ce=n,Oe()}).catch(()=>{}),vt()),()=>{Se=Math.max(0,Se-1),Se===0&&(Ue!==null&&(window.clearTimeout(Ue),Ue=null),te?.close(),te=null,ze=!1)}}function ei(n){return bt.add(n),()=>{bt.delete(n)}}function ct(n={}){let[e,r]=(0,J.useState)(ce),[i,o]=(0,J.useState)(ze),{onControlRejected:t}=n;(0,J.useEffect)(()=>{let d=()=>{r(ce),o(ze)};gt.add(d),d();let P=Zn();return()=>{gt.delete(d),P()}},[]),(0,J.useEffect)(()=>{if(t)return _t.add(t),()=>{_t.delete(t)}},[t]);let l=(0,J.useCallback)(async()=>{let d=await sn("/state");return ae(d),d},[]),p=(0,J.useCallback)(async()=>{let d=await le("/connect");return ae(d),d},[]),c=(0,J.useCallback)(async()=>{let d=await le("/disconnect");return ae(d),d},[]),a=(0,J.useCallback)(async()=>{let d=await le("/reconnect");return ae(d),d},[]),s=(0,J.useCallback)(async()=>{let d=await le("/screen/retry");return ae(d),d},[]),_=(0,J.useCallback)(async(d="other")=>le("/phone-run-end",{completion:d}),[]),g=(0,J.useCallback)(async(d,P=!0)=>{let k=await le("/pair/usb",{...d?{serial:d}:{},enableWireless:P});return ae(k),k},[]),u=(0,J.useCallback)(async(d,P)=>{let k=await le("/pair/wireless",{pairAddress:d.trim(),pairingCode:P.trim()});return ae(k),k},[]),E=(0,J.useCallback)(async(d={})=>{let P=await le("/unpair",{revokeOnPhone:d.revokeOnPhone??!0,...d.bridgeInstanceId?{bridgeInstanceId:d.bridgeInstanceId}:{}});return ae(P),P},[]),S=(0,J.useCallback)(d=>{te&&te.readyState===WebSocket.OPEN&&te.send(JSON.stringify({type:"control",command:d}))},[]),y=(0,J.useCallback)(()=>{te&&te.readyState===WebSocket.OPEN&&te.send(JSON.stringify({type:"request-keyframe"}))},[]),C=(0,J.useCallback)(async d=>{ce&&ae({...ce,controlMode:d,handoffAlert:d==="takeover"?null:ce.handoffAlert}),te&&te.readyState===WebSocket.OPEN?te.send(JSON.stringify({type:"set-control-mode",mode:d})):await le("/control-mode",{mode:d})},[]),N=(0,J.useCallback)(async d=>{let P=await le("/tool-scope",{scope:d});P.state?ae(P.state):ce&&ae({...ce,toolScope:d})},[]),x=(0,J.useCallback)(async d=>{let P=await le("/quality",{preset:d});P.state&&ae(P.state)},[]),w=(0,J.useCallback)(async d=>{await le("/display",{displayId:d}),ce&&ae({...ce,activeDisplayId:d,displayFallbackAlert:null})},[]);return{state:e,wsConnected:i,registerFrameHandler:ei,refreshState:l,connect:p,disconnect:c,reconnect:a,retryScreen:s,endPhoneRun:_,pairUsb:g,pairWireless:u,unpair:E,sendControl:S,requestKeyframe:y,softReconnectWs:Jn,switchControlMode:C,setToolScope:N,setQualityPreset:x,setActiveDisplay:w}}var ti=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}];function ni({size:n=14}){return b.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},b.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),b.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function ii({size:n=13}){return b.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},b.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function an(){return b.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},b.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function ln(n){let[e,r]=(0,b.useState)(null),i=(0,b.useRef)(null),o=(0,b.useCallback)(A=>{r(A),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:t,registerFrameHandler:l,connect:p,disconnect:c,reconnect:a,retryScreen:s,endPhoneRun:_,pairUsb:g,pairWireless:u,unpair:E,sendControl:S,requestKeyframe:y,softReconnectWs:C,switchControlMode:N,setToolScope:x,setQualityPreset:w,setActiveDisplay:d}=ct({onControlRejected:o}),[P,k]=(0,b.useState)(!1),[h,m]=(0,b.useState)(!1),[T,v]=(0,b.useState)(0),[Y,z]=(0,b.useState)(!0),W=(0,b.useRef)(null),q=(0,b.useRef)(null),V=(0,b.useRef)(0);(0,b.useEffect)(()=>(Te(),()=>{i.current!==null&&window.clearTimeout(i.current)}),[]),(0,b.useEffect)(()=>{let A=t?.displayFallbackAlert;A&&A.at>V.current&&(V.current=A.at,o(A.reason))},[t?.displayFallbackAlert,o]);let X=t?.state??"unpaired",L=t?.controlMode??"view-only",U=t?.toolScope??"phone-only",B=t?.qualityPreset??"balanced",R=t?.activeDisplayId??0;(0,b.useEffect)(()=>{let A=O=>{O.ctrlKey&&O.shiftKey&&O.key.toLowerCase()==="t"?(O.preventDefault(),N(L==="takeover"?"view-only":"takeover").catch(ge=>{o(ge instanceof Error?ge.message:String(ge))})):O.key==="Escape"&&k(!1)};return window.addEventListener("keydown",A),()=>window.removeEventListener("keydown",A)},[L,N,o]),(0,b.useEffect)(()=>{if(!P)return;let A=O=>{let ve=O.target;W.current?.contains(ve)||q.current?.contains(ve)||k(!1)};return document.addEventListener("mousedown",A),()=>document.removeEventListener("mousedown",A)},[P]);let M=(0,b.useCallback)(async A=>{m(!0);try{await A()}catch(O){o(O instanceof Error?O.message:String(O))}finally{m(!1)}},[o]),K=t?.health?.deviceName||t?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",j=(t?.displays??[]).find(A=>A.id!==0&&A.isDshBackground),ne=X==="ready"?`${T>0?T:t?.qualityProfile?.maxFps??30}fps${t?.rttMs!==null&&t?.rttMs!==void 0?` \xB7 ${t.rttMs}ms`:""}`:X==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":X==="disconnected"?"\u5DF2\u65AD\u5F00":X==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",$=X==="ready"?"ready":X==="connecting"?"connecting":"idle",ee=(0,b.useCallback)(()=>{let A=`${lt}/screenshot.png?displayId=${R}&t=${Date.now()}`,O=document.createElement("a");O.href=A,O.download=`phone-screen-${Date.now()}.png`,O.target="_blank",O.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[R,o]);return b.default.createElement("div",{className:"dshgb-panel"},b.default.createElement("div",{className:"dshgb-topbar"},b.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},b.default.createElement("button",{ref:q,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":P,onClick:()=>k(A=>!A),style:{minWidth:0,maxWidth:"58%"}},b.default.createElement(ni,{size:14}),b.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},K)),b.default.createElement("span",{className:`dshgb-status-pill ${$}`},ne)),b.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,flexShrink:0}},X==="ready"&&b.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:B,disabled:h,onChange:A=>{let O=A.target.value;M(()=>w(O))}},ti.map(A=>b.default.createElement("option",{key:A.id,value:A.id},A.label))),b.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${L==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:X!=="ready",onClick:()=>{N(L==="takeover"?"view-only":"takeover").catch(O=>{o(O instanceof Error?O.message:String(O))})}},b.default.createElement(ii,{size:13}),b.default.createElement("span",null,L==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),P&&b.default.createElement("div",{ref:W,className:"dshgb-popover",role:"menu"},b.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),b.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{M(()=>x("phone-only")),k(!1)}},b.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),U==="phone-only"&&b.default.createElement(an,null)),b.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{M(()=>x("collaborate")),k(!1)}},b.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),U==="collaborate"&&b.default.createElement(an,null)),b.default.createElement("div",{className:"dshgb-menu-divider"}),X==="disconnected"&&b.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:h,onClick:()=>{M(async()=>{await p(),o("\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026")}),k(!1)}},b.default.createElement("span",null,"\u8FDE\u63A5\u624B\u673A")),(X==="ready"||X==="connecting")&&b.default.createElement(b.default.Fragment,null,b.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:h,onClick:()=>{M(async()=>{await s(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F")}),k(!1)}},b.default.createElement("span",null,"\u91CD\u8BD5\u6295\u5C4F\u6D41")),X==="ready"&&b.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:h,onClick:()=>{M(async()=>{await _("other"),o("\u5DF2\u901A\u77E5\u624B\u673A\u7AEF\u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761")}),k(!1)}},b.default.createElement("span",null,"\u5173\u95ED\u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761")),b.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:h,onClick:()=>{M(async()=>{await a(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),k(!1)}},b.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),b.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:h,onClick:()=>{M(async()=>{await c(),o("\u5DF2\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09")}),k(!1)}},b.default.createElement("span",null,"\u65AD\u5F00\u8FDE\u63A5"))),X!=="unpaired"&&b.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:h,onClick:()=>{M(async()=>{await E({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),k(!1)}},b.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),b.default.createElement("div",{className:"dshgb-stage-wrap"},X==="unpaired"||X==="revoked"?b.default.createElement(Tt,{state:X,devices:t?.devices??[],errorMessage:t?.errorMessage??null,statusDetail:t?.statusDetail??null,scrcpyAvailable:t?.scrcpyAvailable??!0,busy:h,onPairUsb:async(A,O)=>{await M(async()=>{await g(A,O)})},onPairWireless:async(A,O)=>{await M(async()=>{await u(A,O)})},onRefresh:async()=>{await M(async()=>{await a()})}}):X==="disconnected"?b.default.createElement("div",{style:{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",textAlign:"center",padding:"28px 20px",gap:10}},b.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},"\u5DF2\u65AD\u5F00\u4E0E ",K," \u7684\u8FDE\u63A5"),b.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF0C\u540E\u53F0\u81EA\u52A8\u91CD\u8FDE\u5DF2\u6682\u505C\u3002\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u6062\u590D\u6295\u5C4F\u4E0E\u624B\u673A\u5DE5\u5177\u3002"),b.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6}},b.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:h,onClick:()=>void M(async()=>{await p(),o("\u6B63\u5728\u8FDE\u63A5\u624B\u673A\u2026")})},"\u8FDE\u63A5\u624B\u673A"),b.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:h,onClick:()=>void M(async()=>{await E({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")})},"\u89E3\u9664\u914D\u5BF9"))):b.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},b.default.createElement(on,{registerFrameHandler:l,controlMode:L,onSendControl:S,onRequestTakeover:()=>void N("takeover"),onRequestKeyframe:y,onSoftReconnect:C,onRetryScreen:()=>{M(async()=>{await s()})},onFpsChange:v,state:X,activeDisplayId:R,activeScreenTransport:t?.activeScreenTransport??null,scrcpyAvailable:t?.scrcpyAvailable??!0,scrcpyServerPath:t?.scrcpyServerPath,scrcpyAvailableReason:t?.scrcpyAvailableReason??null,screenError:t?.screenError??null,statusDetail:t?.statusDetail??null}),j&&b.default.createElement("div",{className:"dshgb-display-capsule"},b.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${R===0?"active":""}`,onClick:()=>void M(()=>d(0))},"\u4E3B\u5C4F"),b.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${R===j.id?"active":""}`,onClick:()=>void M(()=>d(j.id))},"AI \u540E\u53F0\u5C4F"))),t?.handoffAlert&&b.default.createElement("div",{className:"dshgb-stage-overlay"},b.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",t.handoffAlert.reason?` \xB7 ${t.handoffAlert.reason}`:""),b.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void N("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!t?.handoffAlert&&e&&b.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},b.default.createElement("span",null,e))),X==="ready"&&b.default.createElement("div",{className:"dshgb-bottombar"},b.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(L!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}S({type:"key",keyCode:4})}},"\u8FD4\u56DE"),b.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(L!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}S({type:"key",keyCode:3})}},"\u4E3B\u9875"),b.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(L!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}S({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),b.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(L!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let A=!Y;z(A),S({type:"screen-power",on:A})}},Y?"\u606F\u5C4F":"\u5524\u9192"),b.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:ee},"\u622A\u56FE")))}var D=ye(Ee("react"),1);var ri={unpaired:"\u672A\u914D\u5BF9",disconnected:"\u5DF2\u624B\u52A8\u65AD\u5F00",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function cn(){let{state:n,connect:e,disconnect:r,reconnect:i,retryScreen:o,pairUsb:t,pairWireless:l,unpair:p,setToolScope:c,setQualityPreset:a}=ct(),[s,_]=(0,D.useState)(""),[g,u]=(0,D.useState)(""),[E,S]=(0,D.useState)(!1),[y,C]=(0,D.useState)(!1),[N,x]=(0,D.useState)(null);(0,D.useEffect)(()=>{Te()},[]);let w=async h=>{C(!0),x(null);try{await h()}catch(m){x({kind:"error",text:m instanceof Error?m.message:String(m)})}finally{C(!1)}},d=n?.toolScope??"phone-only",P=n?.qualityPreset??"balanced",k=n?.pairedDevices??[];return D.default.createElement("div",{className:"dshgb-settings"},N&&D.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:N.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},D.default.createElement("span",null,N.text)),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),D.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),D.default.createElement("div",{className:"dshgb-row-card"},D.default.createElement("div",null,D.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",ri[n?.state??"unpaired"]??n?.state),D.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},n?.health?.deviceName?`${n.health.deviceName} \xB7 ${n.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${n.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:n?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),D.default.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},n?.state==="disconnected"&&D.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:y,onClick:()=>void w(async()=>{await e(),x({kind:"info",text:"\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026"})})},"\u8FDE\u63A5\u624B\u673A"),(n?.state==="ready"||n?.state==="connecting")&&D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:y,onClick:()=>void w(async()=>{await r(),x({kind:"info",text:"\u5DF2\u624B\u52A8\u65AD\u5F00\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09"})})},"\u65AD\u5F00\u8FDE\u63A5"),D.default.createElement("button",{type:"button",className:n?.state==="disconnected"?"dshgb-btn-outline":"dshgb-btn-primary",disabled:y,onClick:()=>void w(async()=>{await t(void 0,!0),x({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:y,onClick:()=>void w(async()=>{await i(),x({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),D.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:h=>{h.preventDefault(),!(!s.trim()||!g.trim()||y)&&w(async()=>{await l(s,g),_(""),u(""),x({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},D.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:s,onChange:h=>_(h.target.value)}),D.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:g,onChange:h=>u(h.target.value)}),D.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:y||!s.trim()||!g.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),D.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(h=>D.default.createElement("button",{key:h.id,type:"button",role:"radio","aria-checked":P===h.id,className:`dshgb-segmented-btn ${P===h.id?"active":""}`,disabled:y,onClick:()=>void w(async()=>{await a(h.id),x({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${h.label}\u300D`})})},h.label)))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),D.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0D\u4F1A\u6302\u8F7D\u624B\u673A\u5DE5\u5177\u3002"),D.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},D.default.createElement("button",{type:"button",role:"radio","aria-checked":d==="phone-only",className:`dshgb-segmented-btn ${d==="phone-only"?"active":""}`,disabled:y,onClick:()=>void w(async()=>{await c("phone-only"),x({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),D.default.createElement("button",{type:"button",role:"radio","aria-checked":d==="collaborate",className:`dshgb-segmented-btn ${d==="collaborate"?"active":""}`,disabled:y,onClick:()=>void w(async()=>{await c("collaborate"),x({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u8BBE\u5907"),k.length===0?D.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):k.map(h=>D.default.createElement("div",{key:h.bridgeInstanceId,className:"dshgb-row-card"},D.default.createElement("div",{style:{minWidth:0}},D.default.createElement("div",{style:{fontWeight:500}},h.deviceName),D.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},h.lastWirelessEndpoint||h.lastWlanIp||h.lastSerial||h.bridgeInstanceId)),D.default.createElement("div",{style:{display:"flex",gap:6,flexShrink:0}},n?.state==="disconnected"?D.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:y,onClick:()=>void w(async()=>{await e(),x({kind:"info",text:`\u6B63\u5728\u8FDE\u63A5 ${h.deviceName}\u2026`})})},"\u8FDE\u63A5"):D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:y,onClick:()=>void w(async()=>{await r(),x({kind:"info",text:`\u5DF2\u65AD\u5F00 ${h.deviceName} \u8FDE\u63A5`})})},"\u65AD\u5F00"),D.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:y,onClick:()=>void w(async()=>{await p({revokeOnPhone:!0,bridgeInstanceId:h.bridgeInstanceId}),x({kind:"info",text:`\u5DF2\u89E3\u9664 ${h.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9"))))),D.default.createElement("section",{className:"dshgb-settings-section"},D.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>S(h=>!h)},E?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),E&&D.default.createElement("div",{className:"dshgb-diag-box"},D.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",n?.activeSerial||"\u65E0"),D.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",n?.localBridgePort??"\u672A\u5EFA\u7ACB"),D.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",n?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",n?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),n?.scrcpyServerPath&&D.default.createElement("div",null,"scrcpy \u8DEF\u5F84\uFF1A",n.scrcpyServerPath),n?.screenError&&D.default.createElement("div",{style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"}},"\u6295\u5C4F\u72B6\u6001\uFF1A",n.screenError),D.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",n?.rttMs!==null&&n?.rttMs!==void 0?`${n.rttMs}ms`:"-"),D.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",n?.syncedTools?.length??0),D.default.createElement("div",{style:{marginTop:6}},D.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:y,onClick:()=>void w(async()=>{await o(),x({kind:"info",text:"\u5DF2\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F\u5F15\u64CE"})})},"\u91CD\u8BD5\u6295\u5C4F")))))}var dn="dsh-go-bridge",dt="dsh-go-bridge",wt="dsh-go-bridge",ut="dsh-go-phone",oi="dsh-go";function un({size:n=15}){return pe.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},pe.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),pe.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function si({size:n=22}){return pe.default.createElement(un,{size:n})}function ai(){return pe.default.createElement(ln,{layout:"sidebar"})}function li(){return pe.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},pe.default.createElement(un,{size:14}),pe.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function Xe(n,e){return n?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===oi}function ci(n,e){if(e)return n;let r=n.groups.filter(o=>o.id!==ut).map(o=>o.models.some(l=>l.provider===ut)?{...o,models:o.models.filter(l=>l.provider!==ut)}:o).filter(o=>o.models.length>0||n.groups.some(t=>t.id===o.id&&t.models.length===0)),i=n.routable===null?null:n.current!==null&&r.some(o=>o.id===n.current.provider&&o.models.some(t=>t.id===n.current.model));return{...n,groups:r,routable:i}}var yt=new WeakSet,xt=new WeakSet;function St(n){let e=[],r=(i,o)=>{if(!i||typeof i.directoryFor!="function"||yt.has(i))return;yt.add(i);let t=i.directoryFor.bind(i),l=new Set,p=(a,s)=>{if(!s||!s.store||xt.has(s))return s;xt.add(s);let _=s.store.getSnapshot.bind(s.store),g=s.store.subscribe.bind(s.store),u=Object.prototype.hasOwnProperty.call(s,"load"),E=typeof s.load=="function"?s.load.bind(s):void 0,S=new Set,y,C,N,x=()=>{let m=_(),T=Xe(o,a);return N!==void 0&&y===m&&C===T||(y=m,C=T,N=ci(m,T)),N},w=()=>{if(!o.list?.getSnapshot?.().byId?.[a]?.blank||Xe(o,a))return;let T=_();if(T.current?.provider!==ut)return;let Y=x().groups.find(q=>q.models.length>0),z=Y?.models[0];if(!Y||!z||typeof s.select!="function")return;let W=`${a}:${T.current.provider}/${T.current.model}`;l.has(W)||(l.add(W),s.select({provider:Y.id,model:z.id}).catch(()=>{}))};s.store.getSnapshot=x,s.store.subscribe=m=>{S.add(m);let T=g(m);return()=>{S.delete(m),T()}},E&&(s.load=async()=>(await E(),x()));let d=Xe(o,a),P=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let m=Xe(o,a);if(m!==d)if(d=m,w(),typeof s.syncInputs=="function"&&!s.disposed)s.syncInputs();else for(let T of S)T()}):()=>{},k=Object.prototype.hasOwnProperty.call(s,"dispose"),h=typeof s.dispose=="function"?s.dispose.bind(s):void 0;return h&&(s.dispose=()=>{P(),h()}),e.push(()=>{P(),s.store.getSnapshot=_,s.store.subscribe=g,E&&(u?s.load=E:delete s.load),h&&(k?s.dispose=h:delete s.dispose),xt.delete(s),typeof s.syncInputs=="function"&&!s.disposed&&s.syncInputs()}),s},c=i.live?.directories?.values;if(c&&typeof c[Symbol.iterator]=="function")for(let a of c)a&&typeof a.sessionId=="string"&&(p(a.sessionId,a),typeof a.syncInputs=="function"&&!a.disposed&&a.syncInputs());i.directoryFor=a=>{let s=t(a);return p(a,s)},e.push(()=>{i.directoryFor=t,yt.delete(i)})};if(typeof n.inject=="function")n.inject(["modelDirectories","sessions"],i=>{i.modelDirectories&&i.sessions&&r(i.modelDirectories,i.sessions)});else{let i=n.get?.("modelDirectories")??n.modelDirectories,o=n.get?.("sessions")??n.sessions;i&&o&&r(i,o)}return()=>{for(let i of e)try{i()}catch{}e.length=0}}function di(n){let e=[],r=new Set,i=(o,t)=>{let l=()=>n.get?.("uiSession")??n.uiSession,p=()=>{let s=l()?.adapter?.current?.getSnapshot?.()?.key;if(s)return s;let _=t.list?.getSnapshot?.().byId??{};return Object.values(_).find(g=>g&&(g.retainedBy?.mainView??0)>0)?.id},c=()=>{let s=p();if(!s||!Xe(t,s)||r.has(s)||o.mounted&&o.mounted.getSnapshot()!==s)return;if((o.tabsIn?.(s)??[]).some(u=>u.kind===wt)&&(o.isExpanded?o.isExpanded():!0)){r.add(s);return}if(typeof o.openTab=="function")try{o.openTab(wt),r.add(s)}catch{}};typeof t.list?.subscribe=="function"&&e.push(t.list.subscribe(c));let a=l()?.adapter?.current;a&&typeof a.subscribe=="function"&&e.push(a.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof n.inject=="function")n.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=n.get?.("sidebarRight")??n.sidebarRight,t=n.get?.("sessions")??n.sessions;o&&t&&i(o,t)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function pn(n){Te();let e=[],r=t=>{typeof t=="function"&&e.push(t)},i=t=>{typeof t.register=="function"&&r(t.register({id:dt,kind:wt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:si}]}))},o=t=>{if(typeof t.inject!="function")return;let l=(p,c,a)=>{typeof t.register=="function"?r(t.inject(p,()=>t.register({name:p,...c},a))):r(t.inject(p,{...c,render:()=>pe.default.createElement(a,null)}))};l("sidebar.right.pane.tab",{key:dt},ai),l("sidebar.right.pane.tab.title",{key:dt},li),l("settings.plugins.tab",{id:dt,order:60,label:()=>"DSH Go"},cn)};typeof n.inject=="function"?(n.inject(["sidebarRightTabs"],t=>{t.sidebarRightTabs&&i(t.sidebarRightTabs)}),n.inject(["slots"],t=>{t.slots&&o(t.slots)})):(n.sidebarRightTabs&&i(n.sidebarRightTabs),n.slots&&o(n.slots)),r(St(n)),r(di(n)),n.effect?.(()=>()=>{for(let t of e)try{t()}catch{}e.length=0},"dsh-go-bridge: web client")}var ui={name:dn,apply:pn,installDshGoModelFilter:St};return wn(pi);})();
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
