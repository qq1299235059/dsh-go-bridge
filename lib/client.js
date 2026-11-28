window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var gn=Object.create;var Ye=Object.defineProperty;var bn=Object.getOwnPropertyDescriptor;var _n=Object.getOwnPropertyNames;var vn=Object.getPrototypeOf,yn=Object.prototype.hasOwnProperty;var we=(n=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(n,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):n)(function(n){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+n+'" is not supported')});var ge=(n,e)=>()=>(e||n((e={exports:{}}).exports,e),e.exports),xn=(n,e)=>{for(var r in e)Ye(n,r,{get:e[r],enumerable:!0})},Et=(n,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of _n(e))!yn.call(n,o)&&o!==r&&Ye(n,o,{get:()=>e[o],enumerable:!(i=bn(e,o))||i.enumerable});return n};var _e=(n,e,r)=>(r=n!=null?gn(vn(n)):{},Et(e||!n||!n.__esModule?Ye(r,"default",{value:n,enumerable:!0}):r,n)),wn=n=>Et(Ye({},"__esModule",{value:!0}),n);var Ft=ge((vr,Gt)=>{var Rt={validateDimension:function(n){if(n<=0||n!==(n|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(n){if(n<0||n!==(n|0))throw"YUV plane offsets must be a non-negative integer"},format:function(n){var e=n.width,r=n.height,i=n.chromaWidth||e,o=n.chromaHeight||r,t=n.cropLeft||0,l=n.cropTop||0,p=n.cropWidth||e-t,c=n.cropHeight||r-l,a=n.displayWidth||p,s=n.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(t),this.validateOffset(l),this.validateDimension(p),this.validateDimension(c),this.validateDimension(a),this.validateDimension(s),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:t,cropTop:l,cropWidth:p,cropHeight:c,displayWidth:a,displayHeight:s}},suitableStride:function(n){Rt.validateDimension(n);var e=4,r=n%e;return r==0?n:n+(e-r)},allocPlane:function(n,e,r,i,o){var t,l;if(this.validateDimension(n),this.validateDimension(e),o=o||0,i=i||this.suitableStride(n),this.validateDimension(i),i<n)throw"Invalid input stride for YUV plane; must be larger than width";if(t=i*e,r){if(r.length-o<t)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";l=r.slice(o,o+t)}else l=new Uint8Array(t),i=i||this.suitableStride(n);return{bytes:l,stride:i}},lumaPlane:function(n,e,r,i){return this.allocPlane(n.width,n.height,e,r,i)},chromaPlane:function(n,e,r,i){return this.allocPlane(n.chromaWidth,n.chromaHeight,e,r,i)},frame:function(n,e,r,i){return e=e||this.lumaPlane(n),r=r||this.chromaPlane(n),i=i||this.chromaPlane(n),{format:n,y:e,u:r,v:i}},copyPlane:function(n){return{bytes:n.bytes.slice(),stride:n.stride}},copyFrame:function(n){return{format:n.format,y:this.copyPlane(n.y),u:this.copyPlane(n.u),v:this.copyPlane(n.v)}},transferables:function(n){return[n.y.bytes.buffer,n.u.bytes.buffer,n.v.bytes.buffer]}};Gt.exports=Rt});var it=ge((yr,Ht)=>{(function(){"use strict";function n(e,r){throw new Error("abstract")}n.prototype.drawFrame=function(e){throw new Error("abstract")},n.prototype.clear=function(){throw new Error("abstract")},Ht.exports=n})()});var Ot=ge((xr,Wt)=>{(function(){"use strict";function n(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}Wt.exports=n})()});var Xt=ge((wr,zt)=>{(function(){"use strict";var n=Ot();function e(r,i){var o=r.format.width|0,t=r.format.height|0,l=n(r.format.width/r.format.chromaWidth)|0,p=n(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,a=r.u.bytes,s=r.v.bytes,b=r.y.stride|0,h=r.u.stride|0,u=r.v.stride|0,_=o<<2,w=0,E=0,x=0,C=0,d=0,m=0,k=0,v=0,L=0,U=0,g=0,S=0,y=0,j=0,X=0,O=0,R=0,z=0;if(l==1&&p==1)for(k=0,v=_,z=0,O=0;O<t;O+=2){for(E=O*b|0,x=E+b|0,C=z*h|0,d=z*u|0,X=0;X<o;X+=2)L=a[C++]|0,U=s[d++]|0,S=(409*U|0)-57088|0,y=(100*L|0)+(208*U|0)-34816|0,j=(516*L|0)-70912|0,g=298*c[E++]|0,i[k]=g+S>>8,i[k+1]=g-y>>8,i[k+2]=g+j>>8,k+=4,g=298*c[E++]|0,i[k]=g+S>>8,i[k+1]=g-y>>8,i[k+2]=g+j>>8,k+=4,g=298*c[x++]|0,i[v]=g+S>>8,i[v+1]=g-y>>8,i[v+2]=g+j>>8,v+=4,g=298*c[x++]|0,i[v]=g+S>>8,i[v+1]=g-y>>8,i[v+2]=g+j>>8,v+=4;k+=_,v+=_,z++}else for(m=0,O=0;O<t;O++)for(R=0,z=O>>p,w=O*b|0,C=z*h|0,d=z*u|0,X=0;X<o;X++)R=X>>l,L=a[C+R]|0,U=s[d+R]|0,S=(409*U|0)-57088|0,y=(100*L|0)+(208*U|0)-34816|0,j=(516*L|0)-70912|0,g=298*c[w++]|0,i[m]=g+S>>8,i[m+1]=g-y>>8,i[m+2]=g+j>>8,m+=4}zt.exports={convertYCbCr:e}})()});var Yt=ge((Sr,jt)=>{(function(){"use strict";var n=it(),e=Xt();function r(i){var o=this,t=i.getContext("2d"),l=null,p=null,c=null;function a(b,h){l=t.createImageData(b,h);for(var u=l.data,_=b*h*4,w=0;w<_;w+=4)u[w+3]=255}function s(b,h){p=document.createElement("canvas"),p.width=b,p.height=h,c=p.getContext("2d")}return o.drawFrame=function(h){var u=h.format;(i.width!==u.displayWidth||i.height!==u.displayHeight)&&(i.width=u.displayWidth,i.height=u.displayHeight),(l===null||l.width!=u.width||l.height!=u.height)&&a(u.width,u.height),e.convertYCbCr(h,l.data);var _=u.cropWidth!=u.displayWidth||u.cropHeight!=u.displayHeight,w;_?(p||s(u.cropWidth,u.cropHeight),w=c):w=t,w.putImageData(l,-u.cropLeft,-u.cropTop,u.cropLeft,u.cropTop,u.cropWidth,u.cropHeight),_&&t.drawImage(p,0,0,u.displayWidth,u.displayHeight)},o.clear=function(){t.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(n.prototype),jt.exports=r})()});var Vt=ge((Er,qt)=>{qt.exports={vertex:`precision mediump float;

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
`}});var Kt=ge((Tr,$t)=>{(function(){"use strict";var n=it(),e=Vt();function r(i){var o=this,t=r.contextForCanvas(i),l=!1;if(t===null)throw new Error("WebGL unavailable");function p(){if(l&&(b=t.getError(),b!==0))throw new Error("GL error "+b)}function c(A,N){var P=t.createShader(A);if(t.shaderSource(P,N),t.compileShader(P),!t.getShaderParameter(P,t.COMPILE_STATUS)){var H=t.getShaderInfoLog(P);throw t.deleteShader(P),new Error("GL shader compilation for "+A+" failed: "+H)}return P}var a,s,b,h=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),u={},_={},w={},E,x,C,d,m,k,v,L,U,g,S;function y(A,N){return(!u[A]||N)&&(u[A]=t.createTexture()),u[A]}function j(A,N,P,H,Y){var $=!u[A]||N,Q=y(A,N);if(t.activeTexture(t.TEXTURE0),r.stripe){var V=!u[A+"_temp"]||N,ee=y(A+"_temp",N);t.bindTexture(t.TEXTURE_2D,ee),V?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,P/4,H,0,t.RGBA,t.UNSIGNED_BYTE,Y)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,P/4,H,t.RGBA,t.UNSIGNED_BYTE,Y);var D=u[A+"_stripe"],M=!D||N;M&&(D=y(A+"_stripe",N)),t.bindTexture(t.TEXTURE_2D,D),M&&(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,P,1,0,t.RGBA,t.UNSIGNED_BYTE,R(P,1)))}else t.bindTexture(t.TEXTURE_2D,Q),$?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.ALPHA,P,H,0,t.ALPHA,t.UNSIGNED_BYTE,Y)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,P,H,t.ALPHA,t.UNSIGNED_BYTE,Y)}function X(A,N,P,H){var Y=u[A];t.useProgram(s);var $=_[A];(!$||N)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,Y),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,P,H,0,t.RGBA,t.UNSIGNED_BYTE,null),$=_[A]=t.createFramebuffer()),t.bindFramebuffer(t.FRAMEBUFFER,$),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,Y,0);var Q=u[A+"_temp"];t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,Q),t.uniform1i(v,1);var V=u[A+"_stripe"];t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,V),t.uniform1i(k,2),t.bindBuffer(t.ARRAY_BUFFER,E),t.enableVertexAttribArray(x),t.vertexAttribPointer(x,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,d),t.enableVertexAttribArray(m),t.vertexAttribPointer(m,2,t.FLOAT,!1,0,0),t.viewport(0,0,P,H),t.drawArrays(t.TRIANGLES,0,h.length/2),t.bindFramebuffer(t.FRAMEBUFFER,null)}function O(A,N,P){t.activeTexture(N),t.bindTexture(t.TEXTURE_2D,u[A]),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.uniform1i(t.getUniformLocation(a,A),P)}function R(A){if(w[A])return w[A];for(var N=A,P=new Uint32Array(N),H=0;H<N;H+=4)P[H]=255,P[H+1]=65280,P[H+2]=16711680,P[H+3]=4278190080;return w[A]=new Uint8Array(P.buffer)}function z(A,N){var P=c(t.VERTEX_SHADER,A),H=c(t.FRAGMENT_SHADER,N),Y=t.createProgram();if(t.attachShader(Y,P),t.attachShader(Y,H),t.linkProgram(Y),!t.getProgramParameter(Y,t.LINK_STATUS)){var $=t.getProgramInfoLog(Y);throw t.deleteProgram(Y),new Error("GL program linking failed: "+$)}return Y}function oe(){if(r.stripe){s=z(e.vertexStripe,e.fragmentStripe),C=t.getAttribLocation(s,"aPosition"),d=t.createBuffer();var A=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);t.bindBuffer(t.ARRAY_BUFFER,d),t.bufferData(t.ARRAY_BUFFER,A,t.STATIC_DRAW),m=t.getAttribLocation(s,"aTexturePosition"),k=t.getUniformLocation(s,"uStripe"),v=t.getUniformLocation(s,"uTexture")}a=z(e.vertex,e.fragment),E=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,E),t.bufferData(t.ARRAY_BUFFER,h,t.STATIC_DRAW),x=t.getAttribLocation(a,"aPosition"),L=t.createBuffer(),U=t.getAttribLocation(a,"aLumaPosition"),g=t.createBuffer(),S=t.getAttribLocation(a,"aChromaPosition")}return o.drawFrame=function(A){var N=A.format,P=!a||i.width!==N.displayWidth||i.height!==N.displayHeight;if(P&&(i.width=N.displayWidth,i.height=N.displayHeight,o.clear()),a||oe(),P){var H=function(Y,$,Q){var V=N.cropLeft/Q,ee=(N.cropLeft+N.cropWidth)/Q,D=(N.cropTop+N.cropHeight)/N.height,M=N.cropTop/N.height,q=new Float32Array([V,D,ee,D,V,M,V,M,ee,D,ee,M]);t.bindBuffer(t.ARRAY_BUFFER,Y),t.bufferData(t.ARRAY_BUFFER,q,t.STATIC_DRAW)};H(L,U,A.y.stride),H(g,S,A.u.stride*N.width/N.chromaWidth)}j("uTextureY",P,A.y.stride,N.height,A.y.bytes),j("uTextureCb",P,A.u.stride,N.chromaHeight,A.u.bytes),j("uTextureCr",P,A.v.stride,N.chromaHeight,A.v.bytes),r.stripe&&(X("uTextureY",P,A.y.stride,N.height),X("uTextureCb",P,A.u.stride,N.chromaHeight),X("uTextureCr",P,A.v.stride,N.chromaHeight)),t.useProgram(a),t.viewport(0,0,i.width,i.height),O("uTextureY",t.TEXTURE0,0),O("uTextureCb",t.TEXTURE1,1),O("uTextureCr",t.TEXTURE2,2),t.bindBuffer(t.ARRAY_BUFFER,E),t.enableVertexAttribArray(x),t.vertexAttribPointer(x,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,L),t.enableVertexAttribArray(U),t.vertexAttribPointer(U,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,g),t.enableVertexAttribArray(S),t.vertexAttribPointer(S,2,t.FLOAT,!1,0,0),t.drawArrays(t.TRIANGLES,0,h.length/2)},o.clear=function(){t.viewport(0,0,i.width,i.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var t=o.TEXTURE0,l=4,p=4,c=o.createTexture(),a=new Uint8Array(l*p),s=r.stripe?l/4:l,b=r.stripe?o.RGBA:o.ALPHA,h=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(t),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,h),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,h),o.texImage2D(o.TEXTURE_2D,0,b,s,p,0,b,o.UNSIGNED_BYTE,a);var u=o.getError();return!u}else return!1},r.prototype=Object.create(n.prototype),$t.exports=r})()});var Jt=ge((kr,Qt)=>{(function(){"use strict";var n=it(),e=Yt(),r=Kt(),i={FrameSink:n,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,t){t=t||{};var l="webGL"in t?t.webGL:r.isAvailable();return l?new r(o,t):new e(o,t)}};Qt.exports=i})()});var pi={};xn(pi,{apply:()=>pn,default:()=>ui,installDshGoModelFilter:()=>St,name:()=>dn});var pe=_e(we("react"),1);var T=_e(we("react"),1);var Sn=`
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
`;function Se(){if(typeof document>"u")return;let n="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${n}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=n,e.textContent=Sn,document.head.appendChild(e)}var G=_e(we("react"),1);function Tt(n){let{state:e,devices:r,errorMessage:i,statusDetail:o,scrcpyAvailable:t,busy:l,onPairUsb:p,onPairWireless:c,onRefresh:a}=n,[s,b]=(0,G.useState)(!0),[h,u]=(0,G.useState)(""),[_,w]=(0,G.useState)(""),[E,x]=(0,G.useState)(!1),d=r.filter(m=>m.state==="device"&&m.transport==="usb")[0];return G.default.createElement("div",{className:"dshgb-onboarding"},G.default.createElement("div",{className:"dshgb-onboarding-header"},G.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),G.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),i&&G.default.createElement("div",{className:"dshgb-error-banner"},i),G.default.createElement("div",{className:"dshgb-card"},G.default.createElement("div",{className:"dshgb-card-head"},G.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),G.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),G.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),G.default.createElement("label",{className:"dshgb-checkbox-row"},G.default.createElement("input",{type:"checkbox",checked:s,onChange:m=>b(m.target.checked)}),G.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),G.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},G.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:l,onClick:()=>void p(d?.serial,s)},d?`\u4E00\u952E\u914D\u5BF9 ${d.model||d.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),G.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:l,onClick:()=>void a()},"\u5237\u65B0"))),G.default.createElement("div",{className:"dshgb-card"},G.default.createElement("div",{className:"dshgb-card-head"},G.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),G.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),G.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:m=>{m.preventDefault(),!(!h.trim()||!_.trim()||l)&&c(h,_)}},G.default.createElement("div",{style:{display:"flex",gap:6}},G.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:h,onChange:m=>u(m.target.value)}),G.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:_,onChange:m=>w(m.target.value)})),G.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:l||!h.trim()||!_.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),G.default.createElement("div",{className:"dshgb-diag-wrap"},G.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>x(m=>!m)},E?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),E&&G.default.createElement("div",{className:"dshgb-diag-box"},G.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&G.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),G.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),G.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",t?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var I=_e(we("react"),1);var Ee={H264:1748121140,H265:1748121141,AV1:6387249};var ve=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function kt(n,e){return(n[e]|n[e+1]<<8|n[e+2]<<16|n[e+3]<<24)>>>0}var{AbortController:Ui}=globalThis;var{WritableStream:qe,TransformStream:Bi}=globalThis;var Gi={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},pt=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},En={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},Tn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},kn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},Pn={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},ye=class n extends pt{static ObuType=En;static ColorPrimaries=Tn;static TransferCharacteristics=kn;static MatrixCoefficients=Pn;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==n.ObuType.SequenceHeader&&r.obu_type!==n.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),a=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!a){this.skip(Number(i));return}}let t;switch(r.obu_type){case n.ObuType.SequenceHeader:t=this.sequenceHeaderObu();break}let l=this.getPosition(),p=(l[0]-o[0])*8+(o[1]-l[1]);return i>0&&this.skip(Number(i)*8-p),{obu_header:r,obu_size:i,sequence_header_obu:t}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let t;return i&&(t=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:t}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,t,l=!1,p,c=!1,a=0,s=[],b=[],h=[],u=[],_=[],w,E;if(i)s[0]=0,b[0]=this.f(5),h[0]=0,u[0]=!1,_[0]=!1;else{o=!!this.f1(),o&&(t=this.timingInfo(),l=!!this.f1(),l&&(p=this.decoderModelInfo(),w=[])),c=!!this.f1(),c&&(E=[]),a=this.f(5);for(let q=0;q<=a;q+=1)s[q]=this.f(12),b[q]=this.f(5),b[q]>7?h[q]=this.f1():h[q]=0,l?(u[q]=!!this.f1(),u[q]&&(w[q]=this.operatingParametersInfo(p))):u[q]=!1,c&&(_[q]=!!this.f1(),_[q]&&(E[q]=this.f(4)))}let x=this.chooseOperatingPoint();this.#t=s[x];let C=this.f(4),d=this.f(4),m=this.f(C+1),k=this.f(d+1),v=!1,L,U;i||(v=!!this.f1(),v&&(L=this.f(4),U=this.f(3)));let g=!!this.f1(),S=!!this.f1(),y=!!this.f1(),j=!1,X=!1,O=!1,R=!1,z=!1,oe=!1,A=!1,N=!1,P=n.SelectScreenContentTools,H=!1,Y=n.SelectIntegerMv,$;i||(j=!!this.f1(),X=!!this.f1(),O=!!this.f1(),R=!!this.f1(),z=!!this.f1(),z&&(oe=!!this.f1(),A=!!this.f1()),N=!!this.f1(),N||(P=this.f1()),P>0&&(H=!!this.f1(),H||(Y=this.f1())),z&&($=this.f(3)));let Q=!!this.f1(),V=!!this.f1(),ee=!!this.f1(),D=this.colorConfig(e),M=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:t,decoder_model_info_present_flag:l,decoder_model_info:p,initial_display_delay_present_flag:c,initial_display_delay_minus_1:E,operating_points_cnt_minus_1:a,operating_point_idc:s,seq_level_idx:b,seq_tier:h,decoder_model_present_for_this_op:u,operating_parameters_info:w,initial_display_delay_present_for_this_op:_,frame_width_bits_minus_1:C,frame_height_bits_minus_1:d,max_frame_width_minus_1:m,max_frame_height_minus_1:k,frame_id_numbers_present_flag:v,delta_frame_id_length_minus_2:L,additional_frame_id_length_minus_1:U,use_128x128_superblock:g,enable_filter_intra:S,enable_intra_edge_filter:y,enable_interintra_compound:j,enable_masked_compound:X,enable_warped_motion:O,enable_dual_filter:R,enable_order_hint:z,enable_jnt_comp:oe,enable_ref_frame_mvs:A,seq_choose_screen_content_tools:N,seq_force_screen_content_tools:P,seq_choose_integer_mv:H,seq_force_integer_mv:Y,order_hint_bits_minus_1:$,enable_superres:Q,enable_cdef:V,enable_restoration:ee,color_config:D,film_grain_params_present:M}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),t=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:t}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let t=!1;e===1&&(t=!!this.f1());let l=!!this.f1(),p=n.ColorPrimaries.Unspecified,c=n.TransferCharacteristics.Unspecified,a=n.MatrixCoefficients.Unspecified;l&&(p=this.f(8),c=this.f(8),a=this.f(8));let s=!1,b,h,u=0,_=!1;if(t)s=!!this.f1(),b=!0,h=!0;else{if(p===n.ColorPrimaries.Bt709&&c===n.TransferCharacteristics.Srgb&&a===n.MatrixCoefficients.Identity)s=!0,b=!1,h=!1;else{switch(s=!!this.f1(),e){case 0:b=!0,h=!0;break;case 1:b=!1,h=!1;break;default:o==12?(b=!!this.f1(),b?h=!!this.f1():h=!1):(b=!0,h=!1);break}b&&h&&(u=this.f(2))}_=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:t,color_description_present_flag:l,color_primaries:p,transfer_characteristics:c,matrix_coefficients:a,color_range:s,subsampling_x:b,subsampling_y:h,chroma_sample_position:u,separate_uv_delta_q:_}}};function*Ve(n){let e=-1,r=0,i=!1;for(let o=0;o<n.length;o+=1){let t=n[o];if(i){if(t>3)throw new Error("Invalid data");i=!1;continue}if(t===0){r+=1;continue}let l=r;if(r=0,e===-1){if(l>=2&&t===1){e=o+1;continue}throw new Error("Invalid data")}if(!(l<2)){if(t===1){yield n.subarray(e,o-l),e=o+1;continue}if(l>2)throw new Error("Invalid data");switch(t){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield n.subarray(e,n.length)}var be=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#c(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#c(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#c(),i=this.readBytes(e);return this.#p(r),i}};var Pt={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},Ct={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function Cn(n){let e=new be(n);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),t=e.peek(8),l=!!e.next(),p=!!e.next(),c=!!e.next(),a=!!e.next(),s=!!e.next(),b=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let h=e.read(8),u=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let U=e.decodeExponentialGolombNumber();if(U===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let S=[];for(let y=0;y<(U!==3?8:12);y+=1)S[y]=!!e.next(),S[y]&&y<6}}e.decodeExponentialGolombNumber();let _=e.decodeExponentialGolombNumber();if(_===0)e.decodeExponentialGolombNumber();else if(_===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let U=e.decodeExponentialGolombNumber(),g=[];for(let S=0;S<U;S+=1)g[S]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let w=e.decodeExponentialGolombNumber(),E=e.decodeExponentialGolombNumber(),x=e.next();x||e.next(),e.next();let C=!!e.next(),d,m,k,v;C?(d=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),k=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber()):(d=0,m=0,k=0,v=0);let L=!!e.next();return{profile_idc:o,constraint_set:t,constraint_set0_flag:l,constraint_set1_flag:p,constraint_set2_flag:c,constraint_set3_flag:a,constraint_set4_flag:s,constraint_set5_flag:b,level_idc:h,seq_parameter_set_id:u,pic_width_in_mbs_minus1:w,pic_height_in_map_units_minus1:E,frame_mbs_only_flag:x,frame_cropping_flag:C,frame_crop_left_offset:d,frame_crop_right_offset:m,frame_crop_top_offset:k,frame_crop_bottom_offset:v}}function Ln(n){let e,r;for(let i of Ve(n))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function $e(n){let{sequenceParameterSet:e,pictureParameterSet:r}=Ln(n),{profile_idc:i,constraint_set:o,level_idc:t,pic_width_in_mbs_minus1:l,pic_height_in_map_units_minus1:p,frame_mbs_only_flag:c,frame_crop_left_offset:a,frame_crop_right_offset:s,frame_crop_top_offset:b,frame_crop_bottom_offset:h}=Cn(e),u=(l+1)*16,_=(p+1)*(2-c)*16,w=a*2,E=s*2,x=b*2,C=h*2,d=u-w-E,m=_-x-C;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:t,encodedWidth:u,encodedHeight:_,cropLeft:w,cropRight:E,cropTop:x,cropBottom:C,croppedWidth:d,croppedHeight:m}}var Xi={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function An(n){switch(n){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Nn(n){switch(n){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function Dn(n){let e=new be(n);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function In(n){let e=new be(n),r=e.read(4),i=!!e.next(),o=!!e.next(),t=e.read(6),l=e.read(3),p=!!e.next();e.skip(16);let c=Dt(e,!0,l),a=!!e.next(),s=[],b=[],h=[];for(let S=a?0:l;S<=l;S+=1)s[S]=e.decodeExponentialGolombNumber(),b[S]=e.decodeExponentialGolombNumber(),h[S]=e.decodeExponentialGolombNumber();let u=e.read(6),_=e.decodeExponentialGolombNumber(),w=[];for(let S=1;S<=_;S+=1){w[S]=[];for(let y=0;y<=u;y+=1)w[S][y]=!!e.next()}let E=!!e.next(),x,C,d,m,k,v,L,U;if(E){x=e.read(32),C=e.read(32),d=!!e.next(),d&&(m=e.decodeExponentialGolombNumber()),k=e.decodeExponentialGolombNumber(),v=[],L=[!0],U=[];for(let S=0;S<k;S+=1)v[S]=e.decodeExponentialGolombNumber(),S>0&&(L[S]=!!e.next()),U[S]=It(e,L[S],l)}let g=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:t,vps_max_sub_layers_minus1:l,vps_temporal_id_nesting_flag:p,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:a,vps_max_dec_pic_buffering_minus1:s,vps_max_num_reorder_pics:b,vps_max_latency_increase_plus1:h,vps_max_layer_id:u,vps_num_layer_sets_minus1:_,layer_id_included_flag:w,vps_timing_info_present_flag:E,vps_num_units_in_tick:x,vps_time_scale:C,vps_poc_proportional_to_timing_flag:d,vps_num_ticks_poc_diff_one_minus1:m,vps_num_hrd_parameters:k,hrd_layer_set_idx:v,cprms_present_flag:L,hrdParameters:U,vps_extension_flag:g}}function Un(n){let e=new be(n),r=e.read(4),i=e.read(3),o=!!e.next(),t=Dt(e,!0,i),l=e.decodeExponentialGolombNumber(),p=e.decodeExponentialGolombNumber(),c;p===3&&(c=!!e.next());let a=e.decodeExponentialGolombNumber(),s=e.decodeExponentialGolombNumber(),b=!!e.next(),h,u,_,w;b&&(h=e.decodeExponentialGolombNumber(),u=e.decodeExponentialGolombNumber(),_=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber());let E=e.decodeExponentialGolombNumber(),x=e.decodeExponentialGolombNumber(),C=e.decodeExponentialGolombNumber(),d=[],m=[],k=[],v=!!e.next();for(let F=v?0:i;F<=i;F+=1)d[F]=e.decodeExponentialGolombNumber(),m[F]=e.decodeExponentialGolombNumber(),k[F]=e.decodeExponentialGolombNumber();let L=e.decodeExponentialGolombNumber(),U=e.decodeExponentialGolombNumber(),g=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber(),y=e.decodeExponentialGolombNumber(),j=e.decodeExponentialGolombNumber(),X=!!e.next(),O,R;X&&(O=!!e.next(),O&&(R=Bn(e)));let z=!!e.next(),oe=!!e.next(),A=!!e.next(),N,P,H,Y,$;A&&(N=e.read(4),P=e.read(4),H=e.decodeExponentialGolombNumber(),Y=e.decodeExponentialGolombNumber(),$=!!e.next());let Q=e.decodeExponentialGolombNumber(),V=[];for(let F=0;F<Q;F+=1)V[F]=Mn(e,F,Q,V);let ee=!!e.next(),D,M,q;if(ee){D=e.decodeExponentialGolombNumber(),M=[],q=[];for(let F=0;F<D;F+=1)M[F]=e.read(C+4),q[F]=!!e.next()}let le=!!e.next(),ut=!!e.next(),ze=!!e.next(),Xe;ze&&(Xe=Gn(e,i));let Ie=!!e.next(),Ue,Be,Me,f,W;if(Ie&&(Ue=!!e.next(),Be=!!e.next(),Me=!!e.next(),f=!!e.next(),W=e.read(4)),Ue)throw new Error("Not implemented");let K;Be&&(K=Hn(e));let te;if(Me&&(te=Wn(e)),f)throw new Error("Not implemented");let re;if(W){re=[];let F=0;for(;!e.ended;)re[F]=!!e.next(),F+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:t,sps_seq_parameter_set_id:l,chroma_format_idc:p,separate_colour_plane_flag:c,pic_width_in_luma_samples:a,pic_height_in_luma_samples:s,conformance_window_flag:b,conf_win_left_offset:h,conf_win_right_offset:u,conf_win_top_offset:_,conf_win_bottom_offset:w,bit_depth_luma_minus8:E,bit_depth_chroma_minus8:x,log2_max_pic_order_cnt_lsb_minus4:C,sps_sub_layer_ordering_info_present_flag:v,sps_max_dec_pic_buffering_minus1:d,sps_max_num_reorder_pics:m,sps_max_latency_increase_plus1:k,log2_min_luma_coding_block_size_minus3:L,log2_diff_max_min_luma_coding_block_size:U,log2_min_luma_transform_block_size_minus2:g,log2_diff_max_min_luma_transform_block_size:S,max_transform_hierarchy_depth_inter:y,max_transform_hierarchy_depth_intra:j,scaling_list_enabled_flag:X,sps_scaling_list_data_present_flag:O,scalingListData:R,amp_enabled_flag:z,sample_adaptive_offset_enabled_flag:oe,pcm_enabled_flag:A,pcm_sample_bit_depth_luma_minus1:N,pcm_sample_bit_depth_chroma_minus1:P,log2_min_pcm_luma_coding_block_size_minus3:H,log2_diff_max_min_pcm_luma_coding_block_size:Y,pcm_loop_filter_disabled_flag:$,num_short_term_ref_pic_sets:Q,shortTermRefPicSets:V,long_term_ref_pics_present_flag:ee,num_long_term_ref_pics_sps:D,lt_ref_pic_poc_lsb_sps:M,used_by_curr_pic_lt_sps_flag:q,sps_temporal_mvp_enabled_flag:le,strong_intra_smoothing_enabled_flag:ut,vui_parameters_present_flag:ze,vuiParameters:Xe,sps_extension_present_flag:Ie,sps_range_extension_flag:Ue,sps_multilayer_extension_flag:Be,sps_3d_extension_flag:Me,sps_scc_extension_flag:f,sps_extension_4bits:W,spsMultilayerExtension:K,sps3dExtension:te,sps_extension_data_flag:re}}function Lt(n){let e=n.read(2),r=!!n.next(),i=n.read(5),o=n.peekBytes(4),t=[];for(let v=0;v<32;v+=1)t[v]=!!n.next();let l=n.peekBytes(6),p=!!n.next(),c=!!n.next(),a=!!n.next(),s=!!n.next(),b,h,u,_,w,E,x,C,d,m;i===4||t[4]||i===5||t[5]||i===6||t[6]||i===7||t[7]||i===8||t[8]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(b=!!n.next(),h=!!n.next(),u=!!n.next(),_=!!n.next(),w=!!n.next(),E=!!n.next(),x=!!n.next(),C=!!n.next(),d=!!n.next(),i===5||t[5]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(m=!!n.next(),n.skip(33)):n.skip(34)):i===2||t[2]?(n.skip(7),C=!!n.next(),n.skip(35)):n.skip(43);let k;return i===1||t[1]||i===2||t[2]||i===3||t[3]||i===4||t[4]||i===5||t[5]||i===9||t[9]||i===11||t[11]?k=!!n.next():n.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:t,constraintSet:l,progressive_source_flag:p,interlaced_source_flag:c,non_packed_constraint_flag:a,frame_only_constraint_flag:s,max_12bit_constraint_flag:b,max_10bit_constraint_flag:h,max_8bit_constraint_flag:u,max_422chroma_constraint_flag:_,max_420chroma_constraint_flag:w,max_monochrome_constraint_flag:E,intra_constraint_flag:x,one_picture_only_constraint_flag:C,lower_bit_rate_constraint_flag:d,max_14bit_constraint_flag:m,inbld_flag:k}}function Dt(n,e,r){let i;e&&(i=Lt(n));let o=n.read(8),t=[],l=[];for(let a=0;a<r;a+=1)t[a]=!!n.next(),l[a]=!!n.next();if(r>0)for(let a=r;a<8;a+=1)n.read(2);let p=[],c=[];for(let a=0;a<r;a+=1)t[a]&&(p[a]=Lt(n)),l[a]&&(c[a]=n.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:t,sub_layer_level_present_flag:l,subLayerProfileTier:p,sub_layer_level_idc:c}}function Bn(n){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!n.next())n.decodeExponentialGolombNumber();else{let t=8,l=Math.min(64,1<<4+(r<<1));r>1&&(t=n.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let p=0;p<l;p+=1){let c=n.decodeExponentialGolombNumber();t=(t+c+256)%256,e[r][i][p]=t}}}return e}function Mn(n,e,r,i){let o=!1;e!==0&&(o=!!n.next());let t=0,l=!1,p=0,c=[],a=[],s=0,b=0,h=[],u=[],_=[],w=[];if(o){e===r&&(t=n.decodeExponentialGolombNumber()),l=!!n.next(),p=n.decodeExponentialGolombNumber();let E=e-(t+1),x=i[E],C=x.num_negative_pics+x.num_positive_pics;for(let y=0;y<=C;y+=1)c[y]=!!n.next(),c[y]?a[y]=!0:a[y]=!!n.next();let d=(1-2*Number(l))*(p+1),m=[],k=[],v=[],L=[],U=0;for(let y=0;y<x.num_negative_pics;y+=1)U-=x.delta_poc_s0_minus1[y]+1,m[y]=U;U=0;for(let y=0;y<x.num_positive_pics;y+=1)U+=x.delta_poc_s1_minus1[y]+1,k[y]=U;let g=0;if(x.num_positive_pics>0)for(let y=x.num_positive_pics-1;y>=0;y-=1)U=k[y]+d,U<0&&a[x.num_negative_pics+y]&&(v[g]=U,u[g]=c[x.num_negative_pics+y],g+=1);d<0&&a[C]&&(v[g]=d,u[g]=c[C],g+=1);for(let y=0;y<x.num_negative_pics;y+=1)U=m[y]+d,U<0&&a[y]&&(v[g]=U,u[g]=c[y],g+=1);s=g;let S=0;for(g=0;g<s;g+=1){let y=v[g];h[g]=-(y-S-1),S=y}if(g=0,x.num_negative_pics>0)for(let y=x.num_negative_pics-1;y>=0;y-=1)U=m[y]+d,U>0&&a[y]&&(L[g]=U,w[g]=c[y],g+=1);d>0&&a[C]&&(L[g]=d,w[g]=c[C],g+=1);for(let y=0;y<x.num_positive_pics;y+=1)U=k[y]+d,U>0&&a[x.num_negative_pics+y]&&(L[g]=U,w[g]=c[x.num_negative_pics+y],g+=1);for(b=g,S=0,g=0;g<b;g+=1){let y=L[g];_[g]=y-S-1,S=y}}else{s=n.decodeExponentialGolombNumber(),b=n.decodeExponentialGolombNumber();for(let E=0;E<s;E+=1)h[E]=n.decodeExponentialGolombNumber(),u[E]=!!n.next();for(let E=0;E<b;E+=1)_[E]=n.decodeExponentialGolombNumber(),w[E]=!!n.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:t,delta_rps_sign:l,abs_delta_rps_minus1:p,used_by_curr_pic_flag:c,use_delta_flag:a,num_negative_pics:s,num_positive_pics:b,delta_poc_s0_minus1:h,used_by_curr_pic_s0_flag:u,delta_poc_s1_minus1:_,used_by_curr_pic_s1_flag:w}}var Rn={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function Gn(n,e){let r=!!n.next(),i,o,t;r&&(i=n.read(8),i===Rn.Extended&&(o=n.read(16),t=n.read(16)));let l=!!n.next(),p;l&&(p=!!n.next());let c=!!n.next(),a,s,b,h,u,_;c&&(a=n.read(3),s=!!n.next(),b=!!n.next(),b&&(h=n.read(8),u=n.read(8),_=n.read(8)));let w=!!n.next(),E,x;w&&(E=n.decodeExponentialGolombNumber(),x=n.decodeExponentialGolombNumber());let C=!!n.next(),d=!!n.next(),m=!!n.next(),k=!!n.next(),v,L,U,g;k&&(v=n.decodeExponentialGolombNumber(),L=n.decodeExponentialGolombNumber(),U=n.decodeExponentialGolombNumber(),g=n.decodeExponentialGolombNumber());let S=!!n.next(),y,j,X,O,R,z;S&&(y=n.read(32),j=n.read(32),X=!!n.next(),X&&(O=n.decodeExponentialGolombNumber()),R=!!n.next(),R&&(z=It(n,!0,e)));let oe=!!n.next(),A,N,P,H,Y,$,Q,V;return oe&&(A=!!n.next(),N=!!n.next(),P=!!n.next(),H=n.decodeExponentialGolombNumber(),Y=n.decodeExponentialGolombNumber(),$=n.decodeExponentialGolombNumber(),Q=n.decodeExponentialGolombNumber(),V=n.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:t,overscan_info_present_flag:l,overscan_appropriate_flag:p,video_signal_type_present_flag:c,video_format:a,video_full_range_flag:s,colour_description_present_flag:b,colour_primaries:h,transfer_characteristics:u,matrix_coeffs:_,chroma_loc_info_present_flag:w,chroma_sample_loc_type_top_field:E,chroma_sample_loc_type_bottom_field:x,neutral_chroma_indication_flag:C,field_seq_flag:d,frame_field_info_present_flag:m,default_display_window_flag:k,def_disp_win_left_offset:v,def_disp_win_right_offset:L,def_disp_win_top_offset:U,def_disp_win_bottom_offset:g,vui_timing_info_present_flag:S,vui_num_units_in_tick:y,vui_time_scale:j,vui_poc_proportional_to_timing_flag:X,vui_num_ticks_poc_diff_one_minus1:O,vui_hrd_parameters_present_flag:R,vui_hrd_parameters:z,bitstream_restriction_flag:oe,tiles_fixed_structure_flag:A,motion_vectors_over_pic_boundaries_flag:N,restricted_ref_pic_lists_flag:P,min_spatial_segmentation_idc:H,max_bytes_per_pic_denom:Y,max_bits_per_min_cu_denom:$,log2_max_mv_length_horizontal:Q,log2_max_mv_length_vertical:V}}function It(n,e,r){let i,o,t,l,p,c,a,s,b,h,u,_,w;e&&(i=!!n.next(),o=!!n.next(),(i||o)&&(t=!!n.next(),t&&(l=n.read(8),p=n.read(5),c=!!n.next(),a=n.read(5)),s=n.read(4),b=n.read(4),t&&(h=n.read(4)),u=n.read(5),_=n.read(5),w=n.read(5)));let E=[],x=[],C=[],d=[],m=[],k=[],v=[];for(let L=0;L<=r;L+=1)E[L]=!!n.next(),E[L]||(x[L]=!!n.next()),x[L]?C[L]=n.decodeExponentialGolombNumber():d[L]=!!n.next(),d[L]||(m[L]=n.decodeExponentialGolombNumber()),i&&(k[L]=At(n,L,Nt(m[L]))),o&&(v[L]=At(n,L,Nt(m[L])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:t,tick_divisor_minus2:l,du_cpb_removal_delay_increment_length_minus1:p,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:a,bit_rate_scale:s,cpb_size_scale:b,cpb_size_du_scale:h,initial_cpb_removal_delay_length_minus1:u,au_cpb_removal_delay_length_minus1:_,dpb_output_delay_length_minus1:w,fixed_pic_rate_general_flag:E,fixed_pic_rate_within_cvs_flag:x,elemental_duration_in_tc_minus1:C,low_delay_hrd_flag:d,cpb_cnt_minus1:m,nalHrdParameters:k,vclHrdParameters:v}}function At(n,e,r){let i=[],o=[],t=[],l=[],p=[];for(let c=0;c<r;c+=1)i[c]=n.decodeExponentialGolombNumber(),o[c]=n.decodeExponentialGolombNumber(),e>0&&(p[c]=!!n.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:t,bit_rate_du_value_minus1:l,cbr_flag:p}}function Nt(n){return n+1}function Fn(n){let e,r,i,o=0;for(let t of Ve(n)){let l=Dn(t),p={...l,data:t,rbsp:t.subarray(2)};switch(l.nal_unit_type){case 32:e=p;break;case 33:r=p;break;case 34:i=p;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function Hn(n){return{inter_view_mv_vert_constraint_flag:!!n.next()}}function Wn(n){let e=[],r=[];e[0]=!!n.next(),r[0]=!!n.next();let i=n.decodeExponentialGolombNumber(),o=!!n.next(),t=!!n.next(),l=!!n.next(),p=!!n.next();e[1]=!!n.next(),r[1]=!!n.next();let c=!!n.next(),a=n.decodeExponentialGolombNumber(),s=!!n.next(),b=!!n.next(),h=!!n.next(),u=!!n.next(),_=!!n.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:t,vsp_mc_enabled_flag:l,dbbp_enabled_flag:p,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:a,intra_contour_enabled_flag:s,intra_dc_only_wedge_enabled_flag:b,cqt_cu_part_pred_enabled_flag:h,inter_dc_only_enabled_flag:u,skip_intra_enabled_flag:_}}function Ut(n){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=Fn(n),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:t,profile_idc:l,profileCompatibilitySet:p,constraintSet:c},general_level_idc:a}}=In(e.rbsp),{chroma_format_idc:s,pic_width_in_luma_samples:b,pic_height_in_luma_samples:h,conf_win_left_offset:u=0,conf_win_right_offset:_=0,conf_win_top_offset:w=0,conf_win_bottom_offset:E=0}=Un(r.rbsp),x=An(s),C=Nn(s),d=b-x*(u+_),m=h-C*(w+E);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:l,generalProfileCompatibilitySet:p,generalTierFlag:t,generalLevelIndex:a,generalConstraintSet:c,encodedWidth:b,encodedHeight:h,cropLeft:u,cropRight:_,cropTop:w,cropBottom:E,croppedWidth:d,croppedHeight:m}}function ft(n){return n.toString(16).toUpperCase()}function Ke(n){return n.toString(16).toUpperCase().padStart(2,"0")}function Te(n){return n.toString(10).padStart(2,"0")}var Qe=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new ye(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[t=0],max_frame_width_minus_1:l,max_frame_height_minus_1:p,color_config:{BitDepth:c,mono_chrome:a,subsampling_x:s,subsampling_y:b,chroma_sample_position:h,color_description_present_flag:u}}=i,_,w,E,x;u?{color_primaries:_,transfer_characteristics:w,matrix_coefficients:E,color_range:x}=i.color_config:(_=ye.ColorPrimaries.Bt709,w=ye.TransferCharacteristics.Bt709,E=ye.MatrixCoefficients.Bt709,x=!1);let C=l+1,d=p+1;this.#t(C,d);let m=["av01",o.toString(16),Te(t)+(i.seq_tier[0]?"H":"M"),Te(c),a?"1":"0",(s?"1":"0")+(b?"1":"0")+h.toString(),Te(_),Te(w),Te(E),x?"1":"0"].join(".");this.#n={codec:m,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var ke=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var Je=class extends ke{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:t,croppedHeight:l}=$e(e);return this.#e(t,l),{codec:"avc1."+Ke(r)+Ke(i)+Ke(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Ze=class extends ke{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:t,generalLevelIndex:l,generalConstraintSet:p,croppedWidth:c,croppedHeight:a}=Ut(e);return this.#e(c,a),{codec:["hev1",["","A","B","C"][r]+i.toString(),ft(kt(o,0)),(t?"H":"L")+l.toString(),...Array.from(p,ft)].join("."),codedWidth:c,codedHeight:a,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var et=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var Pe=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var Bt=Symbol("undefined"),Ce=class extends Pe{#e=Bt;addEventListener(e){return this.#e!==Bt&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var tt=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var nt=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(t=>{t?i(t):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var Mt=new tt(()=>new nt,4),Re=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#c=0;get framesSkipped(){return this.#c}#p=new Ce;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#d;#f;#_=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#d&&(this.#d.close(),this.#c+=1),this.#d=o;return}this.#y(o)},error:o=>{this.#v(o)}}),this.#e){case Ee.H264:this.#n=new Je(this.#u,this.#h,this.#i);break;case Ee.H265:this.#n=new Ze(this.#u,this.#h,this.#i);break;case Ee.AV1:this.#n=new Qe(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new qe({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#x()}#v(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#y(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#d){let r=this.#d;this.#d=void 0,await this.#y(r)}this.#m=!1}catch(r){this.#v(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#x=()=>{this.#s>0&&(this.#a+=1,this.#c+=this.#s-1,this.#s=0),this.#_=requestAnimationFrame(this.#x)};async snapshot(){let e=this.#f;if(!e)return;let r=await Mt.borrow(),i=await r.capture(e);return Mt.return(r),i}dispose(){cancelAnimationFrame(this.#_),this.#u.state!=="closed"&&this.#u.close(),this.#d?.close(),this.#f?.close()}};var Le=_e(Ft(),1),nn=_e(Jt(),1);var zn={},Ge,Zt=!1,ht=[],rt=0,mt=new Map;function On(n,e){return mt.set(n,e),{dispose(){mt.delete(n)}}}var ot=class extends et{streamId;#e=new Pe;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(On(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){Ge.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),Ge.postMessage({type:"release",renderStateId:this.streamId})}};function en(){if(Ge||(Ge=new Worker(new URL("./worker.js",zn.url),{type:"module"}),Ge.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":Zt=!0;for(let r of ht)r.resolve(new ot(rt)),rt+=1;ht.length=0;break;case"pictureReady":mt.get(e.renderStateId)?.(e);break}})),!Zt){let e=new ve;return ht.push(e),e.promise}let n=new ot(rt);return rt+=1,Promise.resolve(n)}var Xn=()=>{};function Ae(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var tn=class{static capabilities={h264:{maxProfile:Pt.Baseline,maxLevel:Ct.Level4}};#e;get renderer(){return this.#e}#t=new Ce;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=Ae(),this.#l=new qe({write:async r=>{switch(r.type){case"configuration":await this.#c(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#c(e){if(this.dispose(),this.#a=new ve,!this.#s){let _=Ae(),w={failIfMajorPerformanceCaveat:!0},E=_.getContext("webgl2",w)||_.getContext("webgl",w);this.#s=nn.default.attach(this.#e,{webGL:!!E})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:t,cropLeft:l,cropTop:p}=$e(e);this.#i=o,this.#n=t,this.#t.fire({width:o,height:t});let c=r/2,a=i/2,s=Le.default.format({width:r,height:i,chromaWidth:c,chromaHeight:a,cropLeft:l,cropTop:p,cropWidth:o,cropHeight:t,displayWidth:o,displayHeight:t}),b=await en();this.#a.resolve(b);let h=r*i,u=h+c*a;b.onPictureReady(({data:_})=>{this.#o+=1;let w=new Uint8Array(_),E=Le.default.frame(s,Le.default.lumaPlane(s,w,r,0),Le.default.chromaPlane(s,w,c,h),Le.default.chromaPlane(s,w,c,u));this.#s.drawFrame(E)}),b.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Xn),this.#a=void 0}};var Ne=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=Ae()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var st=class extends Ne{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var jn=Promise.resolve();function rn(n,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return n.getContext("webgl2",r)||n.getContext("webgl",r)}var Fe=class n extends Ne{static vertexShaderSource=`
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
`;static get isSupported(){let e=Ae();return!!rn(e)}#e;constructor(e,r){super(e);let i=rn(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,n.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let t=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(t,n.fragmentShaderSource),i.compileShader(t),!i.getShaderParameter(t,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(t));let l=i.createProgram();if(i.attachShader(l,o),i.attachShader(l,t),i.linkProgram(l),!i.getProgramParameter(l,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(l));i.useProgram(l);let p=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,p),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let c=i.getAttribLocation(l,"xy");i.vertexAttribPointer(c,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(c);let a=i.createTexture();i.bindTexture(i.TEXTURE_2D,a),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),jn}};var Yn=4,qn=1e3,Vn=4e3,$n=8e3;function Kn(n){return n===2?"image/jpeg":n===3?"image/webp":"image/png"}function on(n){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,onRequestKeyframe:t,onSoftReconnect:l,onRetryScreen:p,onFpsChange:c,state:a,activeDisplayId:s,activeScreenTransport:b,scrcpyAvailable:h=!0,scrcpyServerPath:u,scrcpyAvailableReason:_,screenError:w,statusDetail:E}=n,x=(0,I.useRef)(null),C=(0,I.useRef)(null),d=(0,I.useRef)(null),m=(0,I.useRef)(null),k=(0,I.useRef)(null),v=(0,I.useRef)({width:1080,height:2400}),L=(0,I.useRef)(null),U=(0,I.useRef)(0),g=(0,I.useRef)(0),S=(0,I.useRef)({count:0,lastMark:performance.now()}),y=(0,I.useRef)(null),j=(0,I.useRef)(!1),[X,O]=(0,I.useState)(!1),[R,z]=(0,I.useState)(null),[oe,A]=(0,I.useState)(!1),[N,P]=(0,I.useState)(!1),[H,Y]=(0,I.useState)(!1),[$,Q]=(0,I.useState)({width:1080,height:2400}),V=X||R!==null,ee=(0,I.useCallback)(()=>{k.current&&(URL.revokeObjectURL(k.current),k.current=null),z(null)},[]),D=(0,I.useCallback)(()=>{let f=d.current;if(d.current=null,!!f){try{f.disposeSizeListener?.()}catch{}try{f.writer.releaseLock()}catch{}try{f.decoder.dispose()}catch{}}},[]),M=(0,I.useCallback)(()=>{let f=C.current;if(!f||!Re.isSupported)return null;try{let W=Fe.isSupported?new Fe(f,!1):new st(f),K=new Re({codec:Ee.H264,renderer:W}),te=K.sizeChanged(({width:ie,height:fe})=>{ie>0&&fe>0&&(v.current={width:ie,height:fe},Q(he=>he.width===ie&&he.height===fe?he:{width:ie,height:fe}))}),re=K.writable.getWriter(),F={decoder:K,writer:re,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof te=="function"?te:void 0};return d.current=F,F}catch{return null}},[]),q=(0,I.useCallback)(()=>{if(!j.current){j.current=!0;try{D();let f=M(),W=m.current;f&&W&&W.byteLength>0&&(f.configured=!0,f.waitingForKeyframe=!0,f.writer.write({type:"configuration",data:W.slice()}).catch(()=>{D()})),t()}finally{j.current=!1}}},[M,D,t]);(0,I.useEffect)(()=>{let f=e(W=>{if(W.byteLength===0)return;let K=performance.now(),te=new DataView(W),re=te.getUint8(0);if(W.byteLength===1&&re===Yn){g.current=K;return}if(W.byteLength<=14)return;g.current=K;let F=te.getUint32(1,!1),ie=te.getUint32(5,!1),fe=te.getUint8(13),he=new Uint8Array(W,14);if(re===1){let me=v.current,ne=F>0&&ie>0&&(F!==me.width||ie!==me.height);F>0&&ie>0&&(v.current={width:F,height:ie},Q({width:F,height:ie}));let ce=m.current,de=he.slice(),fn=!ce||ce.byteLength!==de.byteLength||ce.some((hn,mn)=>hn!==de[mn]);m.current=de,(ne||fn||!d.current)&&(D(),M());let je=d.current;if(!je)return;je.configured=!0,je.waitingForKeyframe=!0,ee(),A(!1),O(!0),je.writer.write({type:"configuration",data:de}).catch(()=>{q()});return}if(re===3){F>0&&ie>0&&(v.current={width:F,height:ie},Q({width:F,height:ie}));let me=Kn(fe),ne=new Blob([he.slice()],{type:me}),ce=URL.createObjectURL(ne);if(k.current&&URL.revokeObjectURL(k.current),k.current=ce,z(ce),A(!1),O(!1),S.current.count+=1,K-S.current.lastMark>=1e3){let de=Math.max(1,Math.round(S.current.count*1e3/(K-S.current.lastMark)));c?.(de),S.current={count:0,lastMark:K}}return}if(re===2){let me=(fe&1)!==0,ne=d.current;if(!ne){if(ne=M(),!ne)return;if(m.current)ne.configured=!0,ne.waitingForKeyframe=!0,ne.writer.write({type:"configuration",data:m.current.slice()}).catch(()=>{q()});else{t();return}}if(!ne.configured)if(m.current)ne.configured=!0,ne.waitingForKeyframe=!0,ne.writer.write({type:"configuration",data:m.current.slice()}).catch(()=>{q()});else{t();return}if(ne.waitingForKeyframe){if(!me)return;ne.waitingForKeyframe=!1}O(!0),A(!1),k.current&&ee();let ce=BigInt(Math.round(K))*1000n;if(ne.writer.write({type:"data",keyframe:me,pts:ce,data:he.slice()}).catch(()=>{q()}),S.current.count+=1,K-S.current.lastMark>=1e3){let de=Math.round(S.current.count*1e3/(K-S.current.lastMark));c?.(de),S.current={count:0,lastMark:K}}}});return()=>{f(),D(),ee(),y.current!==null&&window.clearTimeout(y.current)}},[ee,M,D,c,t,q,e]),(0,I.useEffect)(()=>{if(a!=="ready"||V){A(!1);return}let f=window.setTimeout(()=>{A(!0)},$n);return()=>window.clearTimeout(f)},[V,a]),(0,I.useEffect)(()=>{if(a!=="ready"){c?.(0),(a==="unpaired"||a==="revoked")&&(D(),ee(),m.current=null,O(!1));return}g.current=performance.now();let f=window.setInterval(()=>{performance.now()-g.current>=Vn&&(g.current=performance.now(),c?.(0),t(),l?.())},qn);return()=>window.clearInterval(f)},[ee,D,c,t,l,a]),(0,I.useEffect)(()=>{r==="view-only"&&(L.current=null)},[r]);let le=(f,W)=>{let K=x.current;if(!K)return null;let te=K.getBoundingClientRect(),{width:re,height:F}=v.current;if(te.width<=0||te.height<=0||re<=0||F<=0)return null;let ie=Math.min(te.width/re,te.height/F),fe=re*ie,he=F*ie,me=te.left+(te.width-fe)/2,ne=te.top+(te.height-he)/2,ce=Math.max(0,Math.min(re-1,Math.round((f-me)/ie))),de=Math.max(0,Math.min(F-1,Math.round((W-ne)/ie)));return{x:ce,y:de,width:re,height:F}},ut=()=>{P(!0),y.current!==null&&window.clearTimeout(y.current),y.current=window.setTimeout(()=>P(!1),2200)},ze=f=>{if(!V)return;if(x.current?.focus(),f.button===2){r==="takeover"&&(f.preventDefault(),i({type:"key",keyCode:4}));return}if(f.button!==0)return;if(r!=="takeover"){ut();return}let W=le(f.clientX,f.clientY);W&&(f.currentTarget.setPointerCapture(f.pointerId),L.current=f.pointerId,i({type:"touch-down",pointerId:f.pointerId,...W}))},Xe=f=>{if(r!=="takeover"||L.current!==f.pointerId)return;let W=performance.now();if(W-U.current<14)return;U.current=W;let K=le(f.clientX,f.clientY);K&&i({type:"touch-move",pointerId:f.pointerId,...K})},Ie=f=>{if(L.current!==f.pointerId)return;if(L.current=null,f.currentTarget.hasPointerCapture(f.pointerId))try{f.currentTarget.releasePointerCapture(f.pointerId)}catch{}if(r!=="takeover")return;let W=le(f.clientX,f.clientY);W&&i({type:"touch-up",pointerId:f.pointerId,...W})},Ue=f=>{if(!V||r!=="takeover")return;let W=le(f.clientX,f.clientY);W&&(f.preventDefault(),i({type:"scroll",...W,deltaX:Math.max(-1,Math.min(1,-f.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-f.deltaY/120))}))},Be=f=>{!V||r!=="takeover"||f.ctrlKey&&f.shiftKey&&f.key.toLowerCase()==="t"||f.nativeEvent.isComposing||(f.key==="Backspace"?(f.preventDefault(),i({type:"key",keyCode:67})):f.key==="Enter"?(f.preventDefault(),i({type:"key",keyCode:66})):f.key==="Escape"?(f.preventDefault(),i({type:"key",keyCode:4})):f.key==="ArrowUp"?(f.preventDefault(),i({type:"key",keyCode:19})):f.key==="ArrowDown"?(f.preventDefault(),i({type:"key",keyCode:20})):f.key==="ArrowLeft"?(f.preventDefault(),i({type:"key",keyCode:21})):f.key==="ArrowRight"?(f.preventDefault(),i({type:"key",keyCode:22})):f.key.length===1&&!f.ctrlKey&&!f.metaKey&&!f.altKey&&(f.preventDefault(),i({type:"text",text:f.key})))},Me=f=>{if(!V||r!=="takeover")return;let W=f.clipboardData.getData("text");W&&(f.preventDefault(),i({type:"clipboard-set",text:W,paste:!0}))};return I.default.createElement("div",{ref:x,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":$.width,"data-video-height":$.height,style:{cursor:V&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:f=>{r==="takeover"&&f.preventDefault()},onPointerDown:ze,onPointerMove:Xe,onPointerUp:Ie,onPointerCancel:Ie,onWheel:Ue,onKeyDown:Be,onPaste:Me},I.default.createElement("canvas",{ref:C,"data-testid":"dshgb-screen-canvas",style:{display:X?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),R&&!X&&I.default.createElement("img",{src:R,alt:"\u624B\u673A\u753B\u9762\uFF08\u964D\u7EA7\u9759\u5E27\uFF09",draggable:!1,"data-testid":"dshgb-screen-snapshot",style:{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),R&&!X&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",left:10,right:40,padding:"6px 10px",gap:8,justifyContent:"space-between"},onClick:f=>f.stopPropagation()},I.default.createElement("span",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u964D\u7EA7\u9759\u5E27\u6A21\u5F0F",w?` \xB7 ${w}`:""),p&&I.default.createElement("button",{type:"button",className:"dshgb-btn-outline",style:{height:22,padding:"0 8px",fontSize:11,flexShrink:0},onClick:()=>p()},"\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F")),!V&&I.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},a==="ready"&&(!h||w||oe)?I.default.createElement(I.default.Fragment,null,I.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-state-error-primary, #ec1313)"}},h?"\u6295\u5C4F\u89C6\u9891\u6D41\u542F\u52A8\u5F02\u5E38":"\u7F3A\u5C11\u786C\u4EF6\u6295\u5C4F\u7EC4\u4EF6 (scrcpy-server.jar)"),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)",wordBreak:"break-word"}},w||_||"8 \u79D2\u5185\u672A\u6536\u5230\u624B\u673A H.264 \u89C6\u9891\u5E27\uFF0C\u8BF7\u68C0\u67E5 ADB \u8FDE\u63A5\u6216\u91CD\u8BD5\u3002"),!h&&u&&I.default.createElement("div",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)",wordBreak:"break-all"}},"\u9884\u671F\u8DEF\u5F84\uFF1A",u),p&&I.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{marginTop:4,height:28,padding:"0 12px",fontSize:12},onClick:f=>{f.stopPropagation(),A(!1),p()}},"\u91CD\u8BD5\u6295\u5C4F")):I.default.createElement(I.default.Fragment,null,I.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},a==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),I.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},E||(b==="adb-snapshot"?"\u6B63\u5728\u83B7\u53D6 ADB \u964D\u7EA7\u9759\u5E27":s===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${s}`)))),V&&I.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:f=>{f.stopPropagation(),Y(W=>!W)}},"?"),H&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:f=>f.stopPropagation()},I.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},I.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),I.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>Y(!1)},"\u5173\u95ED")),I.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",I.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),N&&r==="view-only"&&V&&I.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},I.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&I.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:f=>{f.stopPropagation(),P(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var J=we("react"),at="/dsh-go-bridge/api",Qn="/dsh-go-bridge/ws";async function sn(n){let e=await fetch(`${at}${n}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function ue(n,e={}){let r=await fetch(`${at}${n}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var se=null,We=!1,Z=null,De=null,xe=0,gt=new Set,bt=new Set,_t=new Set;function He(){for(let n of gt)n()}function ae(n){se=n,He()}function vt(){if(typeof window>"u"||xe<=0||Z&&(Z.readyState===WebSocket.OPEN||Z.readyState===WebSocket.CONNECTING))return;let n=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${n}//${location.host}${Qn}`);e.binaryType="arraybuffer",Z=e,e.onopen=()=>{We=!0,He()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of bt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)se=i.state,He();else if(i.type==="control-rejected"&&i.message)for(let o of _t)o(i.message)}catch{}},e.onclose=()=>{Z===e&&(Z=null),We=!1,He(),xe>0&&De===null&&(De=window.setTimeout(()=>{De=null,vt()},1200))},e.onerror=()=>{e.close()}}function Jn(){if(Z){try{Z.close()}catch{}Z=null}vt()}function Zn(){return xe+=1,xe===1&&(sn("/state").then(n=>{se=n,He()}).catch(()=>{}),vt()),()=>{xe=Math.max(0,xe-1),xe===0&&(De!==null&&(window.clearTimeout(De),De=null),Z?.close(),Z=null,We=!1)}}function ei(n){return bt.add(n),()=>{bt.delete(n)}}function lt(n={}){let[e,r]=(0,J.useState)(se),[i,o]=(0,J.useState)(We),{onControlRejected:t}=n;(0,J.useEffect)(()=>{let d=()=>{r(se),o(We)};gt.add(d),d();let m=Zn();return()=>{gt.delete(d),m()}},[]),(0,J.useEffect)(()=>{if(t)return _t.add(t),()=>{_t.delete(t)}},[t]);let l=(0,J.useCallback)(async()=>{let d=await sn("/state");return ae(d),d},[]),p=(0,J.useCallback)(async()=>{let d=await ue("/reconnect");return ae(d),d},[]),c=(0,J.useCallback)(async()=>{let d=await ue("/screen/retry");return ae(d),d},[]),a=(0,J.useCallback)(async(d="other")=>ue("/phone-run-end",{completion:d}),[]),s=(0,J.useCallback)(async(d,m=!0)=>{let k=await ue("/pair/usb",{...d?{serial:d}:{},enableWireless:m});return ae(k),k},[]),b=(0,J.useCallback)(async(d,m)=>{let k=await ue("/pair/wireless",{pairAddress:d.trim(),pairingCode:m.trim()});return ae(k),k},[]),h=(0,J.useCallback)(async(d={})=>{let m=await ue("/unpair",{revokeOnPhone:d.revokeOnPhone??!0,...d.bridgeInstanceId?{bridgeInstanceId:d.bridgeInstanceId}:{}});return ae(m),m},[]),u=(0,J.useCallback)(d=>{Z&&Z.readyState===WebSocket.OPEN&&Z.send(JSON.stringify({type:"control",command:d}))},[]),_=(0,J.useCallback)(()=>{Z&&Z.readyState===WebSocket.OPEN&&Z.send(JSON.stringify({type:"request-keyframe"}))},[]),w=(0,J.useCallback)(async d=>{se&&ae({...se,controlMode:d,handoffAlert:d==="takeover"?null:se.handoffAlert}),Z&&Z.readyState===WebSocket.OPEN?Z.send(JSON.stringify({type:"set-control-mode",mode:d})):await ue("/control-mode",{mode:d})},[]),E=(0,J.useCallback)(async d=>{let m=await ue("/tool-scope",{scope:d});m.state?ae(m.state):se&&ae({...se,toolScope:d})},[]),x=(0,J.useCallback)(async d=>{let m=await ue("/quality",{preset:d});m.state&&ae(m.state)},[]),C=(0,J.useCallback)(async d=>{await ue("/display",{displayId:d}),se&&ae({...se,activeDisplayId:d,displayFallbackAlert:null})},[]);return{state:e,wsConnected:i,registerFrameHandler:ei,refreshState:l,reconnect:p,retryScreen:c,endPhoneRun:a,pairUsb:s,pairWireless:b,unpair:h,sendControl:u,requestKeyframe:_,softReconnectWs:Jn,switchControlMode:w,setToolScope:E,setQualityPreset:x,setActiveDisplay:C}}var ti=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}];function ni({size:n=14}){return T.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},T.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),T.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function ii({size:n=13}){return T.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},T.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function an(){return T.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},T.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function ln(n){let[e,r]=(0,T.useState)(null),i=(0,T.useRef)(null),o=(0,T.useCallback)(D=>{r(D),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:t,registerFrameHandler:l,reconnect:p,retryScreen:c,endPhoneRun:a,pairUsb:s,pairWireless:b,unpair:h,sendControl:u,requestKeyframe:_,softReconnectWs:w,switchControlMode:E,setToolScope:x,setQualityPreset:C,setActiveDisplay:d}=lt({onControlRejected:o}),[m,k]=(0,T.useState)(!1),[v,L]=(0,T.useState)(!1),[U,g]=(0,T.useState)(0),[S,y]=(0,T.useState)(!0),j=(0,T.useRef)(null),X=(0,T.useRef)(null),O=(0,T.useRef)(0);(0,T.useEffect)(()=>(Se(),()=>{i.current!==null&&window.clearTimeout(i.current)}),[]),(0,T.useEffect)(()=>{let D=t?.displayFallbackAlert;D&&D.at>O.current&&(O.current=D.at,o(D.reason))},[t?.displayFallbackAlert,o]);let R=t?.state??"unpaired",z=t?.controlMode??"view-only",oe=t?.toolScope??"phone-only",A=t?.qualityPreset??"balanced",N=t?.activeDisplayId??0;(0,T.useEffect)(()=>{let D=M=>{M.ctrlKey&&M.shiftKey&&M.key.toLowerCase()==="t"?(M.preventDefault(),E(z==="takeover"?"view-only":"takeover").catch(le=>{o(le instanceof Error?le.message:String(le))})):M.key==="Escape"&&k(!1)};return window.addEventListener("keydown",D),()=>window.removeEventListener("keydown",D)},[z,E,o]),(0,T.useEffect)(()=>{if(!m)return;let D=M=>{let q=M.target;j.current?.contains(q)||X.current?.contains(q)||k(!1)};return document.addEventListener("mousedown",D),()=>document.removeEventListener("mousedown",D)},[m]);let P=(0,T.useCallback)(async D=>{L(!0);try{await D()}catch(M){o(M instanceof Error?M.message:String(M))}finally{L(!1)}},[o]),H=t?.health?.deviceName||t?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",$=(t?.displays??[]).find(D=>D.id!==0&&D.isDshBackground),Q=R==="ready"?`${U>0?U:t?.qualityProfile?.maxFps??30}fps${t?.rttMs!==null&&t?.rttMs!==void 0?` \xB7 ${t.rttMs}ms`:""}`:R==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":R==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",V=R==="ready"?"ready":R==="connecting"?"connecting":"idle",ee=(0,T.useCallback)(()=>{let D=`${at}/screenshot.png?displayId=${N}&t=${Date.now()}`,M=document.createElement("a");M.href=D,M.download=`phone-screen-${Date.now()}.png`,M.target="_blank",M.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[N,o]);return T.default.createElement("div",{className:"dshgb-panel"},T.default.createElement("div",{className:"dshgb-topbar"},T.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},T.default.createElement("button",{ref:X,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":m,onClick:()=>k(D=>!D),style:{minWidth:0,maxWidth:"58%"}},T.default.createElement(ni,{size:14}),T.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},H)),T.default.createElement("span",{className:`dshgb-status-pill ${V}`},Q)),T.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,flexShrink:0}},R==="ready"&&T.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:A,disabled:v,onChange:D=>{let M=D.target.value;P(()=>C(M))}},ti.map(D=>T.default.createElement("option",{key:D.id,value:D.id},D.label))),T.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${z==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:R!=="ready",onClick:()=>{E(z==="takeover"?"view-only":"takeover").catch(M=>{o(M instanceof Error?M.message:String(M))})}},T.default.createElement(ii,{size:13}),T.default.createElement("span",null,z==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),m&&T.default.createElement("div",{ref:j,className:"dshgb-popover",role:"menu"},T.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),T.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{P(()=>x("phone-only")),k(!1)}},T.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),oe==="phone-only"&&T.default.createElement(an,null)),T.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{P(()=>x("collaborate")),k(!1)}},T.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),oe==="collaborate"&&T.default.createElement(an,null)),T.default.createElement("div",{className:"dshgb-menu-divider"}),T.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:v,onClick:()=>{P(async()=>{await c(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F")}),k(!1)}},T.default.createElement("span",null,"\u91CD\u8BD5\u6295\u5C4F\u6D41")),R==="ready"&&T.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:v,onClick:()=>{P(async()=>{await a("other"),o("\u5DF2\u901A\u77E5\u624B\u673A\u7AEF\u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761")}),k(!1)}},T.default.createElement("span",null,"\u5173\u95ED\u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761")),T.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:v,onClick:()=>{P(async()=>{await p(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),k(!1)}},T.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),R!=="unpaired"&&T.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:v,onClick:()=>{P(async()=>{await h({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),k(!1)}},T.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),T.default.createElement("div",{className:"dshgb-stage-wrap"},R==="unpaired"||R==="revoked"?T.default.createElement(Tt,{state:R,devices:t?.devices??[],errorMessage:t?.errorMessage??null,statusDetail:t?.statusDetail??null,scrcpyAvailable:t?.scrcpyAvailable??!0,busy:v,onPairUsb:async(D,M)=>{await P(async()=>{await s(D,M)})},onPairWireless:async(D,M)=>{await P(async()=>{await b(D,M)})},onRefresh:async()=>{await P(async()=>{await p()})}}):T.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},T.default.createElement(on,{registerFrameHandler:l,controlMode:z,onSendControl:u,onRequestTakeover:()=>void E("takeover"),onRequestKeyframe:_,onSoftReconnect:w,onRetryScreen:()=>{P(async()=>{await c()})},onFpsChange:g,state:R,activeDisplayId:N,activeScreenTransport:t?.activeScreenTransport??null,scrcpyAvailable:t?.scrcpyAvailable??!0,scrcpyServerPath:t?.scrcpyServerPath,scrcpyAvailableReason:t?.scrcpyAvailableReason??null,screenError:t?.screenError??null,statusDetail:t?.statusDetail??null}),$&&T.default.createElement("div",{className:"dshgb-display-capsule"},T.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${N===0?"active":""}`,onClick:()=>void P(()=>d(0))},"\u4E3B\u5C4F"),T.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${N===$.id?"active":""}`,onClick:()=>void P(()=>d($.id))},"AI \u540E\u53F0\u5C4F"))),t?.handoffAlert&&T.default.createElement("div",{className:"dshgb-stage-overlay"},T.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",t.handoffAlert.reason?` \xB7 ${t.handoffAlert.reason}`:""),T.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void E("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!t?.handoffAlert&&e&&T.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},T.default.createElement("span",null,e))),R==="ready"&&T.default.createElement("div",{className:"dshgb-bottombar"},T.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(z!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}u({type:"key",keyCode:4})}},"\u8FD4\u56DE"),T.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(z!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}u({type:"key",keyCode:3})}},"\u4E3B\u9875"),T.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(z!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}u({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),T.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(z!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let D=!S;y(D),u({type:"screen-power",on:D})}},S?"\u606F\u5C4F":"\u5524\u9192"),T.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:ee},"\u622A\u56FE")))}var B=_e(we("react"),1);var ri={unpaired:"\u672A\u914D\u5BF9",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function cn(){let{state:n,reconnect:e,retryScreen:r,pairUsb:i,pairWireless:o,unpair:t,setToolScope:l,setQualityPreset:p}=lt(),[c,a]=(0,B.useState)(""),[s,b]=(0,B.useState)(""),[h,u]=(0,B.useState)(!1),[_,w]=(0,B.useState)(!1),[E,x]=(0,B.useState)(null);(0,B.useEffect)(()=>{Se()},[]);let C=async v=>{w(!0),x(null);try{await v()}catch(L){x({kind:"error",text:L instanceof Error?L.message:String(L)})}finally{w(!1)}},d=n?.toolScope??"phone-only",m=n?.qualityPreset??"balanced",k=n?.pairedDevices??[];return B.default.createElement("div",{className:"dshgb-settings"},E&&B.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:E.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},B.default.createElement("span",null,E.text)),B.default.createElement("section",{className:"dshgb-settings-section"},B.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),B.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),B.default.createElement("div",{className:"dshgb-row-card"},B.default.createElement("div",null,B.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",ri[n?.state??"unpaired"]??n?.state),B.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},n?.health?.deviceName?`${n.health.deviceName} \xB7 ${n.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${n.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:n?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),B.default.createElement("div",{style:{display:"flex",gap:6}},B.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:_,onClick:()=>void C(async()=>{await i(void 0,!0),x({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),B.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:_,onClick:()=>void C(async()=>{await e(),x({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),B.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:v=>{v.preventDefault(),!(!c.trim()||!s.trim()||_)&&C(async()=>{await o(c,s),a(""),b(""),x({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},B.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:c,onChange:v=>a(v.target.value)}),B.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:s,onChange:v=>b(v.target.value)}),B.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:_||!c.trim()||!s.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),B.default.createElement("section",{className:"dshgb-settings-section"},B.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),B.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(v=>B.default.createElement("button",{key:v.id,type:"button",role:"radio","aria-checked":m===v.id,className:`dshgb-segmented-btn ${m===v.id?"active":""}`,disabled:_,onClick:()=>void C(async()=>{await p(v.id),x({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${v.label}\u300D`})})},v.label)))),B.default.createElement("section",{className:"dshgb-settings-section"},B.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),B.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0D\u4F1A\u6302\u8F7D\u624B\u673A\u5DE5\u5177\u3002"),B.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},B.default.createElement("button",{type:"button",role:"radio","aria-checked":d==="phone-only",className:`dshgb-segmented-btn ${d==="phone-only"?"active":""}`,disabled:_,onClick:()=>void C(async()=>{await l("phone-only"),x({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),B.default.createElement("button",{type:"button",role:"radio","aria-checked":d==="collaborate",className:`dshgb-segmented-btn ${d==="collaborate"?"active":""}`,disabled:_,onClick:()=>void C(async()=>{await l("collaborate"),x({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),B.default.createElement("section",{className:"dshgb-settings-section"},B.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u8BBE\u5907"),k.length===0?B.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):k.map(v=>B.default.createElement("div",{key:v.bridgeInstanceId,className:"dshgb-row-card"},B.default.createElement("div",{style:{minWidth:0}},B.default.createElement("div",{style:{fontWeight:500}},v.deviceName),B.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},v.lastWirelessEndpoint||v.lastWlanIp||v.lastSerial||v.bridgeInstanceId)),B.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:_,onClick:()=>void C(async()=>{await t({revokeOnPhone:!0,bridgeInstanceId:v.bridgeInstanceId}),x({kind:"info",text:`\u5DF2\u89E3\u9664 ${v.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9")))),B.default.createElement("section",{className:"dshgb-settings-section"},B.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>u(v=>!v)},h?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),h&&B.default.createElement("div",{className:"dshgb-diag-box"},B.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",n?.activeSerial||"\u65E0"),B.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",n?.localBridgePort??"\u672A\u5EFA\u7ACB"),B.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",n?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",n?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),n?.scrcpyServerPath&&B.default.createElement("div",null,"scrcpy \u8DEF\u5F84\uFF1A",n.scrcpyServerPath),n?.screenError&&B.default.createElement("div",{style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"}},"\u6295\u5C4F\u72B6\u6001\uFF1A",n.screenError),B.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",n?.rttMs!==null&&n?.rttMs!==void 0?`${n.rttMs}ms`:"-"),B.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",n?.syncedTools?.length??0),B.default.createElement("div",{style:{marginTop:6}},B.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:_,onClick:()=>void C(async()=>{await r(),x({kind:"info",text:"\u5DF2\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F\u5F15\u64CE"})})},"\u91CD\u8BD5\u6295\u5C4F")))))}var dn="dsh-go-bridge",ct="dsh-go-bridge",wt="dsh-go-bridge",dt="dsh-go-phone",oi="dsh-go";function un({size:n=15}){return pe.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},pe.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),pe.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function si({size:n=22}){return pe.default.createElement(un,{size:n})}function ai(){return pe.default.createElement(ln,{layout:"sidebar"})}function li(){return pe.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},pe.default.createElement(un,{size:14}),pe.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function Oe(n,e){return n?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===oi}function ci(n,e){if(e)return n;let r=n.groups.filter(o=>o.id!==dt).map(o=>o.models.some(l=>l.provider===dt)?{...o,models:o.models.filter(l=>l.provider!==dt)}:o).filter(o=>o.models.length>0||n.groups.some(t=>t.id===o.id&&t.models.length===0)),i=n.routable===null?null:n.current!==null&&r.some(o=>o.id===n.current.provider&&o.models.some(t=>t.id===n.current.model));return{...n,groups:r,routable:i}}var yt=new WeakSet,xt=new WeakSet;function St(n){let e=[],r=(i,o)=>{if(!i||typeof i.directoryFor!="function"||yt.has(i))return;yt.add(i);let t=i.directoryFor.bind(i),l=new Set,p=(a,s)=>{if(!s||!s.store||xt.has(s))return s;xt.add(s);let b=s.store.getSnapshot.bind(s.store),h=s.store.subscribe.bind(s.store),u=Object.prototype.hasOwnProperty.call(s,"load"),_=typeof s.load=="function"?s.load.bind(s):void 0,w=new Set,E,x,C,d=()=>{let g=b(),S=Oe(o,a);return C!==void 0&&E===g&&x===S||(E=g,x=S,C=ci(g,S)),C},m=()=>{if(!o.list?.getSnapshot?.().byId?.[a]?.blank||Oe(o,a))return;let S=b();if(S.current?.provider!==dt)return;let j=d().groups.find(R=>R.models.length>0),X=j?.models[0];if(!j||!X||typeof s.select!="function")return;let O=`${a}:${S.current.provider}/${S.current.model}`;l.has(O)||(l.add(O),s.select({provider:j.id,model:X.id}).catch(()=>{}))};s.store.getSnapshot=d,s.store.subscribe=g=>{w.add(g);let S=h(g);return()=>{w.delete(g),S()}},_&&(s.load=async()=>(await _(),d()));let k=Oe(o,a),v=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let g=Oe(o,a);if(g!==k)if(k=g,m(),typeof s.syncInputs=="function"&&!s.disposed)s.syncInputs();else for(let S of w)S()}):()=>{},L=Object.prototype.hasOwnProperty.call(s,"dispose"),U=typeof s.dispose=="function"?s.dispose.bind(s):void 0;return U&&(s.dispose=()=>{v(),U()}),e.push(()=>{v(),s.store.getSnapshot=b,s.store.subscribe=h,_&&(u?s.load=_:delete s.load),U&&(L?s.dispose=U:delete s.dispose),xt.delete(s),typeof s.syncInputs=="function"&&!s.disposed&&s.syncInputs()}),s},c=i.live?.directories?.values;if(c&&typeof c[Symbol.iterator]=="function")for(let a of c)a&&typeof a.sessionId=="string"&&(p(a.sessionId,a),typeof a.syncInputs=="function"&&!a.disposed&&a.syncInputs());i.directoryFor=a=>{let s=t(a);return p(a,s)},e.push(()=>{i.directoryFor=t,yt.delete(i)})};if(typeof n.inject=="function")n.inject(["modelDirectories","sessions"],i=>{i.modelDirectories&&i.sessions&&r(i.modelDirectories,i.sessions)});else{let i=n.get?.("modelDirectories")??n.modelDirectories,o=n.get?.("sessions")??n.sessions;i&&o&&r(i,o)}return()=>{for(let i of e)try{i()}catch{}e.length=0}}function di(n){let e=[],r=new Set,i=(o,t)=>{let l=()=>n.get?.("uiSession")??n.uiSession,p=()=>{let s=l()?.adapter?.current?.getSnapshot?.()?.key;if(s)return s;let b=t.list?.getSnapshot?.().byId??{};return Object.values(b).find(h=>h&&(h.retainedBy?.mainView??0)>0)?.id},c=()=>{let s=p();if(!s||!Oe(t,s)||r.has(s)||o.mounted&&o.mounted.getSnapshot()!==s)return;if((o.tabsIn?.(s)??[]).some(u=>u.kind===wt)&&(o.isExpanded?o.isExpanded():!0)){r.add(s);return}if(typeof o.openTab=="function")try{o.openTab(wt),r.add(s)}catch{}};typeof t.list?.subscribe=="function"&&e.push(t.list.subscribe(c));let a=l()?.adapter?.current;a&&typeof a.subscribe=="function"&&e.push(a.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof n.inject=="function")n.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=n.get?.("sidebarRight")??n.sidebarRight,t=n.get?.("sessions")??n.sessions;o&&t&&i(o,t)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function pn(n){Se();let e=[],r=t=>{typeof t=="function"&&e.push(t)},i=t=>{typeof t.register=="function"&&r(t.register({id:ct,kind:wt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:si}]}))},o=t=>{if(typeof t.inject!="function")return;let l=(p,c,a)=>{typeof t.register=="function"?r(t.inject(p,()=>t.register({name:p,...c},a))):r(t.inject(p,{...c,render:()=>pe.default.createElement(a,null)}))};l("sidebar.right.pane.tab",{key:ct},ai),l("sidebar.right.pane.tab.title",{key:ct},li),l("settings.plugins.tab",{id:ct,order:60,label:()=>"DSH Go"},cn)};typeof n.inject=="function"?(n.inject(["sidebarRightTabs"],t=>{t.sidebarRightTabs&&i(t.sidebarRightTabs)}),n.inject(["slots"],t=>{t.slots&&o(t.slots)})):(n.sidebarRightTabs&&i(n.sidebarRightTabs),n.slots&&o(n.slots)),r(St(n)),r(di(n)),n.effect?.(()=>()=>{for(let t of e)try{t()}catch{}e.length=0},"dsh-go-bridge: web client")}var ui={name:dn,apply:pn,installDshGoModelFilter:St};return wn(pi);})();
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
