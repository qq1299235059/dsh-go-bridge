window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var ni=Object.create;var mt=Object.defineProperty;var ii=Object.getOwnPropertyDescriptor;var ri=Object.getOwnPropertyNames;var oi=Object.getPrototypeOf,si=Object.prototype.hasOwnProperty;var $e=(t=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(t,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):t)(function(t){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+t+'" is not supported')});var Ue=(t,e)=>()=>(e||t((e={exports:{}}).exports,e),e.exports),ai=(t,e)=>{for(var r in e)mt(t,r,{get:e[r],enumerable:!0})},on=(t,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of ri(e))!si.call(t,o)&&o!==r&&mt(t,o,{get:()=>e[o],enumerable:!(i=ii(e,o))||i.enumerable});return t};var Oe=(t,e,r)=>(r=t!=null?ni(oi(t)):{},on(e||!t||!t.__esModule?mt(r,"default",{value:t,enumerable:!0}):r,t)),li=t=>on(mt({},"__esModule",{value:!0}),t);var yn=Ue((fo,_n)=>{var vn={validateDimension:function(t){if(t<=0||t!==(t|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(t){if(t<0||t!==(t|0))throw"YUV plane offsets must be a non-negative integer"},format:function(t){var e=t.width,r=t.height,i=t.chromaWidth||e,o=t.chromaHeight||r,n=t.cropLeft||0,l=t.cropTop||0,f=t.cropWidth||e-n,p=t.cropHeight||r-l,c=t.displayWidth||f,a=t.displayHeight||p;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(n),this.validateOffset(l),this.validateDimension(f),this.validateDimension(p),this.validateDimension(c),this.validateDimension(a),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:n,cropTop:l,cropWidth:f,cropHeight:p,displayWidth:c,displayHeight:a}},suitableStride:function(t){vn.validateDimension(t);var e=4,r=t%e;return r==0?t:t+(e-r)},allocPlane:function(t,e,r,i,o){var n,l;if(this.validateDimension(t),this.validateDimension(e),o=o||0,i=i||this.suitableStride(t),this.validateDimension(i),i<t)throw"Invalid input stride for YUV plane; must be larger than width";if(n=i*e,r){if(r.length-o<n)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";l=r.slice(o,o+n)}else l=new Uint8Array(n),i=i||this.suitableStride(t);return{bytes:l,stride:i}},lumaPlane:function(t,e,r,i){return this.allocPlane(t.width,t.height,e,r,i)},chromaPlane:function(t,e,r,i){return this.allocPlane(t.chromaWidth,t.chromaHeight,e,r,i)},frame:function(t,e,r,i){return e=e||this.lumaPlane(t),r=r||this.chromaPlane(t),i=i||this.chromaPlane(t),{format:t,y:e,u:r,v:i}},copyPlane:function(t){return{bytes:t.bytes.slice(),stride:t.stride}},copyFrame:function(t){return{format:t.format,y:this.copyPlane(t.y),u:this.copyPlane(t.u),v:this.copyPlane(t.v)}},transferables:function(t){return[t.y.bytes.buffer,t.u.bytes.buffer,t.v.bytes.buffer]}};_n.exports=vn});var Pt=Ue((ho,xn)=>{(function(){"use strict";function t(e,r){throw new Error("abstract")}t.prototype.drawFrame=function(e){throw new Error("abstract")},t.prototype.clear=function(){throw new Error("abstract")},xn.exports=t})()});var Sn=Ue((mo,wn)=>{(function(){"use strict";function t(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}wn.exports=t})()});var kn=Ue((go,En)=>{(function(){"use strict";var t=Sn();function e(r,i){var o=r.format.width|0,n=r.format.height|0,l=t(r.format.width/r.format.chromaWidth)|0,f=t(r.format.height/r.format.chromaHeight)|0,p=r.y.bytes,c=r.u.bytes,a=r.v.bytes,_=r.y.stride|0,x=r.u.stride|0,b=r.v.stride|0,S=o<<2,k=0,w=0,M=0,N=0,P=0,T=0,D=0,h=0,E=0,m=0,y=0,A=0,v=0,$=0,O=0,q=0,ie=0,Z=0;if(l==1&&f==1)for(D=0,h=S,Z=0,q=0;q<n;q+=2){for(w=q*_|0,M=w+_|0,N=Z*x|0,P=Z*b|0,O=0;O<o;O+=2)E=c[N++]|0,m=a[P++]|0,A=(409*m|0)-57088|0,v=(100*E|0)+(208*m|0)-34816|0,$=(516*E|0)-70912|0,y=298*p[w++]|0,i[D]=y+A>>8,i[D+1]=y-v>>8,i[D+2]=y+$>>8,D+=4,y=298*p[w++]|0,i[D]=y+A>>8,i[D+1]=y-v>>8,i[D+2]=y+$>>8,D+=4,y=298*p[M++]|0,i[h]=y+A>>8,i[h+1]=y-v>>8,i[h+2]=y+$>>8,h+=4,y=298*p[M++]|0,i[h]=y+A>>8,i[h+1]=y-v>>8,i[h+2]=y+$>>8,h+=4;D+=S,h+=S,Z++}else for(T=0,q=0;q<n;q++)for(ie=0,Z=q>>f,k=q*_|0,N=Z*x|0,P=Z*b|0,O=0;O<o;O++)ie=O>>l,E=c[N+ie]|0,m=a[P+ie]|0,A=(409*m|0)-57088|0,v=(100*E|0)+(208*m|0)-34816|0,$=(516*E|0)-70912|0,y=298*p[k++]|0,i[T]=y+A>>8,i[T+1]=y-v>>8,i[T+2]=y+$>>8,T+=4}En.exports={convertYCbCr:e}})()});var Cn=Ue((bo,Tn)=>{(function(){"use strict";var t=Pt(),e=kn();function r(i){var o=this,n=i.getContext("2d"),l=null,f=null,p=null;function c(_,x){l=n.createImageData(_,x);for(var b=l.data,S=_*x*4,k=0;k<S;k+=4)b[k+3]=255}function a(_,x){f=document.createElement("canvas"),f.width=_,f.height=x,p=f.getContext("2d")}return o.drawFrame=function(x){var b=x.format;(i.width!==b.displayWidth||i.height!==b.displayHeight)&&(i.width=b.displayWidth,i.height=b.displayHeight),(l===null||l.width!=b.width||l.height!=b.height)&&c(b.width,b.height),e.convertYCbCr(x,l.data);var S=b.cropWidth!=b.displayWidth||b.cropHeight!=b.displayHeight,k;S?(f||a(b.cropWidth,b.cropHeight),k=p):k=n,k.putImageData(l,-b.cropLeft,-b.cropTop,b.cropLeft,b.cropTop,b.cropWidth,b.cropHeight),S&&n.drawImage(f,0,0,b.displayWidth,b.displayHeight)},o.clear=function(){n.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(t.prototype),Tn.exports=r})()});var Ln=Ue((vo,Pn)=>{Pn.exports={vertex:`precision mediump float;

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
`}});var Mn=Ue((_o,An)=>{(function(){"use strict";var t=Pt(),e=Ln();function r(i){var o=this,n=r.contextForCanvas(i),l=!1;if(n===null)throw new Error("WebGL unavailable");function f(){if(l&&(_=n.getError(),_!==0))throw new Error("GL error "+_)}function p(B,C){var I=n.createShader(B);if(n.shaderSource(I,C),n.compileShader(I),!n.getShaderParameter(I,n.COMPILE_STATUS)){var z=n.getShaderInfoLog(I);throw n.deleteShader(I),new Error("GL shader compilation for "+B+" failed: "+z)}return I}var c,a,_,x=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),b={},S={},k={},w,M,N,P,T,D,h,E,m,y,A;function v(B,C){return(!b[B]||C)&&(b[B]=n.createTexture()),b[B]}function $(B,C,I,z,V){var le=!b[B]||C,ae=v(B,C);if(n.activeTexture(n.TEXTURE0),r.stripe){var R=!b[B+"_temp"]||C,re=v(B+"_temp",C);n.bindTexture(n.TEXTURE_2D,re),R?(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,I/4,z,0,n.RGBA,n.UNSIGNED_BYTE,V)):n.texSubImage2D(n.TEXTURE_2D,0,0,0,I/4,z,n.RGBA,n.UNSIGNED_BYTE,V);var ne=b[B+"_stripe"],Q=!ne||C;Q&&(ne=v(B+"_stripe",C)),n.bindTexture(n.TEXTURE_2D,ne),Q&&(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.NEAREST),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.NEAREST),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,I,1,0,n.RGBA,n.UNSIGNED_BYTE,ie(I,1)))}else n.bindTexture(n.TEXTURE_2D,ae),le?(n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texImage2D(n.TEXTURE_2D,0,n.ALPHA,I,z,0,n.ALPHA,n.UNSIGNED_BYTE,V)):n.texSubImage2D(n.TEXTURE_2D,0,0,0,I,z,n.ALPHA,n.UNSIGNED_BYTE,V)}function O(B,C,I,z){var V=b[B];n.useProgram(a);var le=S[B];(!le||C)&&(n.activeTexture(n.TEXTURE0),n.bindTexture(n.TEXTURE_2D,V),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.texImage2D(n.TEXTURE_2D,0,n.RGBA,I,z,0,n.RGBA,n.UNSIGNED_BYTE,null),le=S[B]=n.createFramebuffer()),n.bindFramebuffer(n.FRAMEBUFFER,le),n.framebufferTexture2D(n.FRAMEBUFFER,n.COLOR_ATTACHMENT0,n.TEXTURE_2D,V,0);var ae=b[B+"_temp"];n.activeTexture(n.TEXTURE1),n.bindTexture(n.TEXTURE_2D,ae),n.uniform1i(h,1);var R=b[B+"_stripe"];n.activeTexture(n.TEXTURE2),n.bindTexture(n.TEXTURE_2D,R),n.uniform1i(D,2),n.bindBuffer(n.ARRAY_BUFFER,w),n.enableVertexAttribArray(M),n.vertexAttribPointer(M,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,P),n.enableVertexAttribArray(T),n.vertexAttribPointer(T,2,n.FLOAT,!1,0,0),n.viewport(0,0,I,z),n.drawArrays(n.TRIANGLES,0,x.length/2),n.bindFramebuffer(n.FRAMEBUFFER,null)}function q(B,C,I){n.activeTexture(C),n.bindTexture(n.TEXTURE_2D,b[B]),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_S,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_WRAP_T,n.CLAMP_TO_EDGE),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MIN_FILTER,n.LINEAR),n.texParameteri(n.TEXTURE_2D,n.TEXTURE_MAG_FILTER,n.LINEAR),n.uniform1i(n.getUniformLocation(c,B),I)}function ie(B){if(k[B])return k[B];for(var C=B,I=new Uint32Array(C),z=0;z<C;z+=4)I[z]=255,I[z+1]=65280,I[z+2]=16711680,I[z+3]=4278190080;return k[B]=new Uint8Array(I.buffer)}function Z(B,C){var I=p(n.VERTEX_SHADER,B),z=p(n.FRAGMENT_SHADER,C),V=n.createProgram();if(n.attachShader(V,I),n.attachShader(V,z),n.linkProgram(V),!n.getProgramParameter(V,n.LINK_STATUS)){var le=n.getProgramInfoLog(V);throw n.deleteProgram(V),new Error("GL program linking failed: "+le)}return V}function me(){if(r.stripe){a=Z(e.vertexStripe,e.fragmentStripe),N=n.getAttribLocation(a,"aPosition"),P=n.createBuffer();var B=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);n.bindBuffer(n.ARRAY_BUFFER,P),n.bufferData(n.ARRAY_BUFFER,B,n.STATIC_DRAW),T=n.getAttribLocation(a,"aTexturePosition"),D=n.getUniformLocation(a,"uStripe"),h=n.getUniformLocation(a,"uTexture")}c=Z(e.vertex,e.fragment),w=n.createBuffer(),n.bindBuffer(n.ARRAY_BUFFER,w),n.bufferData(n.ARRAY_BUFFER,x,n.STATIC_DRAW),M=n.getAttribLocation(c,"aPosition"),E=n.createBuffer(),m=n.getAttribLocation(c,"aLumaPosition"),y=n.createBuffer(),A=n.getAttribLocation(c,"aChromaPosition")}return o.drawFrame=function(B){var C=B.format,I=!c||i.width!==C.displayWidth||i.height!==C.displayHeight;if(I&&(i.width=C.displayWidth,i.height=C.displayHeight,o.clear()),c||me(),I){var z=function(V,le,ae){var R=C.cropLeft/ae,re=(C.cropLeft+C.cropWidth)/ae,ne=(C.cropTop+C.cropHeight)/C.height,Q=C.cropTop/C.height,ee=new Float32Array([R,ne,re,ne,R,Q,R,Q,re,ne,re,Q]);n.bindBuffer(n.ARRAY_BUFFER,V),n.bufferData(n.ARRAY_BUFFER,ee,n.STATIC_DRAW)};z(E,m,B.y.stride),z(y,A,B.u.stride*C.width/C.chromaWidth)}$("uTextureY",I,B.y.stride,C.height,B.y.bytes),$("uTextureCb",I,B.u.stride,C.chromaHeight,B.u.bytes),$("uTextureCr",I,B.v.stride,C.chromaHeight,B.v.bytes),r.stripe&&(O("uTextureY",I,B.y.stride,C.height),O("uTextureCb",I,B.u.stride,C.chromaHeight),O("uTextureCr",I,B.v.stride,C.chromaHeight)),n.useProgram(c),n.viewport(0,0,i.width,i.height),q("uTextureY",n.TEXTURE0,0),q("uTextureCb",n.TEXTURE1,1),q("uTextureCr",n.TEXTURE2,2),n.bindBuffer(n.ARRAY_BUFFER,w),n.enableVertexAttribArray(M),n.vertexAttribPointer(M,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,E),n.enableVertexAttribArray(m),n.vertexAttribPointer(m,2,n.FLOAT,!1,0,0),n.bindBuffer(n.ARRAY_BUFFER,y),n.enableVertexAttribArray(A),n.vertexAttribPointer(A,2,n.FLOAT,!1,0,0),n.drawArrays(n.TRIANGLES,0,x.length/2)},o.clear=function(){n.viewport(0,0,i.width,i.height),n.clearColor(0,0,0,0),n.clear(n.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var n=o.TEXTURE0,l=4,f=4,p=o.createTexture(),c=new Uint8Array(l*f),a=r.stripe?l/4:l,_=r.stripe?o.RGBA:o.ALPHA,x=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(n),o.bindTexture(o.TEXTURE_2D,p),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,x),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,x),o.texImage2D(o.TEXTURE_2D,0,_,a,f,0,_,o.UNSIGNED_BYTE,c);var b=o.getError();return!b}else return!1},r.prototype=Object.create(t.prototype),An.exports=r})()});var Dn=Ue((yo,Nn)=>{(function(){"use strict";var t=Pt(),e=Cn(),r=Mn(),i={FrameSink:t,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,n){n=n||{};var l="webGL"in n?n.webGL:r.isAvailable();return l?new r(o,n):new e(o,n)}};Nn.exports=i})()});var ir={};ai(ir,{apply:()=>$n,default:()=>nr,installDshGoModelFilter:()=>Jt,name:()=>jn});var De=Oe($e("react"),1);var s=Oe($e("react"),1);var gt=`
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
`;function Ke(){if(typeof document>"u")return;let t="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${t}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=t,e.textContent=gt,document.head.appendChild(e)}var K=Oe($e("react"),1);function sn(t){let{state:e,devices:r,errorMessage:i,statusDetail:o,scrcpyAvailable:n,busy:l,onPairUsb:f,onPairWireless:p,onRefresh:c}=t,[a,_]=(0,K.useState)(!0),[x,b]=(0,K.useState)(""),[S,k]=(0,K.useState)(""),[w,M]=(0,K.useState)(!1),P=r.filter(T=>T.state==="device"&&T.transport==="usb")[0];return K.default.createElement("div",{className:"dshgb-onboarding"},K.default.createElement("div",{className:"dshgb-onboarding-header"},K.default.createElement("div",{className:"dshgb-onboarding-title"},e==="revoked"?"\u6388\u6743\u5DF2\u64A4\u9500\uFF0C\u8BF7\u91CD\u65B0\u914D\u5BF9":"\u9996\u6B21\u914D\u5BF9\u624B\u673A"),K.default.createElement("div",{className:"dshgb-onboarding-sub"},"\u53EA\u9700\u914D\u5BF9\u4E00\u6B21\uFF0C\u4EE5\u540E\u6253\u5F00\u7535\u8111\u5373\u81EA\u52A8\u9759\u9ED8\u8FDE\u5C4F\u4E0E\u540C\u6B65\u624B\u673A\u5DE5\u5177\u3002")),i&&K.default.createElement("div",{className:"dshgb-error-banner"},i),K.default.createElement("div",{className:"dshgb-card"},K.default.createElement("div",{className:"dshgb-card-head"},K.default.createElement("span",{className:"dshgb-card-title"},"\u63D2 USB \u7EBF\u4E00\u952E\u914D\u7F6E"),K.default.createElement("span",{className:"dshgb-badge-rec"},"\u63A8\u8350")),K.default.createElement("p",{className:"dshgb-card-desc"},"\u7528\u6570\u636E\u7EBF\u8FDE\u63A5\u624B\u673A\u5E76\u5141\u8BB8\u8C03\u8BD5\uFF0C\u70B9\u4E00\u4E0B\u5373\u53EF\u5B8C\u6210\u914D\u5BF9\uFF1B\u52FE\u9009\u65E0\u7EBF\u540E\u62D4\u6389\u6570\u636E\u7EBF\u4E5F\u80FD\u81EA\u52A8\u7EED\u8FDE\u3002"),K.default.createElement("label",{className:"dshgb-checkbox-row"},K.default.createElement("input",{type:"checkbox",checked:a,onChange:T=>_(T.target.checked)}),K.default.createElement("span",null,"\u914D\u5BF9\u540E\u81EA\u52A8\u5F00\u542F Wi-Fi \u65E0\u7EBF\u7EED\u8FDE\uFF08\u62D4\u7EBF\u4E0D\u65AD\uFF09")),K.default.createElement("div",{style:{display:"flex",gap:8,alignItems:"center"}},K.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{flex:1},disabled:l,onClick:()=>void f(P?.serial,a)},P?`\u4E00\u952E\u914D\u5BF9 ${P.model||P.serial}`:"\u68C0\u6D4B USB \u624B\u673A\u5E76\u914D\u5BF9"),K.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:l,onClick:()=>void c()},"\u5237\u65B0"))),K.default.createElement("div",{className:"dshgb-card"},K.default.createElement("div",{className:"dshgb-card-head"},K.default.createElement("span",{className:"dshgb-card-title"},"\u7EAF\u65E0\u7EBF\u914D\u5BF9\uFF08Android 11+\uFF09")),K.default.createElement("p",{className:"dshgb-card-desc"},"\u5728\u624B\u673A\u300C\u8BBE\u7F6E \u2192 \u5F00\u53D1\u8005\u9009\u9879 \u2192 \u65E0\u7EBF\u8C03\u8BD5 \u2192 \u4F7F\u7528\u914D\u5BF9\u7801\u914D\u5BF9\u8BBE\u5907\u300D\u4E2D\u67E5\u770B\u4EE5\u4E0B\u4E24\u9879\uFF0C\u586B\u4E00\u6B21\u5373\u53EF\u81EA\u52A8\u53D1\u73B0\u7AEF\u53E3\u5E76\u5B8C\u6210\u8FDE\u63A5\uFF1A"),K.default.createElement("form",{style:{display:"flex",flexDirection:"column",gap:8},onSubmit:T=>{T.preventDefault(),!(!x.trim()||!S.trim()||l)&&p(x,S)}},K.default.createElement("div",{style:{display:"flex",gap:6}},K.default.createElement("input",{className:"dshgb-input",placeholder:"IP:\u914D\u5BF9\u7AEF\u53E3\uFF08\u5982 192.168.1.8:37123\uFF09",value:x,onChange:T=>b(T.target.value)}),K.default.createElement("input",{className:"dshgb-input",style:{maxWidth:108},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:S,onChange:T=>k(T.target.value)})),K.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:l||!x.trim()||!S.trim()},"\u4E00\u952E\u65E0\u7EBF\u914D\u5BF9"))),K.default.createElement("div",{className:"dshgb-diag-wrap"},K.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{fontSize:12,padding:"0 4px"},onClick:()=>M(T=>!T)},w?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD"),w&&K.default.createElement("div",{className:"dshgb-diag-box"},K.default.createElement("div",null,"\u8FDE\u63A5\u72B6\u6001\uFF1A",e),o&&K.default.createElement("div",null,"\u8BE6\u60C5\uFF1A",o),K.default.createElement("div",null,"\u68C0\u6D4B\u5230\u8BBE\u5907\u6570\uFF1A",r.length),K.default.createElement("div",null,"\u6295\u5C4F\u7EC4\u4EF6\u5C31\u7EEA\uFF1A",n?"\u662F":"\u5426\uFF08\u8BF7\u8FD0\u884C pnpm fetch:scrcpy\uFF09"))))}var bt=class{ctx=null;gain=null;nextPlayTime=0;enabled=!1;needsUnlock=!1;disposed=!1;onNeedsUnlockChange;constructor(e={}){this.onNeedsUnlockChange=e.onNeedsUnlockChange}setNeedsUnlock(e){this.needsUnlock!==e&&(this.needsUnlock=e,this.onNeedsUnlockChange?.(e))}ensureContext(e=48e3){if(this.disposed||typeof window>"u")return null;if(this.ctx&&this.ctx.state!=="closed")return this.ctx;let r=window.AudioContext||window.webkitAudioContext;if(!r)return null;try{let i=new r({sampleRate:e,latencyHint:"interactive"}),o=i.createGain();return o.gain.value=this.enabled?1:0,o.connect(i.destination),i.addEventListener("statechange",()=>{this.disposed||this.setNeedsUnlock(this.enabled&&i.state==="suspended")}),this.ctx=i,this.gain=o,this.nextPlayTime=0,i}catch{return null}}setEnabled(e){if(this.enabled=e,!e){if(this.nextPlayTime=0,this.gain&&this.ctx&&this.ctx.state!=="closed")try{this.gain.gain.setValueAtTime(0,this.ctx.currentTime)}catch{this.gain.gain.value=0}this.setNeedsUnlock(!1);return}if(this.gain&&this.ctx&&this.ctx.state!=="closed"){try{this.gain.gain.setValueAtTime(1,this.ctx.currentTime)}catch{this.gain.gain.value=1}this.ctx.state==="suspended"&&this.setNeedsUnlock(!0)}}async unlock(){if(this.disposed)return!1;let e=this.ensureContext(48e3);if(!e)return!1;if(e.state==="suspended")try{await e.resume()}catch{}let r=e.state==="running";return this.setNeedsUnlock(this.enabled&&!r),r}feedFrame(e){if(this.disposed||!this.enabled||e.byteLength<=14)return;let r=new DataView(e);if(r.getUint8(0)!==5)return;let i=r.getUint32(1,!1)||48e3,o=Math.max(1,Math.min(2,r.getUint32(5,!1)||2)),n=e.byteLength-14,l=o*2,f=Math.floor(n/l);if(f<=0)return;let p=this.ensureContext(i);if(!p||!this.gain)return;if(p.state==="suspended"){this.setNeedsUnlock(!0);return}let c=p.currentTime;if(this.nextPlayTime>c+.25)return;this.nextPlayTime<c+.005&&(this.nextPlayTime=c+.04);let a=p.createBuffer(o,f,i);if(o===2){let x=a.getChannelData(0),b=a.getChannelData(1),S=14;for(let k=0;k<f;k++)x[k]=r.getInt16(S,!0)/32768,b[k]=r.getInt16(S+2,!0)/32768,S+=4}else{let x=a.getChannelData(0),b=14;for(let S=0;S<f;S++)x[S]=r.getInt16(b,!0)/32768,b+=2}let _=p.createBufferSource();_.buffer=a,_.connect(this.gain);try{_.start(this.nextPlayTime),this.nextPlayTime+=f/i}catch{this.nextPlayTime=0}}dispose(){this.disposed=!0,this.enabled=!1,this.nextPlayTime=0,this.setNeedsUnlock(!1);let e=this.ctx;this.ctx=null,this.gain=null,e&&e.state!=="closed"&&e.close().catch(()=>{})}};var Be={H264:1748121140,H265:1748121141,AV1:6387249};var Re=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function an(t,e){return(t[e]|t[e+1]<<8|t[e+2]<<16|t[e+3]<<24)>>>0}var{AbortController:Cr}=globalThis;var{WritableStream:vt,TransformStream:Pr}=globalThis;var Mr={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},Ft=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},di={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},ci={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},ui={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},pi={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},Xe=class t extends Ft{static ObuType=di;static ColorPrimaries=ci;static TransferCharacteristics=ui;static MatrixCoefficients=pi;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==t.ObuType.SequenceHeader&&r.obu_type!==t.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let p=!!(this.#t&1<<r.obu_extension_header.temporal_id),c=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!p||!c){this.skip(Number(i));return}}let n;switch(r.obu_type){case t.ObuType.SequenceHeader:n=this.sequenceHeaderObu();break}let l=this.getPosition(),f=(l[0]-o[0])*8+(o[1]-l[1]);return i>0&&this.skip(Number(i)*8-f),{obu_header:r,obu_size:i,sequence_header_obu:n}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let n;return i&&(n=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:n}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,n,l=!1,f,p=!1,c=0,a=[],_=[],x=[],b=[],S=[],k,w;if(i)a[0]=0,_[0]=this.f(5),x[0]=0,b[0]=!1,S[0]=!1;else{o=!!this.f1(),o&&(n=this.timingInfo(),l=!!this.f1(),l&&(f=this.decoderModelInfo(),k=[])),p=!!this.f1(),p&&(w=[]),c=this.f(5);for(let ee=0;ee<=c;ee+=1)a[ee]=this.f(12),_[ee]=this.f(5),_[ee]>7?x[ee]=this.f1():x[ee]=0,l?(b[ee]=!!this.f1(),b[ee]&&(k[ee]=this.operatingParametersInfo(f))):b[ee]=!1,p&&(S[ee]=!!this.f1(),S[ee]&&(w[ee]=this.f(4)))}let M=this.chooseOperatingPoint();this.#t=a[M];let N=this.f(4),P=this.f(4),T=this.f(N+1),D=this.f(P+1),h=!1,E,m;i||(h=!!this.f1(),h&&(E=this.f(4),m=this.f(3)));let y=!!this.f1(),A=!!this.f1(),v=!!this.f1(),$=!1,O=!1,q=!1,ie=!1,Z=!1,me=!1,B=!1,C=!1,I=t.SelectScreenContentTools,z=!1,V=t.SelectIntegerMv,le;i||($=!!this.f1(),O=!!this.f1(),q=!!this.f1(),ie=!!this.f1(),Z=!!this.f1(),Z&&(me=!!this.f1(),B=!!this.f1()),C=!!this.f1(),C||(I=this.f1()),I>0&&(z=!!this.f1(),z||(V=this.f1())),Z&&(le=this.f(3)));let ae=!!this.f1(),R=!!this.f1(),re=!!this.f1(),ne=this.colorConfig(e),Q=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:n,decoder_model_info_present_flag:l,decoder_model_info:f,initial_display_delay_present_flag:p,initial_display_delay_minus_1:w,operating_points_cnt_minus_1:c,operating_point_idc:a,seq_level_idx:_,seq_tier:x,decoder_model_present_for_this_op:b,operating_parameters_info:k,initial_display_delay_present_for_this_op:S,frame_width_bits_minus_1:N,frame_height_bits_minus_1:P,max_frame_width_minus_1:T,max_frame_height_minus_1:D,frame_id_numbers_present_flag:h,delta_frame_id_length_minus_2:E,additional_frame_id_length_minus_1:m,use_128x128_superblock:y,enable_filter_intra:A,enable_intra_edge_filter:v,enable_interintra_compound:$,enable_masked_compound:O,enable_warped_motion:q,enable_dual_filter:ie,enable_order_hint:Z,enable_jnt_comp:me,enable_ref_frame_mvs:B,seq_choose_screen_content_tools:C,seq_force_screen_content_tools:I,seq_choose_integer_mv:z,seq_force_integer_mv:V,order_hint_bits_minus_1:le,enable_superres:ae,enable_cdef:R,enable_restoration:re,color_config:ne,film_grain_params_present:Q}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),n=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:n}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let n=!1;e===1&&(n=!!this.f1());let l=!!this.f1(),f=t.ColorPrimaries.Unspecified,p=t.TransferCharacteristics.Unspecified,c=t.MatrixCoefficients.Unspecified;l&&(f=this.f(8),p=this.f(8),c=this.f(8));let a=!1,_,x,b=0,S=!1;if(n)a=!!this.f1(),_=!0,x=!0;else{if(f===t.ColorPrimaries.Bt709&&p===t.TransferCharacteristics.Srgb&&c===t.MatrixCoefficients.Identity)a=!0,_=!1,x=!1;else{switch(a=!!this.f1(),e){case 0:_=!0,x=!0;break;case 1:_=!1,x=!1;break;default:o==12?(_=!!this.f1(),_?x=!!this.f1():x=!1):(_=!0,x=!1);break}_&&x&&(b=this.f(2))}S=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:n,color_description_present_flag:l,color_primaries:f,transfer_characteristics:p,matrix_coefficients:c,color_range:a,subsampling_x:_,subsampling_y:x,chroma_sample_position:b,separate_uv_delta_q:S}}};function*_t(t){let e=-1,r=0,i=!1;for(let o=0;o<t.length;o+=1){let n=t[o];if(i){if(n>3)throw new Error("Invalid data");i=!1;continue}if(n===0){r+=1;continue}let l=r;if(r=0,e===-1){if(l>=2&&n===1){e=o+1;continue}throw new Error("Invalid data")}if(!(l<2)){if(n===1){yield t.subarray(e,o-l),e=o+1;continue}if(l>2)throw new Error("Invalid data");switch(n){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield t.subarray(e,t.length)}var He=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#d(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#d(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#d(),i=this.readBytes(e);return this.#p(r),i}};var ln={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},dn={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function fi(t){let e=new He(t);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),n=e.peek(8),l=!!e.next(),f=!!e.next(),p=!!e.next(),c=!!e.next(),a=!!e.next(),_=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let x=e.read(8),b=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let m=e.decodeExponentialGolombNumber();if(m===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let A=[];for(let v=0;v<(m!==3?8:12);v+=1)A[v]=!!e.next(),A[v]&&v<6}}e.decodeExponentialGolombNumber();let S=e.decodeExponentialGolombNumber();if(S===0)e.decodeExponentialGolombNumber();else if(S===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let m=e.decodeExponentialGolombNumber(),y=[];for(let A=0;A<m;A+=1)y[A]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let k=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber(),M=e.next();M||e.next(),e.next();let N=!!e.next(),P,T,D,h;N?(P=e.decodeExponentialGolombNumber(),T=e.decodeExponentialGolombNumber(),D=e.decodeExponentialGolombNumber(),h=e.decodeExponentialGolombNumber()):(P=0,T=0,D=0,h=0);let E=!!e.next();return{profile_idc:o,constraint_set:n,constraint_set0_flag:l,constraint_set1_flag:f,constraint_set2_flag:p,constraint_set3_flag:c,constraint_set4_flag:a,constraint_set5_flag:_,level_idc:x,seq_parameter_set_id:b,pic_width_in_mbs_minus1:k,pic_height_in_map_units_minus1:w,frame_mbs_only_flag:M,frame_cropping_flag:N,frame_crop_left_offset:P,frame_crop_right_offset:T,frame_crop_top_offset:D,frame_crop_bottom_offset:h}}function hi(t){let e,r;for(let i of _t(t))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function yt(t){let{sequenceParameterSet:e,pictureParameterSet:r}=hi(t),{profile_idc:i,constraint_set:o,level_idc:n,pic_width_in_mbs_minus1:l,pic_height_in_map_units_minus1:f,frame_mbs_only_flag:p,frame_crop_left_offset:c,frame_crop_right_offset:a,frame_crop_top_offset:_,frame_crop_bottom_offset:x}=fi(e),b=(l+1)*16,S=(f+1)*(2-p)*16,k=c*2,w=a*2,M=_*2,N=x*2,P=b-k-w,T=S-M-N;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:n,encodedWidth:b,encodedHeight:S,cropLeft:k,cropRight:w,cropTop:M,cropBottom:N,croppedWidth:P,croppedHeight:T}}var Hr={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function mi(t){switch(t){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function gi(t){switch(t){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function bi(t){let e=new He(t);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function vi(t){let e=new He(t),r=e.read(4),i=!!e.next(),o=!!e.next(),n=e.read(6),l=e.read(3),f=!!e.next();e.skip(16);let p=fn(e,!0,l),c=!!e.next(),a=[],_=[],x=[];for(let A=c?0:l;A<=l;A+=1)a[A]=e.decodeExponentialGolombNumber(),_[A]=e.decodeExponentialGolombNumber(),x[A]=e.decodeExponentialGolombNumber();let b=e.read(6),S=e.decodeExponentialGolombNumber(),k=[];for(let A=1;A<=S;A+=1){k[A]=[];for(let v=0;v<=b;v+=1)k[A][v]=!!e.next()}let w=!!e.next(),M,N,P,T,D,h,E,m;if(w){M=e.read(32),N=e.read(32),P=!!e.next(),P&&(T=e.decodeExponentialGolombNumber()),D=e.decodeExponentialGolombNumber(),h=[],E=[!0],m=[];for(let A=0;A<D;A+=1)h[A]=e.decodeExponentialGolombNumber(),A>0&&(E[A]=!!e.next()),m[A]=hn(e,E[A],l)}let y=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:n,vps_max_sub_layers_minus1:l,vps_temporal_id_nesting_flag:f,profileTierLevel:p,vps_sub_layer_ordering_info_present_flag:c,vps_max_dec_pic_buffering_minus1:a,vps_max_num_reorder_pics:_,vps_max_latency_increase_plus1:x,vps_max_layer_id:b,vps_num_layer_sets_minus1:S,layer_id_included_flag:k,vps_timing_info_present_flag:w,vps_num_units_in_tick:M,vps_time_scale:N,vps_poc_proportional_to_timing_flag:P,vps_num_ticks_poc_diff_one_minus1:T,vps_num_hrd_parameters:D,hrd_layer_set_idx:h,cprms_present_flag:E,hrdParameters:m,vps_extension_flag:y}}function _i(t){let e=new He(t),r=e.read(4),i=e.read(3),o=!!e.next(),n=fn(e,!0,i),l=e.decodeExponentialGolombNumber(),f=e.decodeExponentialGolombNumber(),p;f===3&&(p=!!e.next());let c=e.decodeExponentialGolombNumber(),a=e.decodeExponentialGolombNumber(),_=!!e.next(),x,b,S,k;_&&(x=e.decodeExponentialGolombNumber(),b=e.decodeExponentialGolombNumber(),S=e.decodeExponentialGolombNumber(),k=e.decodeExponentialGolombNumber());let w=e.decodeExponentialGolombNumber(),M=e.decodeExponentialGolombNumber(),N=e.decodeExponentialGolombNumber(),P=[],T=[],D=[],h=!!e.next();for(let F=h?0:i;F<=i;F+=1)P[F]=e.decodeExponentialGolombNumber(),T[F]=e.decodeExponentialGolombNumber(),D[F]=e.decodeExponentialGolombNumber();let E=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),y=e.decodeExponentialGolombNumber(),A=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber(),$=e.decodeExponentialGolombNumber(),O=!!e.next(),q,ie;O&&(q=!!e.next(),q&&(ie=yi(e)));let Z=!!e.next(),me=!!e.next(),B=!!e.next(),C,I,z,V,le;B&&(C=e.read(4),I=e.read(4),z=e.decodeExponentialGolombNumber(),V=e.decodeExponentialGolombNumber(),le=!!e.next());let ae=e.decodeExponentialGolombNumber(),R=[];for(let F=0;F<ae;F+=1)R[F]=xi(e,F,ae,R);let re=!!e.next(),ne,Q,ee;if(re){ne=e.decodeExponentialGolombNumber(),Q=[],ee=[];for(let F=0;F<ne;F+=1)Q[F]=e.read(N+4),ee[F]=!!e.next()}let Te=!!e.next(),we=!!e.next(),Le=!!e.next(),Pe;Le&&(Pe=Si(e,i));let u=!!e.next(),G,X,de,fe,g;if(u&&(G=!!e.next(),X=!!e.next(),de=!!e.next(),fe=!!e.next(),g=e.read(4)),G)throw new Error("Not implemented");let j;X&&(j=ki(e));let te;if(de&&(te=Ti(e)),fe)throw new Error("Not implemented");let Y;if(g){Y=[];let F=0;for(;!e.ended;)Y[F]=!!e.next(),F+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:n,sps_seq_parameter_set_id:l,chroma_format_idc:f,separate_colour_plane_flag:p,pic_width_in_luma_samples:c,pic_height_in_luma_samples:a,conformance_window_flag:_,conf_win_left_offset:x,conf_win_right_offset:b,conf_win_top_offset:S,conf_win_bottom_offset:k,bit_depth_luma_minus8:w,bit_depth_chroma_minus8:M,log2_max_pic_order_cnt_lsb_minus4:N,sps_sub_layer_ordering_info_present_flag:h,sps_max_dec_pic_buffering_minus1:P,sps_max_num_reorder_pics:T,sps_max_latency_increase_plus1:D,log2_min_luma_coding_block_size_minus3:E,log2_diff_max_min_luma_coding_block_size:m,log2_min_luma_transform_block_size_minus2:y,log2_diff_max_min_luma_transform_block_size:A,max_transform_hierarchy_depth_inter:v,max_transform_hierarchy_depth_intra:$,scaling_list_enabled_flag:O,sps_scaling_list_data_present_flag:q,scalingListData:ie,amp_enabled_flag:Z,sample_adaptive_offset_enabled_flag:me,pcm_enabled_flag:B,pcm_sample_bit_depth_luma_minus1:C,pcm_sample_bit_depth_chroma_minus1:I,log2_min_pcm_luma_coding_block_size_minus3:z,log2_diff_max_min_pcm_luma_coding_block_size:V,pcm_loop_filter_disabled_flag:le,num_short_term_ref_pic_sets:ae,shortTermRefPicSets:R,long_term_ref_pics_present_flag:re,num_long_term_ref_pics_sps:ne,lt_ref_pic_poc_lsb_sps:Q,used_by_curr_pic_lt_sps_flag:ee,sps_temporal_mvp_enabled_flag:Te,strong_intra_smoothing_enabled_flag:we,vui_parameters_present_flag:Le,vuiParameters:Pe,sps_extension_present_flag:u,sps_range_extension_flag:G,sps_multilayer_extension_flag:X,sps_3d_extension_flag:de,sps_scc_extension_flag:fe,sps_extension_4bits:g,spsMultilayerExtension:j,sps3dExtension:te,sps_extension_data_flag:Y}}function cn(t){let e=t.read(2),r=!!t.next(),i=t.read(5),o=t.peekBytes(4),n=[];for(let h=0;h<32;h+=1)n[h]=!!t.next();let l=t.peekBytes(6),f=!!t.next(),p=!!t.next(),c=!!t.next(),a=!!t.next(),_,x,b,S,k,w,M,N,P,T;i===4||n[4]||i===5||n[5]||i===6||n[6]||i===7||n[7]||i===8||n[8]||i===9||n[9]||i===10||n[10]||i===11||n[11]?(_=!!t.next(),x=!!t.next(),b=!!t.next(),S=!!t.next(),k=!!t.next(),w=!!t.next(),M=!!t.next(),N=!!t.next(),P=!!t.next(),i===5||n[5]||i===9||n[9]||i===10||n[10]||i===11||n[11]?(T=!!t.next(),t.skip(33)):t.skip(34)):i===2||n[2]?(t.skip(7),N=!!t.next(),t.skip(35)):t.skip(43);let D;return i===1||n[1]||i===2||n[2]||i===3||n[3]||i===4||n[4]||i===5||n[5]||i===9||n[9]||i===11||n[11]?D=!!t.next():t.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:n,constraintSet:l,progressive_source_flag:f,interlaced_source_flag:p,non_packed_constraint_flag:c,frame_only_constraint_flag:a,max_12bit_constraint_flag:_,max_10bit_constraint_flag:x,max_8bit_constraint_flag:b,max_422chroma_constraint_flag:S,max_420chroma_constraint_flag:k,max_monochrome_constraint_flag:w,intra_constraint_flag:M,one_picture_only_constraint_flag:N,lower_bit_rate_constraint_flag:P,max_14bit_constraint_flag:T,inbld_flag:D}}function fn(t,e,r){let i;e&&(i=cn(t));let o=t.read(8),n=[],l=[];for(let c=0;c<r;c+=1)n[c]=!!t.next(),l[c]=!!t.next();if(r>0)for(let c=r;c<8;c+=1)t.read(2);let f=[],p=[];for(let c=0;c<r;c+=1)n[c]&&(f[c]=cn(t)),l[c]&&(p[c]=t.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:n,sub_layer_level_present_flag:l,subLayerProfileTier:f,sub_layer_level_idc:p}}function yi(t){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!t.next())t.decodeExponentialGolombNumber();else{let n=8,l=Math.min(64,1<<4+(r<<1));r>1&&(n=t.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let f=0;f<l;f+=1){let p=t.decodeExponentialGolombNumber();n=(n+p+256)%256,e[r][i][f]=n}}}return e}function xi(t,e,r,i){let o=!1;e!==0&&(o=!!t.next());let n=0,l=!1,f=0,p=[],c=[],a=0,_=0,x=[],b=[],S=[],k=[];if(o){e===r&&(n=t.decodeExponentialGolombNumber()),l=!!t.next(),f=t.decodeExponentialGolombNumber();let w=e-(n+1),M=i[w],N=M.num_negative_pics+M.num_positive_pics;for(let v=0;v<=N;v+=1)p[v]=!!t.next(),p[v]?c[v]=!0:c[v]=!!t.next();let P=(1-2*Number(l))*(f+1),T=[],D=[],h=[],E=[],m=0;for(let v=0;v<M.num_negative_pics;v+=1)m-=M.delta_poc_s0_minus1[v]+1,T[v]=m;m=0;for(let v=0;v<M.num_positive_pics;v+=1)m+=M.delta_poc_s1_minus1[v]+1,D[v]=m;let y=0;if(M.num_positive_pics>0)for(let v=M.num_positive_pics-1;v>=0;v-=1)m=D[v]+P,m<0&&c[M.num_negative_pics+v]&&(h[y]=m,b[y]=p[M.num_negative_pics+v],y+=1);P<0&&c[N]&&(h[y]=P,b[y]=p[N],y+=1);for(let v=0;v<M.num_negative_pics;v+=1)m=T[v]+P,m<0&&c[v]&&(h[y]=m,b[y]=p[v],y+=1);a=y;let A=0;for(y=0;y<a;y+=1){let v=h[y];x[y]=-(v-A-1),A=v}if(y=0,M.num_negative_pics>0)for(let v=M.num_negative_pics-1;v>=0;v-=1)m=T[v]+P,m>0&&c[v]&&(E[y]=m,k[y]=p[v],y+=1);P>0&&c[N]&&(E[y]=P,k[y]=p[N],y+=1);for(let v=0;v<M.num_positive_pics;v+=1)m=D[v]+P,m>0&&c[M.num_negative_pics+v]&&(E[y]=m,k[y]=p[M.num_negative_pics+v],y+=1);for(_=y,A=0,y=0;y<_;y+=1){let v=E[y];S[y]=v-A-1,A=v}}else{a=t.decodeExponentialGolombNumber(),_=t.decodeExponentialGolombNumber();for(let w=0;w<a;w+=1)x[w]=t.decodeExponentialGolombNumber(),b[w]=!!t.next();for(let w=0;w<_;w+=1)S[w]=t.decodeExponentialGolombNumber(),k[w]=!!t.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:n,delta_rps_sign:l,abs_delta_rps_minus1:f,used_by_curr_pic_flag:p,use_delta_flag:c,num_negative_pics:a,num_positive_pics:_,delta_poc_s0_minus1:x,used_by_curr_pic_s0_flag:b,delta_poc_s1_minus1:S,used_by_curr_pic_s1_flag:k}}var wi={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function Si(t,e){let r=!!t.next(),i,o,n;r&&(i=t.read(8),i===wi.Extended&&(o=t.read(16),n=t.read(16)));let l=!!t.next(),f;l&&(f=!!t.next());let p=!!t.next(),c,a,_,x,b,S;p&&(c=t.read(3),a=!!t.next(),_=!!t.next(),_&&(x=t.read(8),b=t.read(8),S=t.read(8)));let k=!!t.next(),w,M;k&&(w=t.decodeExponentialGolombNumber(),M=t.decodeExponentialGolombNumber());let N=!!t.next(),P=!!t.next(),T=!!t.next(),D=!!t.next(),h,E,m,y;D&&(h=t.decodeExponentialGolombNumber(),E=t.decodeExponentialGolombNumber(),m=t.decodeExponentialGolombNumber(),y=t.decodeExponentialGolombNumber());let A=!!t.next(),v,$,O,q,ie,Z;A&&(v=t.read(32),$=t.read(32),O=!!t.next(),O&&(q=t.decodeExponentialGolombNumber()),ie=!!t.next(),ie&&(Z=hn(t,!0,e)));let me=!!t.next(),B,C,I,z,V,le,ae,R;return me&&(B=!!t.next(),C=!!t.next(),I=!!t.next(),z=t.decodeExponentialGolombNumber(),V=t.decodeExponentialGolombNumber(),le=t.decodeExponentialGolombNumber(),ae=t.decodeExponentialGolombNumber(),R=t.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:n,overscan_info_present_flag:l,overscan_appropriate_flag:f,video_signal_type_present_flag:p,video_format:c,video_full_range_flag:a,colour_description_present_flag:_,colour_primaries:x,transfer_characteristics:b,matrix_coeffs:S,chroma_loc_info_present_flag:k,chroma_sample_loc_type_top_field:w,chroma_sample_loc_type_bottom_field:M,neutral_chroma_indication_flag:N,field_seq_flag:P,frame_field_info_present_flag:T,default_display_window_flag:D,def_disp_win_left_offset:h,def_disp_win_right_offset:E,def_disp_win_top_offset:m,def_disp_win_bottom_offset:y,vui_timing_info_present_flag:A,vui_num_units_in_tick:v,vui_time_scale:$,vui_poc_proportional_to_timing_flag:O,vui_num_ticks_poc_diff_one_minus1:q,vui_hrd_parameters_present_flag:ie,vui_hrd_parameters:Z,bitstream_restriction_flag:me,tiles_fixed_structure_flag:B,motion_vectors_over_pic_boundaries_flag:C,restricted_ref_pic_lists_flag:I,min_spatial_segmentation_idc:z,max_bytes_per_pic_denom:V,max_bits_per_min_cu_denom:le,log2_max_mv_length_horizontal:ae,log2_max_mv_length_vertical:R}}function hn(t,e,r){let i,o,n,l,f,p,c,a,_,x,b,S,k;e&&(i=!!t.next(),o=!!t.next(),(i||o)&&(n=!!t.next(),n&&(l=t.read(8),f=t.read(5),p=!!t.next(),c=t.read(5)),a=t.read(4),_=t.read(4),n&&(x=t.read(4)),b=t.read(5),S=t.read(5),k=t.read(5)));let w=[],M=[],N=[],P=[],T=[],D=[],h=[];for(let E=0;E<=r;E+=1)w[E]=!!t.next(),w[E]||(M[E]=!!t.next()),M[E]?N[E]=t.decodeExponentialGolombNumber():P[E]=!!t.next(),P[E]||(T[E]=t.decodeExponentialGolombNumber()),i&&(D[E]=un(t,E,pn(T[E]))),o&&(h[E]=un(t,E,pn(T[E])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:n,tick_divisor_minus2:l,du_cpb_removal_delay_increment_length_minus1:f,sub_pic_cpb_params_in_pic_timing_sei_flag:p,dpb_output_delay_du_length_minus1:c,bit_rate_scale:a,cpb_size_scale:_,cpb_size_du_scale:x,initial_cpb_removal_delay_length_minus1:b,au_cpb_removal_delay_length_minus1:S,dpb_output_delay_length_minus1:k,fixed_pic_rate_general_flag:w,fixed_pic_rate_within_cvs_flag:M,elemental_duration_in_tc_minus1:N,low_delay_hrd_flag:P,cpb_cnt_minus1:T,nalHrdParameters:D,vclHrdParameters:h}}function un(t,e,r){let i=[],o=[],n=[],l=[],f=[];for(let p=0;p<r;p+=1)i[p]=t.decodeExponentialGolombNumber(),o[p]=t.decodeExponentialGolombNumber(),e>0&&(f[p]=!!t.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:n,bit_rate_du_value_minus1:l,cbr_flag:f}}function pn(t){return t+1}function Ei(t){let e,r,i,o=0;for(let n of _t(t)){let l=bi(n),f={...l,data:n,rbsp:n.subarray(2)};switch(l.nal_unit_type){case 32:e=f;break;case 33:r=f;break;case 34:i=f;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function ki(t){return{inter_view_mv_vert_constraint_flag:!!t.next()}}function Ti(t){let e=[],r=[];e[0]=!!t.next(),r[0]=!!t.next();let i=t.decodeExponentialGolombNumber(),o=!!t.next(),n=!!t.next(),l=!!t.next(),f=!!t.next();e[1]=!!t.next(),r[1]=!!t.next();let p=!!t.next(),c=t.decodeExponentialGolombNumber(),a=!!t.next(),_=!!t.next(),x=!!t.next(),b=!!t.next(),S=!!t.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:n,vsp_mc_enabled_flag:l,dbbp_enabled_flag:f,tex_mc_enabled_flag:p,log2_texmc_sub_pb_size_minus3:c,intra_contour_enabled_flag:a,intra_dc_only_wedge_enabled_flag:_,cqt_cu_part_pred_enabled_flag:x,inter_dc_only_enabled_flag:b,skip_intra_enabled_flag:S}}function mn(t){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=Ei(t),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:n,profile_idc:l,profileCompatibilitySet:f,constraintSet:p},general_level_idc:c}}=vi(e.rbsp),{chroma_format_idc:a,pic_width_in_luma_samples:_,pic_height_in_luma_samples:x,conf_win_left_offset:b=0,conf_win_right_offset:S=0,conf_win_top_offset:k=0,conf_win_bottom_offset:w=0}=_i(r.rbsp),M=mi(a),N=gi(a),P=_-M*(b+S),T=x-N*(k+w);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:l,generalProfileCompatibilitySet:f,generalTierFlag:n,generalLevelIndex:c,generalConstraintSet:p,encodedWidth:_,encodedHeight:x,cropLeft:b,cropRight:S,cropTop:k,cropBottom:w,croppedWidth:P,croppedHeight:T}}function Wt(t){return t.toString(16).toUpperCase()}function xt(t){return t.toString(16).toUpperCase().padStart(2,"0")}function Ve(t){return t.toString(10).padStart(2,"0")}var wt=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new Xe(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[n=0],max_frame_width_minus_1:l,max_frame_height_minus_1:f,color_config:{BitDepth:p,mono_chrome:c,subsampling_x:a,subsampling_y:_,chroma_sample_position:x,color_description_present_flag:b}}=i,S,k,w,M;b?{color_primaries:S,transfer_characteristics:k,matrix_coefficients:w,color_range:M}=i.color_config:(S=Xe.ColorPrimaries.Bt709,k=Xe.TransferCharacteristics.Bt709,w=Xe.MatrixCoefficients.Bt709,M=!1);let N=l+1,P=f+1;this.#t(N,P);let T=["av01",o.toString(16),Ve(n)+(i.seq_tier[0]?"H":"M"),Ve(p),c?"1":"0",(a?"1":"0")+(_?"1":"0")+x.toString(),Ve(S),Ve(k),Ve(w),M?"1":"0"].join(".");this.#n={codec:T,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var Qe=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var St=class extends Qe{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:n,croppedHeight:l}=yt(e);return this.#e(n,l),{codec:"avc1."+xt(r)+xt(i)+xt(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Et=class extends Qe{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:n,generalLevelIndex:l,generalConstraintSet:f,croppedWidth:p,croppedHeight:c}=mn(e);return this.#e(p,c),{codec:["hev1",["","A","B","C"][r]+i.toString(),Wt(an(o,0)),(n?"H":"L")+l.toString(),...Array.from(f,Wt)].join("."),codedWidth:p,codedHeight:c,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var kt=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var Je=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var gn=Symbol("undefined"),Ze=class extends Je{#e=gn;addEventListener(e){return this.#e!==gn&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var Tt=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var Ct=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(n=>{n?i(n):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var bn=new Tt(()=>new Ct,4),Fe=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#d=0;get framesSkipped(){return this.#d}#p=new Ze;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#c;#f;#v=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#c&&(this.#c.close(),this.#d+=1),this.#c=o;return}this.#y(o)},error:o=>{this.#_(o)}}),this.#e){case Be.H264:this.#n=new St(this.#u,this.#h,this.#i);break;case Be.H265:this.#n=new Et(this.#u,this.#h,this.#i);break;case Be.AV1:this.#n=new wt(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new vt({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#x()}#_(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#y(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#c){let r=this.#c;this.#c=void 0,await this.#y(r)}this.#m=!1}catch(r){this.#_(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#x=()=>{this.#s>0&&(this.#a+=1,this.#d+=this.#s-1,this.#s=0),this.#v=requestAnimationFrame(this.#x)};async snapshot(){let e=this.#f;if(!e)return;let r=await bn.borrow(),i=await r.capture(e);return bn.return(r),i}dispose(){cancelAnimationFrame(this.#v),this.#u.state!=="closed"&&this.#u.close(),this.#c?.close(),this.#f?.close()}};var et=Oe(yn(),1),Hn=Oe(Dn(),1);var Pi={},lt,In=!1,Gt=[],Lt=0,zt=new Map;function Ci(t,e){return zt.set(t,e),{dispose(){zt.delete(t)}}}var At=class extends kt{streamId;#e=new Je;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(Ci(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){lt.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),lt.postMessage({type:"release",renderStateId:this.streamId})}};function Un(){if(lt||(lt=new Worker(new URL("./worker.js",Pi.url),{type:"module"}),lt.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":In=!0;for(let r of Gt)r.resolve(new At(Lt)),Lt+=1;Gt.length=0;break;case"pictureReady":zt.get(e.renderStateId)?.(e);break}})),!In){let e=new Re;return Gt.push(e),e.promise}let t=new At(Lt);return Lt+=1,Promise.resolve(t)}var Li=()=>{};function tt(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var Bn=class{static capabilities={h264:{maxProfile:ln.Baseline,maxLevel:dn.Level4}};#e;get renderer(){return this.#e}#t=new Ze;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=tt(),this.#l=new vt({write:async r=>{switch(r.type){case"configuration":await this.#d(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#d(e){if(this.dispose(),this.#a=new Re,!this.#s){let S=tt(),k={failIfMajorPerformanceCaveat:!0},w=S.getContext("webgl2",k)||S.getContext("webgl",k);this.#s=Hn.default.attach(this.#e,{webGL:!!w})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:n,cropLeft:l,cropTop:f}=yt(e);this.#i=o,this.#n=n,this.#t.fire({width:o,height:n});let p=r/2,c=i/2,a=et.default.format({width:r,height:i,chromaWidth:p,chromaHeight:c,cropLeft:l,cropTop:f,cropWidth:o,cropHeight:n,displayWidth:o,displayHeight:n}),_=await Un();this.#a.resolve(_);let x=r*i,b=x+p*c;_.onPictureReady(({data:S})=>{this.#o+=1;let k=new Uint8Array(S),w=et.default.frame(a,et.default.lumaPlane(a,k,r,0),et.default.chromaPlane(a,k,p,x),et.default.chromaPlane(a,k,p,b));this.#s.drawFrame(w)}),_.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Li),this.#a=void 0}};var nt=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=tt()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var it=class extends nt{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var Ai=Promise.resolve();function Fn(t,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return t.getContext("webgl2",r)||t.getContext("webgl",r)}var We=class t extends nt{static vertexShaderSource=`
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
`;static get isSupported(){let e=tt();return!!Fn(e)}#e;constructor(e,r){super(e);let i=Fn(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,t.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let n=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(n,t.fragmentShaderSource),i.compileShader(n),!i.getShaderParameter(n,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(n));let l=i.createProgram();if(i.attachShader(l,o),i.attachShader(l,n),i.linkProgram(l),!i.getProgramParameter(l,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(l));i.useProgram(l);let f=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,f),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let p=i.getAttribLocation(l,"xy");i.vertexAttribPointer(p,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(p);let c=i.createTexture();i.bindTexture(i.TEXTURE_2D,c),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),Ai}};var pe=$e("react"),ot="/dsh-go-bridge/api",Mi="/dsh-go-bridge/ws";async function Wn(t){let e=await fetch(`${ot}${t}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function ke(t,e={}){let r=await fetch(`${ot}${t}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var xe=null,ct=!1,he=null,rt=null,Ye=0,Ot=new Set,Rt=new Set,Xt=new Set;function dt(){for(let t of Ot)t()}function _e(t){xe=t,dt()}function Yt(){if(typeof window>"u"||Ye<=0||he&&(he.readyState===WebSocket.OPEN||he.readyState===WebSocket.CONNECTING))return;let t=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${t}//${location.host}${Mi}`);e.binaryType="arraybuffer",he=e,e.onopen=()=>{ct=!0,dt()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of Rt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)xe=i.state,dt();else if(i.type==="control-rejected"&&i.message)for(let o of Xt)o(i.message)}catch{}},e.onclose=()=>{he===e&&(he=null),ct=!1,dt(),Ye>0&&rt===null&&(rt=window.setTimeout(()=>{rt=null,Yt()},1200))},e.onerror=()=>{e.close()}}function Ni(){if(he){try{he.close()}catch{}he=null}Yt()}function Di(){return Ye+=1,Ye===1&&(Wn("/state").then(t=>{xe=t,dt()}).catch(()=>{}),Yt()),()=>{Ye=Math.max(0,Ye-1),Ye===0&&(rt!==null&&(window.clearTimeout(rt),rt=null),he?.close(),he=null,ct=!1)}}function Ii(t){return Rt.add(t),()=>{Rt.delete(t)}}function Mt(t={}){let[e,r]=(0,pe.useState)(xe),[i,o]=(0,pe.useState)(ct),{onControlRejected:n}=t;(0,pe.useEffect)(()=>{let h=()=>{r(xe),o(ct)};Ot.add(h),h();let E=Di();return()=>{Ot.delete(h),E()}},[]),(0,pe.useEffect)(()=>{if(n)return Xt.add(n),()=>{Xt.delete(n)}},[n]);let l=(0,pe.useCallback)(async()=>{let h=await Wn("/state");return _e(h),h},[]),f=(0,pe.useCallback)(async()=>{let h=await ke("/connect");return _e(h),h},[]),p=(0,pe.useCallback)(async()=>{let h=await ke("/disconnect");return _e(h),h},[]),c=(0,pe.useCallback)(async()=>{let h=await ke("/reconnect");return _e(h),h},[]),a=(0,pe.useCallback)(async()=>{let h=await ke("/screen/retry");return _e(h),h},[]),_=(0,pe.useCallback)(async(h="other")=>ke("/phone-run-end",{completion:h}),[]),x=(0,pe.useCallback)(async(h,E=!0)=>{let m=await ke("/pair/usb",{...h?{serial:h}:{},enableWireless:E});return _e(m),m},[]),b=(0,pe.useCallback)(async(h,E)=>{let m=await ke("/pair/wireless",{pairAddress:h.trim(),pairingCode:E.trim()});return _e(m),m},[]),S=(0,pe.useCallback)(async(h={})=>{let E=await ke("/unpair",{revokeOnPhone:h.revokeOnPhone??!0,...h.bridgeInstanceId?{bridgeInstanceId:h.bridgeInstanceId}:{}});return _e(E),E},[]),k=(0,pe.useCallback)(h=>{he&&he.readyState===WebSocket.OPEN&&he.send(JSON.stringify({type:"control",command:h}))},[]),w=(0,pe.useCallback)(()=>{he&&he.readyState===WebSocket.OPEN&&he.send(JSON.stringify({type:"request-keyframe"}))},[]),M=(0,pe.useCallback)(async h=>{xe&&_e({...xe,controlMode:h,handoffAlert:h==="takeover"?null:xe.handoffAlert}),he&&he.readyState===WebSocket.OPEN?he.send(JSON.stringify({type:"set-control-mode",mode:h})):await ke("/control-mode",{mode:h})},[]),N=(0,pe.useCallback)(async h=>{let E=await ke("/tool-scope",{scope:h});E.state?_e(E.state):xe&&_e({...xe,toolScope:h})},[]),P=(0,pe.useCallback)(async h=>{let E=await ke("/quality",{preset:h});E.state&&_e(E.state)},[]),T=(0,pe.useCallback)(async h=>{xe&&_e({...xe,audioMode:h,audioError:null});let E=await ke("/audio",{mode:h});E.state&&_e(E.state)},[]),D=(0,pe.useCallback)(async h=>{await ke("/display",{displayId:h}),xe&&_e({...xe,activeDisplayId:h,displayFallbackAlert:null})},[]);return{state:e,wsConnected:i,registerFrameHandler:Ii,refreshState:l,connect:f,disconnect:p,reconnect:c,retryScreen:a,endPhoneRun:_,pairUsb:x,pairWireless:b,unpair:S,sendControl:k,requestKeyframe:w,softReconnectWs:Ni,switchControlMode:M,setToolScope:N,setQualityPreset:P,setAudioMode:T,setActiveDisplay:D}}var Ui=4;function Gn(t,e){let r=t>e,i=78,o=t>0&&e>0?t/e:r?20/9:9/20,n=typeof screen<"u"?Math.max(480,screen.availWidth-80):1280,l=typeof screen<"u"?Math.max(360,screen.availHeight-80):760;if(r){let a=Math.min(820,n),_=Math.round(a/o),x=Math.min(l,Math.max(280,_+i)),b=Math.min(n,Math.round((x-i)*o));return{width:Math.max(460,b+16),height:x}}let f=Math.min(760,l),p=Math.max(360,f-i);return{width:Math.min(n,Math.max(300,Math.round(p*o)+16)),height:f}}function Bi(t){try{let e=window.getComputedStyle(document.documentElement),r=[];for(let l=0;l<e.length;l++){let f=e[l];if(f.startsWith("--dsw-")||f.startsWith("--dsh-")){let p=e.getPropertyValue(f).trim();p&&r.push(`${f}: ${p};`)}}let i=document.documentElement.getAttribute("data-theme"),o=document.documentElement.getAttribute("data-color-scheme");i&&t.documentElement.setAttribute("data-theme",i),o&&t.documentElement.setAttribute("data-color-scheme",o),document.documentElement.className&&(t.documentElement.className=document.documentElement.className);let n=t.createElement("style");n.textContent=(r.length>0?`:root { ${r.join(" ")} }
`:"")+`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: var(--dsw-alias-bg-base, #111318); color: var(--dsw-alias-label-primary, #f2f4f8); }
`+gt,t.head.appendChild(n)}catch{let e=t.createElement("style");e.textContent=`html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #111318; color: #f2f4f8; }
`+gt,t.head.appendChild(e)}}function jt(){if(typeof window>"u")return!1;let t=window.documentPictureInPicture;return!!(t&&typeof t.requestWindow=="function")}async function zn(t){let e=Gn(t.initialDims.width,t.initialDims.height),r=window.documentPictureInPicture,i=null;if(r&&typeof r.requestWindow=="function"?i=await r.requestWindow({width:e.width,height:e.height}):i=window.open("","dsh-go-bridge-phone-pip",`popup=yes,width=${e.width},height=${e.height},resizable=yes,scrollbars=no`),!i||!i.document)throw new Error("\u6D4F\u89C8\u5668\u62E6\u622A\u4E86\u72EC\u7ACB\u60AC\u6D6E\u5C0F\u7A97\uFF0C\u8BF7\u5141\u8BB8\u5F39\u51FA\u7A97\u53E3\u6216\u4F7F\u7528\u9875\u5185\u60AC\u6D6E\u7A97");let o=i.document;o.title=`${t.deviceTitle||"\u624B\u673A\u5C4F\u5E55"} - DSH Go`,o.body.innerHTML="",Bi(o);let n=t.controlMode,l=t.qualityPreset,f=t.audioMode,p=t.activeDisplayId,c=null,a=!0,_={...t.initialDims},x=_.width>_.height,b=null,S=0,k=!1,w=o.createElement("div");w.className="dshgb-panel dshgb-pip-root";let M=o.createElement("div");M.className="dshgb-topbar";let N=o.createElement("div");N.style.cssText="display:flex;align-items:center;gap:6px;min-width:0;flex:1;";let P=o.createElement("span");P.style.cssText="font-weight:600;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;",P.textContent=t.deviceTitle||"\u624B\u673A\u5C4F\u5E55";let T=o.createElement("span");T.className="dshgb-status-pill ready",T.textContent="\u7B49\u5F85\u89C6\u9891\u2026",N.append(P,T);let D=o.createElement("div");D.style.cssText="display:flex;align-items:center;gap:4px;flex-shrink:0;";let h=o.createElement("select");h.className="dshgb-quality-select",h.setAttribute("aria-label","\u753B\u9762\u5E27\u7387\u6863\u4F4D");for(let[u,G]of[["high","60fps"],["balanced","30fps"],["low","15fps"]]){let X=o.createElement("option");X.value=u,X.textContent=G,u===l&&(X.selected=!0),h.appendChild(X)}h.addEventListener("change",()=>{let u=h.value;l=u,t.onChangeQuality(u)});let E=o.createElement("select");E.className="dshgb-quality-select",E.setAttribute("aria-label","\u58F0\u97F3\u8F93\u51FA\u6A21\u5F0F"),E.title="\u58F0\u97F3\u8F93\u51FA\uFF08\u4EC5\u624B\u673A / \u4EC5\u7535\u8111 / \u4E24\u8FB9\u540C\u65F6 / \u4E24\u8FB9\u9759\u97F3\uFF09";for(let[u,G]of[["phone-only","\u4EC5\u624B\u673A\u58F0"],["pc-only","\u4EC5\u7535\u8111\u58F0"],["both","\u53CC\u7AEF\u540C\u65F6\u58F0"],["mute-all","\u4E24\u8FB9\u9759\u97F3"]]){let X=o.createElement("option");X.value=u,X.textContent=G,u===f&&(X.selected=!0),E.appendChild(X)}E.addEventListener("change",()=>{let u=E.value;f=u,t.onChangeAudioMode(u)});let m=o.createElement("button");m.type="button",m.className=`dshgb-ghost-btn ${n==="takeover"?"active":""}`,m.textContent=n==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",m.addEventListener("click",()=>{let u=n==="takeover"?"view-only":"takeover";n=u,C(),t.onSwitchControlMode(u)});let y=o.createElement("button");y.type="button",y.className="dshgb-ghost-btn",y.title="\u5173\u95ED\u7F6E\u9876\u5C0F\u7A97\u5E76\u6536\u56DE\u4FA7\u8FB9\u680F",y.textContent="\u6536\u56DE",y.addEventListener("click",()=>{Pe(!0)}),D.append(E,h,m,y),M.append(N,D);let A=o.createElement("div");A.className="dshgb-stage-wrap",A.style.padding="6px 8px 4px";let v=o.createElement("div");v.tabIndex=0,v.className=`dshgb-screen-stage ${n==="takeover"?"takeover":""}`,v.style.cssText="user-select:none;-webkit-user-select:none;touch-action:none;outline:none;";let $=o.createElement("canvas");$.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let O=o.createElement("img");O.draggable=!1,O.alt="\u624B\u673A\u753B\u9762",O.style.cssText="display:none;width:100%;height:100%;object-fit:contain;pointer-events:none;";let q=o.createElement("div");q.style.cssText="font-size:12.5px;color:var(--dsw-alias-label-secondary, #9ca3af);",q.textContent="\u6B63\u5728\u540C\u6B65\u624B\u673A\u89C6\u9891\u6D41\u2026",v.append($,O,q),A.appendChild(v);let ie=o.createElement("div");ie.className="dshgb-bottombar";let Z=(u,G)=>{let X=o.createElement("button");return X.type="button",X.className="dshgb-bottom-btn",X.textContent=u,X.addEventListener("click",G),X},me=u=>{n!=="takeover"&&(n="takeover",C(),t.onSwitchControlMode("takeover")),t.onSendControl({type:"key",keyCode:u})},B=Z("\u606F\u5C4F",()=>{a=!a,B.textContent=a?"\u606F\u5C4F":"\u5524\u9192",t.onSendControl({type:"screen-power",on:a})});ie.append(Z("\u8FD4\u56DE",()=>me(4)),Z("\u4E3B\u9875",()=>me(3)),Z("\u591A\u4EFB\u52A1",()=>me(187)),B,Z("\u622A\u56FE",()=>{let u=`${window.location.origin}${ot}/screenshot.png?displayId=${p}&t=${Date.now()}`,G=document.createElement("a");G.href=u,G.download=`phone-screen-${Date.now()}.png`,G.target="_blank",G.click()})),w.append(M,A,ie),o.body.appendChild(w);function C(){m.textContent=n==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1",m.className=`dshgb-ghost-btn ${n==="takeover"?"active":""}`,v.className=`dshgb-screen-stage ${n==="takeover"?"takeover":""}`,v.style.cursor=n==="takeover"?"pointer":"default"}C();let I=null,z=null,V=null,le=0,ae=performance.now();function R(){let u=I;if(I=null,!!u){try{u.disposeSize?.()}catch{}try{u.writer.releaseLock()}catch{}try{u.decoder.dispose()}catch{}}}function re(){V&&(URL.revokeObjectURL(V),V=null),O.style.display="none"}function ne(u,G){if(u<=0||G<=0)return;_={width:u,height:G};let X=u>G;if(X!==x){x=X;let de=Gn(u,G);try{i?.resizeTo(de.width,de.height)}catch{}}}function Q(){if(!Fe.isSupported)return null;try{let u=We.isSupported?new We($,!1):new it($),G=new Fe({codec:Be.H264,renderer:u}),X=G.sizeChanged(({width:fe,height:g})=>{ne(fe,g)}),de=G.writable.getWriter();return I={decoder:G,writer:de,configured:!1,waitingForKeyframe:!0,disposeSize:typeof X=="function"?X:void 0},I}catch{return null}}function ee(){R();let u=Q();u&&z&&(u.configured=!0,u.waitingForKeyframe=!0,u.writer.write({type:"configuration",data:z.slice()}).catch(()=>R())),t.onRequestKeyframe()}let Te=t.registerFrameHandler(u=>{if(k||u.byteLength===0)return;let G=new DataView(u),X=G.getUint8(0);if(u.byteLength===1&&X===Ui||u.byteLength<=14)return;let de=G.getUint32(1,!1),fe=G.getUint32(5,!1),g=G.getUint8(13),j=new Uint8Array(u,14),te=performance.now();if(X===1){let Y=de>0&&fe>0&&(de!==_.width||fe!==_.height);ne(de,fe);let F=j.slice(),ce=!z||z.byteLength!==F.byteLength||z.some((oe,be)=>oe!==F[be]);if(z=F,(Y||ce||!I)&&(R(),Q()),!I)return;I.configured=!0,I.waitingForKeyframe=!0,re(),q.style.display="none",$.style.display="block",I.writer.write({type:"configuration",data:F}).catch(()=>ee());return}if(X===3){ne(de,fe);let Y=g===2?"image/jpeg":g===3?"image/webp":"image/png",F=URL.createObjectURL(new Blob([j.slice()],{type:Y}));V&&URL.revokeObjectURL(V),V=F,O.src=F,$.style.display="none",q.style.display="none",O.style.display="block",T.textContent="\u9759\u5E27\u6A21\u5F0F";return}if(X===2){let Y=(g&1)!==0,F=I;if(!F){if(F=Q(),!F)return;if(z)F.configured=!0,F.waitingForKeyframe=!0,F.writer.write({type:"configuration",data:z.slice()}).catch(()=>ee());else{t.onRequestKeyframe();return}}if(F.waitingForKeyframe){if(!Y)return;F.waitingForKeyframe=!1}re(),q.style.display="none",$.style.display="block";let ce=BigInt(Math.round(te))*1000n;if(F.writer.write({type:"data",keyframe:Y,pts:ce,data:j.slice()}).catch(()=>ee()),le+=1,te-ae>=1e3){let oe=Math.round(le*1e3/(te-ae));T.textContent=`${oe}fps${c!==null?` \xB7 ${c}ms`:""}`,le=0,ae=te}}});function we(u,G){let X=v.getBoundingClientRect(),{width:de,height:fe}=_;if(X.width<=0||X.height<=0||de<=0||fe<=0)return null;let g=Math.min(X.width/de,X.height/fe),j=de*g,te=fe*g,Y=X.left+(X.width-j)/2,F=X.top+(X.height-te)/2;return{x:Math.max(0,Math.min(de-1,Math.round((u-Y)/g))),y:Math.max(0,Math.min(fe-1,Math.round((G-F)/g))),width:de,height:fe}}v.addEventListener("contextmenu",u=>{n==="takeover"&&u.preventDefault()}),v.addEventListener("pointerdown",u=>{if(v.focus(),u.button===2){n==="takeover"&&(u.preventDefault(),t.onSendControl({type:"key",keyCode:4}));return}if(u.button!==0||n!=="takeover")return;let G=we(u.clientX,u.clientY);G&&(v.setPointerCapture(u.pointerId),b=u.pointerId,t.onSendControl({type:"touch-down",pointerId:u.pointerId,...G}))}),v.addEventListener("pointermove",u=>{if(n!=="takeover"||b!==u.pointerId)return;let G=performance.now();if(G-S<14)return;S=G;let X=we(u.clientX,u.clientY);X&&t.onSendControl({type:"touch-move",pointerId:u.pointerId,...X})});let Le=u=>{if(b!==u.pointerId)return;if(b=null,v.hasPointerCapture(u.pointerId))try{v.releasePointerCapture(u.pointerId)}catch{}if(n!=="takeover")return;let G=we(u.clientX,u.clientY);G&&t.onSendControl({type:"touch-up",pointerId:u.pointerId,...G})};v.addEventListener("pointerup",Le),v.addEventListener("pointercancel",Le),v.addEventListener("wheel",u=>{if(n!=="takeover")return;let G=we(u.clientX,u.clientY);G&&(u.preventDefault(),t.onSendControl({type:"scroll",...G,deltaX:Math.max(-1,Math.min(1,-u.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-u.deltaY/120))}))},{passive:!1}),v.addEventListener("keydown",u=>{if(u.ctrlKey&&u.shiftKey&&u.key.toLowerCase()==="t"){u.preventDefault();let G=n==="takeover"?"view-only":"takeover";n=G,C(),t.onSwitchControlMode(G);return}n!=="takeover"||u.isComposing||(u.key==="Backspace"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:67})):u.key==="Enter"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:66})):u.key==="Escape"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:4})):u.key==="ArrowUp"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:19})):u.key==="ArrowDown"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:20})):u.key==="ArrowLeft"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:21})):u.key==="ArrowRight"?(u.preventDefault(),t.onSendControl({type:"key",keyCode:22})):u.key.length===1&&!u.ctrlKey&&!u.metaKey&&!u.altKey&&(u.preventDefault(),t.onSendControl({type:"text",text:u.key})))}),v.addEventListener("paste",u=>{if(n!=="takeover")return;let G=u.clipboardData?.getData("text");G&&(u.preventDefault(),t.onSendControl({type:"clipboard-set",text:G,paste:!0}))});function Pe(u){if(!k){if(k=!0,Te(),R(),re(),u&&i&&!i.closed)try{i.close()}catch{}t.onClose()}}return i.addEventListener("pagehide",()=>Pe(!1),{once:!0}),i.addEventListener("beforeunload",()=>Pe(!1),{once:!0}),t.onRequestKeyframe(),{window:i,updateMeta(u){k||(u.deviceTitle&&(P.textContent=u.deviceTitle,o.title=`${u.deviceTitle} - DSH Go`),u.controlMode&&u.controlMode!==n&&(n=u.controlMode,C()),u.qualityPreset&&u.qualityPreset!==l&&(l=u.qualityPreset,h.value=u.qualityPreset),u.audioMode&&u.audioMode!==f&&(f=u.audioMode,E.value=u.audioMode),typeof u.activeDisplayId=="number"&&(p=u.activeDisplayId),u.rttMs!==void 0&&(c=u.rttMs))},close(){Pe(!0)}}}var H=Oe($e("react"),1);var Hi=4,Fi=1e3,Wi=4e3,Gi=8e3;function zi(t){return t===2?"image/jpeg":t===3?"image/webp":"image/png"}function On(t){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,onRequestKeyframe:n,onSoftReconnect:l,onRetryScreen:f,onFpsChange:p,onDimensionsChange:c,state:a,activeDisplayId:_,activeScreenTransport:x,scrcpyAvailable:b=!0,scrcpyServerPath:S,scrcpyAvailableReason:k,screenError:w,statusDetail:M}=t,N=(0,H.useRef)(null),P=(0,H.useRef)(null),T=(0,H.useRef)(null),D=(0,H.useRef)(null),h=(0,H.useRef)(null),E=(0,H.useRef)({width:1080,height:2400}),m=(0,H.useRef)(null),y=(0,H.useRef)(0),A=(0,H.useRef)(0),v=(0,H.useRef)({count:0,lastMark:performance.now()}),$=(0,H.useRef)(null),O=(0,H.useRef)(!1),[q,ie]=(0,H.useState)(!1),[Z,me]=(0,H.useState)(null),[B,C]=(0,H.useState)(!1),[I,z]=(0,H.useState)(!1),[V,le]=(0,H.useState)(!1),[ae,R]=(0,H.useState)({width:1080,height:2400});(0,H.useEffect)(()=>{c?.(ae)},[c,ae]);let re=q||Z!==null,ne=(0,H.useCallback)(()=>{h.current&&(URL.revokeObjectURL(h.current),h.current=null),me(null)},[]),Q=(0,H.useCallback)(()=>{let g=T.current;if(T.current=null,!!g){try{g.disposeSizeListener?.()}catch{}try{g.writer.releaseLock()}catch{}try{g.decoder.dispose()}catch{}}},[]),ee=(0,H.useCallback)(()=>{let g=P.current;if(!g||!Fe.isSupported)return null;try{let j=We.isSupported?new We(g,!1):new it(g),te=new Fe({codec:Be.H264,renderer:j}),Y=te.sizeChanged(({width:oe,height:be})=>{oe>0&&be>0&&(E.current={width:oe,height:be},R(ye=>ye.width===oe&&ye.height===be?ye:{width:oe,height:be}))}),F=te.writable.getWriter(),ce={decoder:te,writer:F,configured:!1,waitingForKeyframe:!0,disposeSizeListener:typeof Y=="function"?Y:void 0};return T.current=ce,ce}catch{return null}},[]),Te=(0,H.useCallback)(()=>{if(!O.current){O.current=!0;try{Q();let g=ee(),j=D.current;g&&j&&j.byteLength>0&&(g.configured=!0,g.waitingForKeyframe=!0,g.writer.write({type:"configuration",data:j.slice()}).catch(()=>{Q()})),n()}finally{O.current=!1}}},[ee,Q,n]);(0,H.useEffect)(()=>{let g=e(j=>{if(j.byteLength===0)return;let te=performance.now(),Y=new DataView(j),F=Y.getUint8(0);if(j.byteLength===1&&F===Hi){A.current=te;return}if(j.byteLength<=14||F===5)return;A.current=te;let ce=Y.getUint32(1,!1),oe=Y.getUint32(5,!1),be=Y.getUint8(13),ye=new Uint8Array(j,14);if(F===1){let ue=E.current,W=ce>0&&oe>0&&(ce!==ue.width||oe!==ue.height);ce>0&&oe>0&&(E.current={width:ce,height:oe},R({width:ce,height:oe}));let se=D.current,Se=ye.slice(),Ge=!se||se.byteLength!==Se.byteLength||se.some((Ce,Ae)=>Ce!==Se[Ae]);D.current=Se,(W||Ge||!T.current)&&(Q(),ee());let ve=T.current;if(!ve)return;ve.configured=!0,ve.waitingForKeyframe=!0,ne(),C(!1),ie(!0),ve.writer.write({type:"configuration",data:Se}).catch(()=>{Te()});return}if(F===3){ce>0&&oe>0&&(E.current={width:ce,height:oe},R({width:ce,height:oe}));let ue=zi(be),W=new Blob([ye.slice()],{type:ue}),se=URL.createObjectURL(W);if(h.current&&URL.revokeObjectURL(h.current),h.current=se,me(se),C(!1),ie(!1),v.current.count+=1,te-v.current.lastMark>=1e3){let Se=Math.max(1,Math.round(v.current.count*1e3/(te-v.current.lastMark)));p?.(Se),v.current={count:0,lastMark:te}}return}if(F===2){let ue=(be&1)!==0,W=T.current;if(!W){if(W=ee(),!W)return;if(D.current)W.configured=!0,W.waitingForKeyframe=!0,W.writer.write({type:"configuration",data:D.current.slice()}).catch(()=>{Te()});else{n();return}}if(!W.configured)if(D.current)W.configured=!0,W.waitingForKeyframe=!0,W.writer.write({type:"configuration",data:D.current.slice()}).catch(()=>{Te()});else{n();return}if(W.waitingForKeyframe){if(!ue)return;W.waitingForKeyframe=!1}ie(!0),C(!1),h.current&&ne();let se=BigInt(Math.round(te))*1000n;if(W.writer.write({type:"data",keyframe:ue,pts:se,data:ye.slice()}).catch(()=>{Te()}),v.current.count+=1,te-v.current.lastMark>=1e3){let Se=Math.round(v.current.count*1e3/(te-v.current.lastMark));p?.(Se),v.current={count:0,lastMark:te}}}});return()=>{g(),Q(),ne(),$.current!==null&&window.clearTimeout($.current)}},[ne,ee,Q,p,n,Te,e]),(0,H.useEffect)(()=>{if(a!=="ready"||re){C(!1);return}let g=window.setTimeout(()=>{C(!0)},Gi);return()=>window.clearTimeout(g)},[re,a]),(0,H.useEffect)(()=>{if(a!=="ready"){p?.(0),(a==="unpaired"||a==="revoked"||a==="disconnected")&&(Q(),ne(),D.current=null,ie(!1));return}A.current=performance.now();let g=window.setInterval(()=>{performance.now()-A.current>=Wi&&(A.current=performance.now(),p?.(0),n(),l?.())},Fi);return()=>window.clearInterval(g)},[ne,Q,p,n,l,a]),(0,H.useEffect)(()=>{r==="view-only"&&(m.current=null)},[r]);let we=(g,j)=>{let te=N.current;if(!te)return null;let Y=te.getBoundingClientRect(),{width:F,height:ce}=E.current;if(Y.width<=0||Y.height<=0||F<=0||ce<=0)return null;let oe=Math.min(Y.width/F,Y.height/ce),be=F*oe,ye=ce*oe,ue=Y.left+(Y.width-be)/2,W=Y.top+(Y.height-ye)/2,se=Math.max(0,Math.min(F-1,Math.round((g-ue)/oe))),Se=Math.max(0,Math.min(ce-1,Math.round((j-W)/oe)));return{x:se,y:Se,width:F,height:ce}},Le=()=>{z(!0),$.current!==null&&window.clearTimeout($.current),$.current=window.setTimeout(()=>z(!1),2200)},Pe=g=>{if(!re)return;if(N.current?.focus(),g.button===2){r==="takeover"&&(g.preventDefault(),i({type:"key",keyCode:4}));return}if(g.button!==0)return;if(r!=="takeover"){Le();return}let j=we(g.clientX,g.clientY);j&&(g.currentTarget.setPointerCapture(g.pointerId),m.current=g.pointerId,i({type:"touch-down",pointerId:g.pointerId,...j}))},u=g=>{if(r!=="takeover"||m.current!==g.pointerId)return;let j=performance.now();if(j-y.current<14)return;y.current=j;let te=we(g.clientX,g.clientY);te&&i({type:"touch-move",pointerId:g.pointerId,...te})},G=g=>{if(m.current!==g.pointerId)return;if(m.current=null,g.currentTarget.hasPointerCapture(g.pointerId))try{g.currentTarget.releasePointerCapture(g.pointerId)}catch{}if(r!=="takeover")return;let j=we(g.clientX,g.clientY);j&&i({type:"touch-up",pointerId:g.pointerId,...j})},X=g=>{if(!re||r!=="takeover")return;let j=we(g.clientX,g.clientY);j&&(g.preventDefault(),i({type:"scroll",...j,deltaX:Math.max(-1,Math.min(1,-g.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-g.deltaY/120))}))},de=g=>{!re||r!=="takeover"||g.ctrlKey&&g.shiftKey&&g.key.toLowerCase()==="t"||g.nativeEvent.isComposing||(g.key==="Backspace"?(g.preventDefault(),i({type:"key",keyCode:67})):g.key==="Enter"?(g.preventDefault(),i({type:"key",keyCode:66})):g.key==="Escape"?(g.preventDefault(),i({type:"key",keyCode:4})):g.key==="ArrowUp"?(g.preventDefault(),i({type:"key",keyCode:19})):g.key==="ArrowDown"?(g.preventDefault(),i({type:"key",keyCode:20})):g.key==="ArrowLeft"?(g.preventDefault(),i({type:"key",keyCode:21})):g.key==="ArrowRight"?(g.preventDefault(),i({type:"key",keyCode:22})):g.key.length===1&&!g.ctrlKey&&!g.metaKey&&!g.altKey&&(g.preventDefault(),i({type:"text",text:g.key})))},fe=g=>{if(!re||r!=="takeover")return;let j=g.clipboardData.getData("text");j&&(g.preventDefault(),i({type:"clipboard-set",text:j,paste:!0}))};return H.default.createElement("div",{ref:N,tabIndex:0,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,"data-testid":"dshgb-screen-stage","data-video-width":ae.width,"data-video-height":ae.height,style:{cursor:re&&r==="takeover"?"pointer":"default",userSelect:"none",touchAction:"none",outline:"none"},onContextMenu:g=>{r==="takeover"&&g.preventDefault()},onPointerDown:Pe,onPointerMove:u,onPointerUp:G,onPointerCancel:G,onWheel:X,onKeyDown:de,onPaste:fe},H.default.createElement("canvas",{ref:P,"data-testid":"dshgb-screen-canvas",style:{display:q?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),Z&&!q&&H.default.createElement("img",{src:Z,alt:"\u624B\u673A\u753B\u9762\uFF08\u964D\u7EA7\u9759\u5E27\uFF09",draggable:!1,"data-testid":"dshgb-screen-snapshot",style:{display:"block",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),Z&&!q&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",left:10,right:40,padding:"6px 10px",gap:8,justifyContent:"space-between"},onClick:g=>g.stopPropagation()},H.default.createElement("span",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u964D\u7EA7\u9759\u5E27\u6A21\u5F0F",w?` \xB7 ${w}`:""),f&&H.default.createElement("button",{type:"button",className:"dshgb-btn-outline",style:{height:22,padding:"0 8px",fontSize:11,flexShrink:0},onClick:()=>f()},"\u91CD\u8BD5\u786C\u4EF6\u6295\u5C4F")),!re&&H.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:8,padding:"24px 20px",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},a==="ready"&&(!b||w||B)?H.default.createElement(H.default.Fragment,null,H.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-state-error-primary, #ec1313)"}},b?"\u6295\u5C4F\u89C6\u9891\u6D41\u542F\u52A8\u5F02\u5E38":"\u7F3A\u5C11\u786C\u4EF6\u6295\u5C4F\u7EC4\u4EF6 (scrcpy-server.jar)"),H.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)",wordBreak:"break-word"}},w||k||"8 \u79D2\u5185\u672A\u6536\u5230\u624B\u673A H.264 \u89C6\u9891\u5E27\uFF0C\u8BF7\u68C0\u67E5 ADB \u8FDE\u63A5\u6216\u91CD\u8BD5\u3002"),!b&&S&&H.default.createElement("div",{style:{fontSize:11,color:"var(--dsw-alias-label-tertiary, #61666b)",wordBreak:"break-all"}},"\u9884\u671F\u8DEF\u5F84\uFF1A",S),f&&H.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{marginTop:4,height:28,padding:"0 12px",fontSize:12},onClick:g=>{g.stopPropagation(),C(!1),f()}},"\u91CD\u8BD5\u6295\u5C4F")):H.default.createElement(H.default.Fragment,null,H.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},a==="connecting"?"\u6B63\u5728\u81EA\u52A8\u91CD\u8FDE\u624B\u673A\u2026":"\u6B63\u5728\u7B49\u5F85\u786C\u4EF6\u89C6\u9891\u6D41\u2026"),H.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},M||(x==="adb-snapshot"?"\u6B63\u5728\u83B7\u53D6 ADB \u964D\u7EA7\u9759\u5E27":_===0?"\u8FDE\u63A5\u4E3B\u5C4F\u786C\u4EF6\u7F16\u7801\u5668":`\u8FDE\u63A5\u865A\u62DF\u5C4F #${_}`)))),re&&H.default.createElement("button",{type:"button",className:"dshgb-help-dot",title:"\u4E3A\u4EC0\u4E48\u94F6\u884C/\u652F\u4ED8\u9875\u9762\u4F1A\u9ED1\u5C4F\uFF1F",onClick:g=>{g.stopPropagation(),le(j=>!j)}},"?"),V&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{top:10,bottom:"auto",flexDirection:"column",alignItems:"flex-start",gap:4},onClick:g=>g.stopPropagation()},H.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",fontWeight:500}},H.default.createElement("span",null,"\u9ED1\u5C4F\u5B89\u5168\u9875\u9762\u8BF4\u660E (FLAG_SECURE)"),H.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:20,padding:"0 4px",fontSize:11},onClick:()=>le(!1)},"\u5173\u95ED")),H.default.createElement("div",{style:{fontSize:11.5,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u90E8\u5206\u94F6\u884C\u3001\u652F\u4ED8\u3001\u5BC6\u7801\u8F93\u5165\u9875\u5F00\u542F\u4E86 Android \u7CFB\u7EDF\u7EA7 ",H.default.createElement("code",null,"FLAG_SECURE")," \u9632\u5F55\u5C4F\u4FDD\u62A4\uFF0C\u7CFB\u7EDF\u4F1A\u8F93\u51FA\u7EAF\u9ED1\u5E27\uFF1B\u5207\u79BB\u8BE5\u9875\u9762\u540E\u753B\u9762\u4F1A\u81EA\u52A8\u6062\u590D\u3002")),I&&r==="view-only"&&re&&H.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},H.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&H.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:g=>{g.stopPropagation(),z(!1),o()}},"\u63A5\u7BA1\u64CD\u4F5C")))}var Oi=[{id:"high",label:"60fps"},{id:"balanced",label:"30fps"},{id:"low",label:"15fps"}],ut=[{id:"phone-only",shortLabel:"\u4EC5\u624B\u673A\u58F0",title:"\u4EC5\u624B\u673A\u51FA\u58F0",desc:"\u624B\u673A\u5F00 \xB7 \u7535\u8111\u5173"},{id:"pc-only",shortLabel:"\u4EC5\u7535\u8111\u58F0",title:"\u4EC5\u7535\u8111\u51FA\u58F0",desc:"\u624B\u673A\u5173 \xB7 \u7535\u8111\u5F00"},{id:"both",shortLabel:"\u53CC\u7AEF\u540C\u65F6\u58F0",title:"\u4E24\u8FB9\u540C\u65F6\u51FA\u58F0",desc:"\u624B\u673A\u5F00 \xB7 \u7535\u8111\u5F00\uFF08\u9700 Android 13+\uFF09"},{id:"mute-all",shortLabel:"\u4E24\u8FB9\u9759\u97F3",title:"\u4E24\u8FB9\u9759\u97F3",desc:"\u624B\u673A\u5173 \xB7 \u7535\u8111\u5173"}],qt=76,Ri=280,Rn=240;function $t(t){let e=typeof window<"u"?window.innerWidth:1440,r=typeof window<"u"?window.innerHeight:900,i=t.width>t.height,o=t.width>0&&t.height>0?t.width/t.height:i?20/9:9/20;if(i){let p=Math.max(420,e-48),c=Math.max(280,r-48),a=Math.min(800,p),_=Math.round((a-20)/o)+qt;return _>c&&(_=c,a=Math.min(p,Math.round((_-qt)*o)+20)),{left:Math.max(16,Math.round((e-a)/2)),top:Math.max(16,Math.round((r-_)/2)),width:Math.max(420,a),height:Math.max(Rn,_)}}let n=Math.max(360,r-48),l=Math.min(740,n),f=Math.min(e-32,Math.max(320,Math.round((l-qt)*o)+20));return{left:Math.max(16,e-f-24),top:Math.max(16,Math.round((r-l)/2)),width:f,height:l}}function Ne(t,e){let r=typeof window<"u"?window.innerWidth:1440,i=typeof window<"u"?window.innerHeight:900,o=e?Math.min(260,r-16):Math.max(Ri,Math.min(t.width,r-16)),n=e?40:Math.max(Rn,Math.min(t.height,i-16)),l=Math.max(0,r-o),f=Math.max(0,i-n);return{left:Math.max(0,Math.min(t.left,l)),top:Math.max(0,Math.min(t.top,f)),width:e?t.width:o,height:e?t.height:n}}function Xi({size:t=14}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),s.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Yi({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function ji({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("rect",{x:"2",y:"3",width:"12",height:"10",rx:"1.75"}),s.default.createElement("rect",{x:"7.5",y:"7",width:"5",height:"4.25",rx:"0.9",fill:"currentColor",fillOpacity:"0.18"}))}function qi({size:t=13}){return s.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"currentColor","aria-hidden":"true"},s.default.createElement("circle",{cx:"5.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"4.5",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"8",r:"1.15"}),s.default.createElement("circle",{cx:"5.5",cy:"11.5",r:"1.15"}),s.default.createElement("circle",{cx:"10.5",cy:"11.5",r:"1.15"}))}function $i({muted:t=!1,size:e=13}){return s.default.createElement("svg",{width:e,height:e,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M2.5 6.2H5.2L8.6 3.3V12.7L5.2 9.8H2.5V6.2Z"}),t?s.default.createElement(s.default.Fragment,null,s.default.createElement("line",{x1:"11.2",y1:"6.2",x2:"14.2",y2:"9.8"}),s.default.createElement("line",{x1:"14.2",y1:"6.2",x2:"11.2",y2:"9.8"})):s.default.createElement(s.default.Fragment,null,s.default.createElement("path",{d:"M11.1 5.7C11.9 6.5 11.9 9.5 11.1 10.3"}),s.default.createElement("path",{d:"M12.9 4C14.5 5.6 14.5 10.4 12.9 12"})))}function je(){return s.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},s.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function Xn(t){let[e,r]=(0,s.useState)(null),i=(0,s.useRef)(null),o=(0,s.useCallback)(d=>{r(d),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:n,registerFrameHandler:l,connect:f,disconnect:p,reconnect:c,retryScreen:a,endPhoneRun:_,pairUsb:x,pairWireless:b,unpair:S,sendControl:k,requestKeyframe:w,softReconnectWs:M,switchControlMode:N,setToolScope:P,setQualityPreset:T,setAudioMode:D,setActiveDisplay:h}=Mt({onControlRejected:o}),[E,m]=(0,s.useState)(!1),[y,A]=(0,s.useState)(!1),[v,$]=(0,s.useState)(!1),[O,q]=(0,s.useState)(!1),[ie,Z]=(0,s.useState)(0),[me,B]=(0,s.useState)(!0),[C,I]=(0,s.useState)("sidebar"),[z,V]=(0,s.useState)({width:1080,height:2400}),[le,ae]=(0,s.useState)(!1),[R,re]=(0,s.useState)(!1),[ne,Q]=(0,s.useState)(()=>$t({width:1080,height:2400})),[ee,Te]=(0,s.useState)(!1),[we,Le]=(0,s.useState)(!1),[Pe,u]=(0,s.useState)(""),G=(0,s.useRef)(null),X=(0,s.useRef)(null),de=(0,s.useRef)(null),fe=(0,s.useRef)(null),g=(0,s.useRef)(null),j=(0,s.useRef)(null),te=(0,s.useRef)(null),Y=(0,s.useRef)(null),F=(0,s.useRef)(0),ce=(0,s.useRef)(!1),oe=(0,s.useRef)(null),be=(0,s.useRef)(null),ye=(0,s.useRef)(null),ue=(0,s.useCallback)(d=>{u(d),oe.current!==null&&window.clearTimeout(oe.current),oe.current=window.setTimeout(()=>u(""),1100)},[]);(0,s.useEffect)(()=>(Ke(),()=>{i.current!==null&&window.clearTimeout(i.current),oe.current!==null&&window.clearTimeout(oe.current),Y.current?.close(),Y.current=null}),[]),(0,s.useEffect)(()=>{let d=n?.displayFallbackAlert;d&&d.at>F.current&&(F.current=d.at,o(d.reason))},[n?.displayFallbackAlert,o]);let W=n?.state??"unpaired",se=n?.controlMode??"view-only",Se=n?.toolScope??"phone-only",Ge=n?.qualityPreset??"balanced",ve=n?.audioMode??"phone-only",Ce=n?.audioError??null,Ae=ve==="pc-only"||ve==="both",Ie=n?.activeDisplayId??0,ze=n?.health?.deviceName||n?.pairedDevices?.[0]?.deviceName||"\u624B\u673A\u5C4F\u5E55",qe=z.width>z.height;(0,s.useEffect)(()=>{let d=new bt({onNeedsUnlockChange:$});g.current=d;let L=l(J=>{d.feedFrame(J)});return()=>{L(),d.dispose(),g.current===d&&(g.current=null)}},[l]),(0,s.useEffect)(()=>{g.current?.setEnabled(W==="ready"&&Ae)},[Ae,W]),(0,s.useEffect)(()=>{Ce&&Ce!==j.current?(j.current=Ce,o(Ce)):Ce||(j.current=null)},[Ce,o]),(0,s.useEffect)(()=>{ce.current!==qe&&(ce.current=qe,qe||ae(!1),C==="floating"&&!R&&(Q(L=>{let J=$t(z),Ee=L.left+L.width/2,Me=L.top+L.height/2;return Ne({left:Math.round(Ee-J.width/2),top:Math.round(Me-J.height/2),width:J.width,height:J.height},!1)}),ue(qe?"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u6A2A\u5C4F\u5C3A\u5BF8":"\u624B\u673A\u60AC\u6D6E\u7A97\u5DF2\u81EA\u52A8\u9002\u914D\u7AD6\u5C4F\u5C3A\u5BF8")))},[ue,C,R,qe,z]),(0,s.useEffect)(()=>{let d=te.current;if(d)if(C==="floating"){try{typeof d.showPopover=="function"&&!d.matches(":popover-open")&&d.showPopover()}catch{}w()}else try{typeof d.hidePopover=="function"&&d.matches(":popover-open")&&d.hidePopover()}catch{}},[C,w]),(0,s.useEffect)(()=>{if(C!=="floating")return;let d=()=>{Q(L=>Ne(L,R))};return window.addEventListener("resize",d),()=>window.removeEventListener("resize",d)},[C,R]),(0,s.useEffect)(()=>{Y.current?.updateMeta({deviceTitle:ze,controlMode:se,qualityPreset:Ge,audioMode:ve,activeDisplayId:Ie,rttMs:n?.rttMs??null})},[Ie,ve,se,ze,Ge,n?.rttMs]),(0,s.useEffect)(()=>{(W==="unpaired"||W==="revoked"||W==="disconnected")&&(Y.current&&(Y.current.close(),Y.current=null),C!=="sidebar"&&I("sidebar"))},[C,W]),(0,s.useEffect)(()=>{let d=L=>{L.ctrlKey&&L.shiftKey&&L.key.toLowerCase()==="t"?(L.preventDefault(),N(se==="takeover"?"view-only":"takeover").catch(Ee=>{o(Ee instanceof Error?Ee.message:String(Ee))})):L.key==="Escape"&&(m(!1),A(!1),Le(!1))};return window.addEventListener("keydown",d),()=>window.removeEventListener("keydown",d)},[se,N,o]),(0,s.useEffect)(()=>{if(!E&&!y)return;let d=L=>{let J=L.target;E&&!G.current?.contains(J)&&!X.current?.contains(J)&&m(!1),y&&!de.current?.contains(J)&&!fe.current?.contains(J)&&A(!1)};return document.addEventListener("mousedown",d),()=>document.removeEventListener("mousedown",d)},[y,E]);let ge=(0,s.useCallback)(async d=>{q(!0);try{await d()}catch(L){o(L instanceof Error?L.message:String(L))}finally{q(!1)}},[o]),ft=(0,s.useCallback)(()=>{Y.current&&(Y.current.close(),Y.current=null),re(!1),Q($t(z)),I("floating"),ue("\u5DF2\u5F39\u51FA\u9875\u5185\u624B\u673A\u60AC\u6D6E\u7A97")},[ue,z]),ht=(0,s.useCallback)(()=>{Y.current&&(Y.current.close(),Y.current=null),re(!1),I("sidebar"),window.setTimeout(()=>w(),40),ue("\u624B\u673A\u5C4F\u5E55\u5DF2\u6536\u56DE\u4FA7\u8FB9\u680F")},[ue,w]),st=(0,s.useCallback)(async d=>{(d==="pc-only"||d==="both")&&g.current?.unlock(),await ge(async()=>{await D(d);let L=ut.find(J=>J.id===d);L&&o(`\u58F0\u97F3\u8F93\u51FA\u5DF2\u5207\u6362\uFF1A${L.title}\uFF08${L.desc}\uFF09`)})},[ge,D,o]),It=(0,s.useCallback)(async()=>{if(Ae&&g.current?.unlock(),Y.current){try{Y.current.window.focus()}catch{}return}try{let d=await zn({deviceTitle:ze,controlMode:se,qualityPreset:Ge,audioMode:ve,activeDisplayId:Ie,initialDims:z,registerFrameHandler:l,onSendControl:k,onSwitchControlMode:N,onChangeQuality:T,onChangeAudioMode:st,onRequestKeyframe:w,onClose:()=>{Y.current=null,I(L=>L==="pip"?"sidebar":L),window.setTimeout(()=>w(),50)}});Y.current=d,I("pip"),ue("\u5DF2\u6253\u5F00\u72EC\u7ACB\u7F6E\u9876\u5C0F\u7A97")}catch(d){o(d instanceof Error?d.message:String(d))}},[Ie,ue,ve,se,ze,st,Ae,Ge,l,w,k,T,o,N,z]),Kn=d=>{let L=d.target,J=L?.closest("button, input, select, textarea, a"),Ee=!!L?.closest(".dshgb-drag-handle");if(d.button!==0||J&&!Ee)return;let Me=te.current;if(!Me)return;let at=Me.getBoundingClientRect();be.current={pointerId:d.pointerId,startX:d.clientX,startY:d.clientY,offsetX:d.clientX-at.left,offsetY:d.clientY-at.top,moved:!1};try{d.currentTarget.setPointerCapture(d.pointerId)}catch{}},Vn=d=>{let L=be.current;!L||L.pointerId!==d.pointerId||!L.moved&&Math.hypot(d.clientX-L.startX,d.clientY-L.startY)<4||(L.moved||(L.moved=!0,Te(!0)),Q(J=>Ne({...J,left:Math.round(d.clientX-L.offsetX),top:Math.round(d.clientY-L.offsetY)},R)))},Ut=d=>{be.current?.pointerId===d.pointerId&&(be.current=null,Te(!1))},Qn=d=>{let L=d.shiftKey?48:16;d.key==="ArrowLeft"?(d.preventDefault(),Q(J=>Ne({...J,left:J.left-L},R)),ue("\u60AC\u6D6E\u7A97\u5DF2\u5411\u5DE6\u79FB\u52A8")):d.key==="ArrowRight"?(d.preventDefault(),Q(J=>Ne({...J,left:J.left+L},R)),ue("\u60AC\u6D6E\u7A97\u5DF2\u5411\u53F3\u79FB\u52A8")):d.key==="ArrowUp"?(d.preventDefault(),Q(J=>Ne({...J,top:J.top-L},R)),ue("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0A\u79FB\u52A8")):d.key==="ArrowDown"&&(d.preventDefault(),Q(J=>Ne({...J,top:J.top+L},R)),ue("\u60AC\u6D6E\u7A97\u5DF2\u5411\u4E0B\u79FB\u52A8"))},Jn=d=>{if(!(d.button!==0||R)){d.stopPropagation(),ye.current={pointerId:d.pointerId,startX:d.clientX,startY:d.clientY,startW:ne.width,startH:ne.height};try{d.currentTarget.setPointerCapture(d.pointerId)}catch{}}},Zn=d=>{let L=ye.current;if(!L||L.pointerId!==d.pointerId)return;let J=L.startW+(d.clientX-L.startX),Ee=L.startH+(d.clientY-L.startY);Q(Me=>Ne({...Me,width:Math.round(J),height:Math.round(Ee)},!1))},Zt=d=>{ye.current?.pointerId===d.pointerId&&(ye.current=null)},Bt=d=>{let L=typeof window<"u"?window.innerWidth:1440,J=typeof window<"u"?window.innerHeight:900;Q(Ee=>{let Me=R?240:Ee.width,at=R?40:Ee.height,ti=d==="center"?{left:Math.round((L-Me)/2),top:Math.round((J-at)/2)}:d==="top-right"?{left:L-Me-20,top:20}:{left:L-Me-20,top:J-at-20};return Ne({...Ee,...ti},R)}),ue(d==="center"?"\u60AC\u6D6E\u7A97\u5DF2\u5C45\u4E2D":d==="top-right"?"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0A\u89D2":"\u60AC\u6D6E\u7A97\u5DF2\u505C\u9760\u53F3\u4E0B\u89D2")},Ht=(n?.displays??[]).find(d=>d.id!==0&&d.isDshBackground),en=W==="ready"?`${ie>0?ie:n?.qualityProfile?.maxFps??30}fps${n?.rttMs!==null&&n?.rttMs!==void 0?` \xB7 ${n.rttMs}ms`:""}`:W==="connecting"?"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026":W==="disconnected"?"\u5DF2\u65AD\u5F00":W==="revoked"?"\u9700\u91CD\u65B0\u914D\u5BF9":"\u672A\u914D\u5BF9",tn=W==="ready"?"ready":W==="connecting"?"connecting":"idle",ei=(0,s.useCallback)(()=>{let d=`${ot}/screenshot.png?displayId=${Ie}&t=${Date.now()}`,L=document.createElement("a");L.href=d,L.download=`phone-screen-${Date.now()}.png`,L.target="_blank",L.click(),o("\u5DF2\u89E6\u53D1\u624B\u673A\u622A\u5C4F\u4E0B\u8F7D")},[Ie,o]),nn=()=>s.default.createElement("div",{className:"dshgb-bottombar"},s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(se!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}k({type:"key",keyCode:4})}},"\u8FD4\u56DE"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(se!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}k({type:"key",keyCode:3})}},"\u4E3B\u9875"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(se!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}k({type:"key",keyCode:187})}},"\u591A\u4EFB\u52A1"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{if(se!=="takeover"){o("\u8BF7\u5148\u5F00\u542F\u300C\u63A5\u7BA1\u300D(Ctrl+Shift+T)");return}let d=!me;B(d),k({type:"screen-power",on:d})}},me?"\u606F\u5C4F":"\u5524\u9192"),s.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:ei},"\u622A\u56FE")),rn=d=>s.default.createElement("div",{style:{position:"relative",flex:1,minHeight:0,display:"flex"}},s.default.createElement(On,{registerFrameHandler:l,controlMode:se,onSendControl:k,onRequestTakeover:()=>void N("takeover"),onRequestKeyframe:w,onSoftReconnect:M,onRetryScreen:()=>{ge(async()=>{await a()})},onFpsChange:Z,onDimensionsChange:V,state:W,activeDisplayId:Ie,activeScreenTransport:n?.activeScreenTransport??null,scrcpyAvailable:n?.scrcpyAvailable??!0,scrcpyServerPath:n?.scrcpyServerPath,scrcpyAvailableReason:n?.scrcpyAvailableReason??null,screenError:n?.screenError??null,statusDetail:n?.statusDetail??null}),!d&&W==="ready"&&qe&&!le&&s.default.createElement("div",{className:"dshgb-landscape-hint",onClick:L=>L.stopPropagation()},s.default.createElement("span",null,"\u6A2A\u5C4F\u753B\u9762"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-action",onClick:()=>ft()},"\u5F39\u51FA\u60AC\u6D6E\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-landscape-hint-close","aria-label":"\u5173\u95ED\u6A2A\u5C4F\u63D0\u793A",onClick:()=>ae(!0)},"\xD7")),Ht&&s.default.createElement("div",{className:"dshgb-display-capsule"},s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Ie===0?"active":""}`,onClick:()=>void ge(()=>h(0))},"\u4E3B\u5C4F"),s.default.createElement("button",{type:"button",className:`dshgb-capsule-btn ${Ie===Ht.id?"active":""}`,onClick:()=>void ge(()=>h(Ht.id))},"AI \u540E\u53F0\u5C4F")));return s.default.createElement("div",{className:"dshgb-panel"},s.default.createElement("div",{className:"dshgb-sr-only","aria-live":"polite"},Pe),s.default.createElement("div",{className:"dshgb-topbar"},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:6,minWidth:0,flex:1}},s.default.createElement("button",{ref:X,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":E,onClick:()=>m(d=>!d),style:{minWidth:0,maxWidth:"54%"}},s.default.createElement(Xi,{size:14}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},ze)),s.default.createElement("span",{className:`dshgb-status-pill ${tn}`},en)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:3,flexShrink:0}},W==="ready"&&s.default.createElement("button",{ref:fe,type:"button",className:`dshgb-ghost-btn ${Ae?"active":""}`,"aria-haspopup":"menu","aria-expanded":y,"aria-label":"\u58F0\u97F3\u8F93\u51FA\u83DC\u5355",title:`\u58F0\u97F3\u8F93\u51FA\uFF1A${ut.find(d=>d.id===ve)?.title??"\u4EC5\u624B\u673A\u51FA\u58F0"}`,style:{padding:"0 6px"},onClick:()=>{m(!1),A(d=>!d)}},s.default.createElement($i,{muted:!Ae,size:13})),W==="ready"&&s.default.createElement("select",{"aria-label":"\u753B\u9762\u5E27\u7387\u6863\u4F4D",className:"dshgb-quality-select",value:Ge,disabled:O,onChange:d=>{let L=d.target.value;ge(()=>T(L))}},Oi.map(d=>s.default.createElement("option",{key:d.id,value:d.id},d.label))),W==="ready"&&s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${C!=="sidebar"?"active":""}`,title:C==="sidebar"?"\u5F39\u51FA\u9875\u5185\u60AC\u6D6E\u7A97\uFF08\u6A2A\u5C4F\u66F4\u6E05\u6670\uFF09":"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:()=>{C==="sidebar"?ft():ht()}},s.default.createElement(ji,{size:13}),s.default.createElement("span",null,C==="sidebar"?"\u60AC\u6D6E":"\u6536\u56DE")),s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${se==="takeover"?"active":""}`,title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",disabled:W!=="ready",onClick:()=>{N(se==="takeover"?"view-only":"takeover").catch(L=>{o(L instanceof Error?L.message:String(L))})}},s.default.createElement(Yi,{size:13}),s.default.createElement("span",null,se==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1")))),y&&W==="ready"&&s.default.createElement("div",{ref:de,className:"dshgb-popover right",role:"menu","aria-label":"\u58F0\u97F3\u8F93\u51FA\u83DC\u5355"},s.default.createElement("div",{className:"dshgb-menu-section"},"\u58F0\u97F3\u8F93\u51FA\uFF08\u624B\u673A / \u7535\u8111\uFF09"),ut.map(d=>s.default.createElement("button",{key:d.id,type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{A(!1),st(d.id)}},s.default.createElement("span",{className:"dshgb-menu-item-col"},s.default.createElement("span",null,d.title),s.default.createElement("span",{className:"dshgb-menu-item-sub"},d.desc)),ve===d.id&&s.default.createElement(je,null))),Ce&&s.default.createElement("div",{className:"dshgb-audio-error"},Ce)),E&&s.default.createElement("div",{ref:G,className:"dshgb-popover",role:"menu"},s.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ge(()=>P("phone-only")),m(!1)}},s.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),Se==="phone-only"&&s.default.createElement(je,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ge(()=>P("collaborate")),m(!1)}},s.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C\uFF08\u542B PC \u5DE5\u5177\uFF09"),Se==="collaborate"&&s.default.createElement(je,null)),W==="ready"&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-menu-divider"}),s.default.createElement("div",{className:"dshgb-menu-section"},"\u7A97\u53E3\u6A21\u5F0F"),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ht(),m(!1)}},s.default.createElement("span",null,"\u53F3\u4FA7\u8FB9\u680F\u505C\u9760"),C==="sidebar"&&s.default.createElement(je,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{ft(),m(!1)}},s.default.createElement("span",null,"\u9875\u5185\u81EA\u7531\u60AC\u6D6E\u7A97"),C==="floating"&&s.default.createElement(je,null)),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{It(),m(!1)}},s.default.createElement("span",null,jt()?"\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"),C==="pip"&&s.default.createElement(je,null)),s.default.createElement("div",{className:"dshgb-menu-divider"}),s.default.createElement("div",{className:"dshgb-menu-section"},"\u58F0\u97F3\u8F93\u51FA"),ut.map(d=>s.default.createElement("button",{key:d.id,type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{m(!1),st(d.id)}},s.default.createElement("span",{className:"dshgb-menu-item-col"},s.default.createElement("span",null,d.title),s.default.createElement("span",{className:"dshgb-menu-item-sub"},d.desc)),ve===d.id&&s.default.createElement(je,null))),Ce&&s.default.createElement("div",{className:"dshgb-audio-error"},Ce)),s.default.createElement("div",{className:"dshgb-menu-divider"}),W==="disconnected"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{ge(async()=>{await f(),o("\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026")}),m(!1)}},s.default.createElement("span",null,"\u8FDE\u63A5\u624B\u673A")),(W==="ready"||W==="connecting")&&s.default.createElement(s.default.Fragment,null,s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{ge(async()=>{await a(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F")}),m(!1)}},s.default.createElement("span",null,"\u91CD\u8BD5\u6295\u5C4F\u6D41")),W==="ready"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{ge(async()=>{await _("other"),o("\u5DF2\u901A\u77E5\u624B\u673A\u7AEF\u5173\u95ED\u63A7\u5236\u60AC\u6D6E\u6761")}),m(!1)}},s.default.createElement("span",null,"\u5173\u95ED\u624B\u673A\u63A7\u5236\u60AC\u6D6E\u6761")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{ge(async()=>{await c(),o("\u5DF2\u89E6\u53D1\u91CD\u65B0\u8FDE\u63A5")}),m(!1)}},s.default.createElement("span",null,"\u91CD\u65B0\u8FDE\u63A5")),s.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:O,onClick:()=>{ge(async()=>{await p(),o("\u5DF2\u65AD\u5F00\u624B\u673A\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09")}),m(!1)}},s.default.createElement("span",null,"\u65AD\u5F00\u8FDE\u63A5"))),W!=="unpaired"&&s.default.createElement("button",{type:"button",className:"dshgb-menu-item",style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"},disabled:O,onClick:()=>{ge(async()=>{await S({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")}),m(!1)}},s.default.createElement("span",null,"\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u914D\u5BF9"))),s.default.createElement("div",{className:"dshgb-stage-wrap"},W==="unpaired"||W==="revoked"?s.default.createElement(sn,{state:W,devices:n?.devices??[],errorMessage:n?.errorMessage??null,statusDetail:n?.statusDetail??null,scrcpyAvailable:n?.scrcpyAvailable??!0,busy:O,onPairUsb:async(d,L)=>{await ge(async()=>{await x(d,L)})},onPairWireless:async(d,L)=>{await ge(async()=>{await b(d,L)})},onRefresh:async()=>{await ge(async()=>{await c()})}}):W==="disconnected"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},"\u5DF2\u65AD\u5F00\u4E0E ",ze," \u7684\u8FDE\u63A5"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF0C\u540E\u53F0\u81EA\u52A8\u91CD\u8FDE\u5DF2\u6682\u505C\u3002\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u6062\u590D\u6295\u5C4F\u4E0E\u624B\u673A\u5DE5\u5177\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:O,onClick:()=>void ge(async()=>{await f(),o("\u6B63\u5728\u8FDE\u63A5\u624B\u673A\u2026")})},"\u8FDE\u63A5\u624B\u673A"),s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:O,onClick:()=>void ge(async()=>{await S({revokeOnPhone:!0}),o("\u5DF2\u89E3\u9664\u914D\u5BF9")})},"\u89E3\u9664\u914D\u5BF9"))):C!=="sidebar"?s.default.createElement("div",{className:"dshgb-docked-placeholder"},s.default.createElement("div",{style:{fontSize:14,fontWeight:600,color:"var(--dsw-alias-label-primary, #0f1115)"}},C==="pip"?"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u684C\u9762\u7F6E\u9876\u5C0F\u7A97\u4E2D\u663E\u793A":"\u624B\u673A\u5C4F\u5E55\u6B63\u5728\u9875\u5185\u60AC\u6D6E\u7A97\u4E2D\u663E\u793A"),s.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)",maxWidth:260}},"\u60AC\u6D6E\u7A97\u652F\u6301\u81EA\u7531\u62D6\u62FD\u3001\u7F29\u653E\u5E76\u81EA\u52A8\u9002\u914D\u6A2A\u7AD6\u5C4F\u6BD4\u4F8B\uFF0C\u70B9\u51FB\u4E0B\u65B9\u6309\u94AE\u53EF\u968F\u65F6\u5207\u6362\u6216\u6536\u56DE\u4FA7\u8FB9\u680F\u3002"),s.default.createElement("div",{style:{display:"flex",gap:8,marginTop:6,flexWrap:"wrap",justifyContent:"center"}},s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",onClick:ht},"\u6536\u56DE\u4FA7\u8FB9\u680F"),C==="floating"?s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:()=>void It()},jt()?"\u5207\u5230\u7F6E\u9876\u5C0F\u7A97 (PiP)":"\u72EC\u7ACB\u5F39\u51FA\u5C0F\u7A97"):s.default.createElement("button",{type:"button",className:"dshgb-btn-outline",onClick:ft},"\u5207\u56DE\u9875\u5185\u60AC\u6D6E\u7A97"))):rn(!1),n?.handoffAlert&&s.default.createElement("div",{className:"dshgb-stage-overlay"},s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",n.handoffAlert.reason?` \xB7 ${n.handoffAlert.reason}`:""),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void N("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!n?.handoffAlert&&v&&Ae&&W==="ready"&&s.default.createElement("div",{className:"dshgb-stage-overlay"},s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u6D4F\u89C8\u5668\u5DF2\u6682\u505C\u81EA\u52A8\u64AD\u653E\uFF0C\u70B9\u51FB\u5373\u53EF\u5F00\u542F\u7535\u8111\u58F0\u97F3"),s.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void g.current?.unlock()},"\u5F00\u542F\u58F0\u97F3")),!n?.handoffAlert&&!(v&&Ae&&W==="ready")&&e&&s.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},s.default.createElement("span",null,e))),W==="ready"&&C==="sidebar"&&nn(),C==="floating"&&W!=="unpaired"&&W!=="revoked"&&W!=="disconnected"&&s.default.createElement("div",{ref:te,popover:"manual",className:"dshgb-floating-window","data-testid":"dshgb-floating-window",style:{left:`${ne.left}px`,top:`${ne.top}px`,width:R?"260px":`${ne.width}px`,height:R?"40px":`${ne.height}px`}},s.default.createElement("div",{className:`dshgb-floating-header ${ee?"dragging":""}`,onPointerDown:Kn,onPointerMove:Vn,onPointerUp:Ut,onPointerCancel:Ut,onLostPointerCapture:Ut},s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:4,minWidth:0,flex:1}},s.default.createElement("button",{type:"button",className:`dshgb-drag-handle ${ee?"dragging":""}`,"aria-label":"\u62D6\u52A8\u624B\u673A\u60AC\u6D6E\u7A97\uFF0C\u53EF\u4F7F\u7528\u65B9\u5411\u952E\u79FB\u52A8\uFF0CShift \u52A0\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8",title:"\u62D6\u52A8\u79FB\u52A8\u7A97\u53E3\uFF08\u805A\u7126\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF09",onKeyDown:Qn},s.default.createElement(qi,{size:13}),s.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",maxWidth:110}},ze)),s.default.createElement("span",{className:`dshgb-status-pill ${tn}`},en)),s.default.createElement("div",{style:{display:"flex",alignItems:"center",gap:2,flexShrink:0}},!R&&s.default.createElement(s.default.Fragment,null,s.default.createElement("select",{"aria-label":"\u58F0\u97F3\u8F93\u51FA\u6A21\u5F0F",className:"dshgb-quality-select",style:{height:24,fontSize:11},value:ve,disabled:O,onChange:d=>{let L=d.target.value;st(L)}},ut.map(d=>s.default.createElement("option",{key:d.id,value:d.id},d.shortLabel))),s.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${se==="takeover"?"active":""}`,style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u63A5\u7BA1\u64CD\u4F5C (Ctrl+Shift+T)",onClick:()=>{N(se==="takeover"?"view-only":"takeover").catch(L=>{o(L instanceof Error?L.message:String(L))})}},se==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u5F39\u51FA\u7CFB\u7EDF\u7EA7\u684C\u9762\u7F6E\u9876\u5C0F\u7A97 (Document Picture-in-Picture)",onClick:()=>void It()},"\u7F6E\u9876\u5C0F\u7A97"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 5px",fontSize:11.5},title:"\u60AC\u6D6E\u7A97\u4F4D\u7F6E\u4E0E\u5FEB\u6377\u952E\u5E2E\u52A9",onClick:()=>Le(d=>!d)},"?")),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:R?"\u5C55\u5F00\u60AC\u6D6E\u7A97":"\u6298\u53E0\u6210\u8FF7\u4F60\u6761",onClick:()=>{let d=!R;re(d),Q(L=>Ne(L,d))}},R?"\u5C55\u5F00":"\u6298\u53E0"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:24,padding:"0 6px",fontSize:11.5},title:"\u6536\u56DE\u53F3\u4FA7\u8FB9\u680F",onClick:ht},"\u6536\u56DE"))),!R&&we&&s.default.createElement("div",{style:{padding:"6px 10px",fontSize:11.5,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap",borderBottom:"1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.08))",background:"var(--dsw-alias-bg-layer-2, #ffffff)"}},s.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u805A\u7126\u62D6\u52A8\u624B\u67C4\u540E\u53EF\u7528\u65B9\u5411\u952E\u5FAE\u8C03\uFF08Shift+\u65B9\u5411\u952E\u5927\u6B65\u79FB\u52A8\uFF09\uFF0C\u53F3\u4E0B\u89D2\u53EF\u62C9\u4F38\u7F29\u653E\u3002"),s.default.createElement("div",{style:{display:"flex",gap:4}},s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Bt("center")},"\u5C45\u4E2D"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Bt("top-right")},"\u53F3\u4E0A"),s.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{height:22,fontSize:11},onClick:()=>Bt("bottom-right")},"\u53F3\u4E0B"))),!R&&s.default.createElement(s.default.Fragment,null,s.default.createElement("div",{className:"dshgb-stage-wrap",style:{padding:"6px 8px 4px"}},rn(!0)),nn(),s.default.createElement("div",{className:"dshgb-resize-grip",title:"\u62D6\u62FD\u8C03\u6574\u60AC\u6D6E\u7A97\u5927\u5C0F",onPointerDown:Jn,onPointerMove:Zn,onPointerUp:Zt,onPointerCancel:Zt},s.default.createElement("svg",{width:"10",height:"10",viewBox:"0 0 10 10",stroke:"currentColor",strokeWidth:"1.2","aria-hidden":"true"},s.default.createElement("line",{x1:"9",y1:"3",x2:"3",y2:"9"}),s.default.createElement("line",{x1:"9",y1:"6.5",x2:"6.5",y2:"9"}))))))}var U=Oe($e("react"),1);var Ki={unpaired:"\u672A\u914D\u5BF9",disconnected:"\u5DF2\u624B\u52A8\u65AD\u5F00",connecting:"\u81EA\u52A8\u91CD\u8FDE\u4E2D\u2026",ready:"\u5DF2\u8FDE\u63A5\u5C31\u7EEA",revoked:"\u6388\u6743\u5DF2\u64A4\u9500"};function Yn(){let{state:t,connect:e,disconnect:r,reconnect:i,retryScreen:o,pairUsb:n,pairWireless:l,unpair:f,setToolScope:p,setQualityPreset:c}=Mt(),[a,_]=(0,U.useState)(""),[x,b]=(0,U.useState)(""),[S,k]=(0,U.useState)(!1),[w,M]=(0,U.useState)(!1),[N,P]=(0,U.useState)(null);(0,U.useEffect)(()=>{Ke()},[]);let T=async m=>{M(!0),P(null);try{await m()}catch(y){P({kind:"error",text:y instanceof Error?y.message:String(y)})}finally{M(!1)}},D=t?.toolScope??"phone-only",h=t?.qualityPreset??"balanced",E=t?.pairedDevices??[];return U.default.createElement("div",{className:"dshgb-settings"},N&&U.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:N.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},U.default.createElement("span",null,N.text)),U.default.createElement("section",{className:"dshgb-settings-section"},U.default.createElement("h3",{className:"dshgb-settings-title"},"\u624B\u673A\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),U.default.createElement("p",{className:"dshgb-settings-desc"},"\u914D\u5BF9\u4E00\u6B21\u540E\uFF0C\u62D4\u63D2\u6570\u636E\u7EBF\u6216\u5207\u6362 Wi-Fi \u65F6\u5C06\u901A\u8FC7 mDNS \u81EA\u52A8\u627E\u56DE\u624B\u673A\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),U.default.createElement("div",{className:"dshgb-row-card"},U.default.createElement("div",null,U.default.createElement("div",{style:{fontWeight:500}},"\u5F53\u524D\u72B6\u6001\uFF1A",Ki[t?.state??"unpaired"]??t?.state),U.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},t?.health?.deviceName?`${t.health.deviceName} \xB7 ${t.activeLinkTransport==="usb"?"USB":"\u65E0\u7EBF"} \xB7 ${t.syncedTools.length} \u4E2A\u624B\u673A\u5DE5\u5177`:t?.statusDetail||"\u5728\u53F3\u4FA7\u624B\u673A\u5C4F\u5E55\u9762\u677F\u6216\u4E0B\u65B9\u5B8C\u6210\u9996\u6B21\u914D\u5BF9")),U.default.createElement("div",{style:{display:"flex",gap:6,flexWrap:"wrap"}},t?.state==="disconnected"&&U.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:w,onClick:()=>void T(async()=>{await e(),P({kind:"info",text:"\u6B63\u5728\u8FDE\u63A5\u5DF2\u914D\u5BF9\u624B\u673A\u2026"})})},"\u8FDE\u63A5\u624B\u673A"),(t?.state==="ready"||t?.state==="connecting")&&U.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void T(async()=>{await r(),P({kind:"info",text:"\u5DF2\u624B\u52A8\u65AD\u5F00\u8FDE\u63A5\uFF08\u914D\u5BF9\u6388\u6743\u5DF2\u4FDD\u7559\uFF09"})})},"\u65AD\u5F00\u8FDE\u63A5"),U.default.createElement("button",{type:"button",className:t?.state==="disconnected"?"dshgb-btn-outline":"dshgb-btn-primary",disabled:w,onClick:()=>void T(async()=>{await n(void 0,!0),P({kind:"info",text:"USB \u4E00\u952E\u914D\u5BF9\u5B8C\u6210\uFF0C\u5DF2\u81EA\u52A8\u5F00\u542F\u65E0\u7EBF\u7EED\u8FDE"})})},"\u63D2 USB \u4E00\u952E\u914D\u5BF9"),U.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void T(async()=>{await i(),P({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u72B6\u6001\u5E76\u89E6\u53D1\u91CD\u8FDE"})})},"\u5237\u65B0\u91CD\u8FDE"))),U.default.createElement("form",{style:{display:"flex",gap:8,flexWrap:"wrap"},onSubmit:m=>{m.preventDefault(),!(!a.trim()||!x.trim()||w)&&T(async()=>{await l(a,x),_(""),b(""),P({kind:"info",text:"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9\u6210\u529F"})})}},U.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u65E0\u7EBF\u8C03\u8BD5\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:a,onChange:m=>_(m.target.value)}),U.default.createElement("input",{className:"dshgb-input",style:{width:120,flex:"0 0 auto"},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:x,onChange:m=>b(m.target.value)}),U.default.createElement("button",{type:"submit",className:"dshgb-btn-outline",disabled:w||!a.trim()||!x.trim()},"\u65E0\u7EBF\u4E00\u952E\u914D\u5BF9"))),U.default.createElement("section",{className:"dshgb-settings-section"},U.default.createElement("h3",{className:"dshgb-settings-title"},"\u6295\u5C4F\u753B\u8D28\u6863\u4F4D"),U.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"\u6295\u5C4F\u753B\u8D28"},[{id:"high",label:"\u9AD8\u6E05 60fps"},{id:"balanced",label:"\u6D41\u7545 30fps"},{id:"low",label:"\u7701\u6D41 15fps"}].map(m=>U.default.createElement("button",{key:m.id,type:"button",role:"radio","aria-checked":h===m.id,className:`dshgb-segmented-btn ${h===m.id?"active":""}`,disabled:w,onClick:()=>void T(async()=>{await c(m.id),P({kind:"info",text:`\u5DF2\u5207\u6362\u753B\u8D28\u4E3A\u300C${m.label}\u300D`})})},m.label)))),U.default.createElement("section",{className:"dshgb-settings-section"},U.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),U.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0D\u4F1A\u6302\u8F7D\u624B\u673A\u5DE5\u5177\u3002"),U.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},U.default.createElement("button",{type:"button",role:"radio","aria-checked":D==="phone-only",className:`dshgb-segmented-btn ${D==="phone-only"?"active":""}`,disabled:w,onClick:()=>void T(async()=>{await p("phone-only"),P({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),U.default.createElement("button",{type:"button",role:"radio","aria-checked":D==="collaborate",className:`dshgb-segmented-btn ${D==="collaborate"?"active":""}`,disabled:w,onClick:()=>void T(async()=>{await p("collaborate"),P({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"))),U.default.createElement("section",{className:"dshgb-settings-section"},U.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u914D\u5BF9\u8BBE\u5907"),E.length===0?U.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u914D\u5BF9\u8BBE\u5907\u3002"):E.map(m=>U.default.createElement("div",{key:m.bridgeInstanceId,className:"dshgb-row-card"},U.default.createElement("div",{style:{minWidth:0}},U.default.createElement("div",{style:{fontWeight:500}},m.deviceName),U.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},m.lastWirelessEndpoint||m.lastWlanIp||m.lastSerial||m.bridgeInstanceId)),U.default.createElement("div",{style:{display:"flex",gap:6,flexShrink:0}},t?.state==="disconnected"?U.default.createElement("button",{type:"button",className:"dshgb-btn-primary",disabled:w,onClick:()=>void T(async()=>{await e(),P({kind:"info",text:`\u6B63\u5728\u8FDE\u63A5 ${m.deviceName}\u2026`})})},"\u8FDE\u63A5"):U.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void T(async()=>{await r(),P({kind:"info",text:`\u5DF2\u65AD\u5F00 ${m.deviceName} \u8FDE\u63A5`})})},"\u65AD\u5F00"),U.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:w,onClick:()=>void T(async()=>{await f({revokeOnPhone:!0,bridgeInstanceId:m.bridgeInstanceId}),P({kind:"info",text:`\u5DF2\u89E3\u9664 ${m.deviceName} \u7684\u914D\u5BF9\u6388\u6743`})})},"\u89E3\u9664\u914D\u5BF9"))))),U.default.createElement("section",{className:"dshgb-settings-section"},U.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{alignSelf:"flex-start",padding:"0 4px",fontSize:12},onClick:()=>k(m=>!m)},S?"\u6536\u8D77\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F":"\u5C55\u5F00\u9AD8\u7EA7\u8BCA\u65AD\u4FE1\u606F"),S&&U.default.createElement("div",{className:"dshgb-diag-box"},U.default.createElement("div",null,"\u6D3B\u52A8\u8BBE\u5907\u5E8F\u5217\u53F7\uFF1A",t?.activeSerial||"\u65E0"),U.default.createElement("div",null,"\u672C\u5730\u8F6C\u53D1\u7AEF\u53E3\uFF1A",t?.localBridgePort??"\u672A\u5EFA\u7ACB"),U.default.createElement("div",null,"\u6295\u5C4F\u5F15\u64CE\uFF1A",t?.activeScreenTransport||"\u672A\u542F\u52A8","\uFF08scrcpy \u7EC4\u4EF6\uFF1A",t?.scrcpyAvailable?"\u5DF2\u5C31\u7EEA":"\u7F3A\u5931","\uFF09"),t?.scrcpyServerPath&&U.default.createElement("div",null,"scrcpy \u8DEF\u5F84\uFF1A",t.scrcpyServerPath),t?.screenError&&U.default.createElement("div",{style:{color:"var(--dsw-alias-state-error-primary, #ec1313)"}},"\u6295\u5C4F\u72B6\u6001\uFF1A",t.screenError),U.default.createElement("div",null,"\u5EF6\u8FDF RTT\uFF1A",t?.rttMs!==null&&t?.rttMs!==void 0?`${t.rttMs}ms`:"-"),U.default.createElement("div",null,"\u5DF2\u540C\u6B65\u624B\u673A\u5DE5\u5177\uFF1A",t?.syncedTools?.length??0),U.default.createElement("div",{style:{marginTop:6}},U.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:w,onClick:()=>void T(async()=>{await o(),P({kind:"info",text:"\u5DF2\u91CD\u65B0\u62C9\u8D77\u6295\u5C4F\u5F15\u64CE"})})},"\u91CD\u8BD5\u6295\u5C4F")))))}var jn="dsh-go-bridge",Nt="dsh-go-bridge",Qt="dsh-go-bridge",Dt="dsh-go-phone",Vi="dsh-go";function qn({size:t=15}){return De.default.createElement("svg",{width:t,height:t,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},De.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),De.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Qi({size:t=22}){return De.default.createElement(qn,{size:t})}function Ji(){return De.default.createElement(Xn,{layout:"sidebar"})}function Zi(){return De.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},De.default.createElement(qn,{size:14}),De.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function pt(t,e){return t?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===Vi}function er(t,e){if(e)return t;let r=t.groups.filter(o=>o.id!==Dt).map(o=>o.models.some(l=>l.provider===Dt)?{...o,models:o.models.filter(l=>l.provider!==Dt)}:o).filter(o=>o.models.length>0||t.groups.some(n=>n.id===o.id&&n.models.length===0)),i=t.routable===null?null:t.current!==null&&r.some(o=>o.id===t.current.provider&&o.models.some(n=>n.id===t.current.model));return{...t,groups:r,routable:i}}var Kt=new WeakSet,Vt=new WeakSet;function Jt(t){let e=[],r=(i,o)=>{if(!i||typeof i.directoryFor!="function"||Kt.has(i))return;Kt.add(i);let n=i.directoryFor.bind(i),l=new Set,f=(c,a)=>{if(!a||!a.store||Vt.has(a))return a;Vt.add(a);let _=a.store.getSnapshot.bind(a.store),x=a.store.subscribe.bind(a.store),b=Object.prototype.hasOwnProperty.call(a,"load"),S=typeof a.load=="function"?a.load.bind(a):void 0,k=new Set,w,M,N,P=()=>{let y=_(),A=pt(o,c);return N!==void 0&&w===y&&M===A||(w=y,M=A,N=er(y,A)),N},T=()=>{if(!o.list?.getSnapshot?.().byId?.[c]?.blank||pt(o,c))return;let A=_();if(A.current?.provider!==Dt)return;let $=P().groups.find(ie=>ie.models.length>0),O=$?.models[0];if(!$||!O||typeof a.select!="function")return;let q=`${c}:${A.current.provider}/${A.current.model}`;l.has(q)||(l.add(q),a.select({provider:$.id,model:O.id}).catch(()=>{}))};a.store.getSnapshot=P,a.store.subscribe=y=>{k.add(y);let A=x(y);return()=>{k.delete(y),A()}},S&&(a.load=async()=>(await S(),P()));let D=pt(o,c),h=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let y=pt(o,c);if(y!==D)if(D=y,T(),typeof a.syncInputs=="function"&&!a.disposed)a.syncInputs();else for(let A of k)A()}):()=>{},E=Object.prototype.hasOwnProperty.call(a,"dispose"),m=typeof a.dispose=="function"?a.dispose.bind(a):void 0;return m&&(a.dispose=()=>{h(),m()}),e.push(()=>{h(),a.store.getSnapshot=_,a.store.subscribe=x,S&&(b?a.load=S:delete a.load),m&&(E?a.dispose=m:delete a.dispose),Vt.delete(a),typeof a.syncInputs=="function"&&!a.disposed&&a.syncInputs()}),a},p=i.live?.directories?.values;if(p&&typeof p[Symbol.iterator]=="function")for(let c of p)c&&typeof c.sessionId=="string"&&(f(c.sessionId,c),typeof c.syncInputs=="function"&&!c.disposed&&c.syncInputs());i.directoryFor=c=>{let a=n(c);return f(c,a)},e.push(()=>{i.directoryFor=n,Kt.delete(i)})};if(typeof t.inject=="function")t.inject(["modelDirectories","sessions"],i=>{i.modelDirectories&&i.sessions&&r(i.modelDirectories,i.sessions)});else{let i=t.get?.("modelDirectories")??t.modelDirectories,o=t.get?.("sessions")??t.sessions;i&&o&&r(i,o)}return()=>{for(let i of e)try{i()}catch{}e.length=0}}function tr(t){let e=[],r=new Set,i=(o,n)=>{let l=()=>t.get?.("uiSession")??t.uiSession,f=()=>{let a=l()?.adapter?.current?.getSnapshot?.()?.key;if(a)return a;let _=n.list?.getSnapshot?.().byId??{};return Object.values(_).find(x=>x&&(x.retainedBy?.mainView??0)>0)?.id},p=()=>{let a=f();if(!a||!pt(n,a)||r.has(a)||o.mounted&&o.mounted.getSnapshot()!==a)return;if((o.tabsIn?.(a)??[]).some(b=>b.kind===Qt)&&(o.isExpanded?o.isExpanded():!0)){r.add(a);return}if(typeof o.openTab=="function")try{o.openTab(Qt),r.add(a)}catch{}};typeof n.list?.subscribe=="function"&&e.push(n.list.subscribe(p));let c=l()?.adapter?.current;c&&typeof c.subscribe=="function"&&e.push(c.subscribe(p)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(p)),p()};if(typeof t.inject=="function")t.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=t.get?.("sidebarRight")??t.sidebarRight,n=t.get?.("sessions")??t.sessions;o&&n&&i(o,n)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function $n(t){Ke();let e=[],r=n=>{typeof n=="function"&&e.push(n)},i=n=>{typeof n.register=="function"&&r(n.register({id:Nt,kind:Qt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:Qi}]}))},o=n=>{if(typeof n.inject!="function")return;let l=(f,p,c)=>{typeof n.register=="function"?r(n.inject(f,()=>n.register({name:f,...p},c))):r(n.inject(f,{...p,render:()=>De.default.createElement(c,null)}))};l("sidebar.right.pane.tab",{key:Nt},Ji),l("sidebar.right.pane.tab.title",{key:Nt},Zi),l("settings.plugins.tab",{id:Nt,order:60,label:()=>"DSH Go"},Yn)};typeof t.inject=="function"?(t.inject(["sidebarRightTabs"],n=>{n.sidebarRightTabs&&i(n.sidebarRightTabs)}),t.inject(["slots"],n=>{n.slots&&o(n.slots)})):(t.sidebarRightTabs&&i(t.sidebarRightTabs),t.slots&&o(t.slots)),r(Jt(t)),r(tr(t)),t.effect?.(()=>()=>{for(let n of e)try{n()}catch{}e.length=0},"dsh-go-bridge: web client")}var nr={name:jn,apply:$n,installDshGoModelFilter:Jt};return li(ir);})();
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
