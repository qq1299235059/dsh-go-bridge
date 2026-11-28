window.__ModuleLoader__.load({
  id: "dsh-go-bridge",
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
"use strict";var __DshGoBridgeClientBundle=(()=>{var rn=Object.create;var Ge=Object.defineProperty;var on=Object.getOwnPropertyDescriptor;var sn=Object.getOwnPropertyNames;var an=Object.getPrototypeOf,ln=Object.prototype.hasOwnProperty;var Ae=(n=>typeof require<"u"?require:typeof Proxy<"u"?new Proxy(n,{get:(e,r)=>(typeof require<"u"?require:e)[r]}):n)(function(n){if(typeof require<"u")return require.apply(this,arguments);throw Error('Dynamic require of "'+n+'" is not supported')});var fe=(n,e)=>()=>(e||n((e={exports:{}}).exports,e),e.exports),dn=(n,e)=>{for(var r in e)Ge(n,r,{get:e[r],enumerable:!0})},ht=(n,e,r,i)=>{if(e&&typeof e=="object"||typeof e=="function")for(let o of sn(e))!ln.call(n,o)&&o!==r&&Ge(n,o,{get:()=>e[o],enumerable:!(i=on(e,o))||i.enumerable});return n};var ve=(n,e,r)=>(r=n!=null?rn(an(n)):{},ht(e||!n||!n.__esModule?Ge(r,"default",{value:n,enumerable:!0}):r,n)),cn=n=>ht(Ge({},"__esModule",{value:!0}),n);var Ct=fe((rr,kt)=>{var Pt={validateDimension:function(n){if(n<=0||n!==(n|0))throw"YUV plane dimensions must be a positive integer"},validateOffset:function(n){if(n<0||n!==(n|0))throw"YUV plane offsets must be a non-negative integer"},format:function(n){var e=n.width,r=n.height,i=n.chromaWidth||e,o=n.chromaHeight||r,t=n.cropLeft||0,a=n.cropTop||0,h=n.cropWidth||e-t,c=n.cropHeight||r-a,l=n.displayWidth||h,d=n.displayHeight||c;return this.validateDimension(e),this.validateDimension(r),this.validateDimension(i),this.validateDimension(o),this.validateOffset(t),this.validateOffset(a),this.validateDimension(h),this.validateDimension(c),this.validateDimension(l),this.validateDimension(d),{width:e,height:r,chromaWidth:i,chromaHeight:o,cropLeft:t,cropTop:a,cropWidth:h,cropHeight:c,displayWidth:l,displayHeight:d}},suitableStride:function(n){Pt.validateDimension(n);var e=4,r=n%e;return r==0?n:n+(e-r)},allocPlane:function(n,e,r,i,o){var t,a;if(this.validateDimension(n),this.validateDimension(e),o=o||0,i=i||this.suitableStride(n),this.validateDimension(i),i<n)throw"Invalid input stride for YUV plane; must be larger than width";if(t=i*e,r){if(r.length-o<t)throw"Invalid input buffer for YUV plane; must be large enough for stride times height";a=r.slice(o,o+t)}else a=new Uint8Array(t),i=i||this.suitableStride(n);return{bytes:a,stride:i}},lumaPlane:function(n,e,r,i){return this.allocPlane(n.width,n.height,e,r,i)},chromaPlane:function(n,e,r,i){return this.allocPlane(n.chromaWidth,n.chromaHeight,e,r,i)},frame:function(n,e,r,i){return e=e||this.lumaPlane(n),r=r||this.chromaPlane(n),i=i||this.chromaPlane(n),{format:n,y:e,u:r,v:i}},copyPlane:function(n){return{bytes:n.bytes.slice(),stride:n.stride}},copyFrame:function(n){return{format:n.format,y:this.copyPlane(n.y),u:this.copyPlane(n.u),v:this.copyPlane(n.v)}},transferables:function(n){return[n.y.bytes.buffer,n.u.bytes.buffer,n.v.bytes.buffer]}};kt.exports=Pt});var $e=fe((or,Lt)=>{(function(){"use strict";function n(e,r){throw new Error("abstract")}n.prototype.drawFrame=function(e){throw new Error("abstract")},n.prototype.clear=function(){throw new Error("abstract")},Lt.exports=n})()});var It=fe((sr,At)=>{(function(){"use strict";function n(e){for(var r=0,i=e>>1;i!=0;)i=i>>1,r++;if(e!==1<<r)throw"chroma plane dimensions must be power of 2 ratio to luma plane dimensions; got "+e;return r}At.exports=n})()});var Dt=fe((ar,Nt)=>{(function(){"use strict";var n=It();function e(r,i){var o=r.format.width|0,t=r.format.height|0,a=n(r.format.width/r.format.chromaWidth)|0,h=n(r.format.height/r.format.chromaHeight)|0,c=r.y.bytes,l=r.u.bytes,d=r.v.bytes,g=r.y.stride|0,b=r.u.stride|0,f=r.v.stride|0,w=o<<2,E=0,v=0,u=0,y=0,_=0,k=0,D=0,L=0,P=0,A=0,s=0,x=0,m=0,W=0,z=0,H=0,G=0,O=0;if(a==1&&h==1)for(D=0,L=w,O=0,H=0;H<t;H+=2){for(v=H*g|0,u=v+g|0,y=O*b|0,_=O*f|0,z=0;z<o;z+=2)P=l[y++]|0,A=d[_++]|0,x=(409*A|0)-57088|0,m=(100*P|0)+(208*A|0)-34816|0,W=(516*P|0)-70912|0,s=298*c[v++]|0,i[D]=s+x>>8,i[D+1]=s-m>>8,i[D+2]=s+W>>8,D+=4,s=298*c[v++]|0,i[D]=s+x>>8,i[D+1]=s-m>>8,i[D+2]=s+W>>8,D+=4,s=298*c[u++]|0,i[L]=s+x>>8,i[L+1]=s-m>>8,i[L+2]=s+W>>8,L+=4,s=298*c[u++]|0,i[L]=s+x>>8,i[L+1]=s-m>>8,i[L+2]=s+W>>8,L+=4;D+=w,L+=w,O++}else for(k=0,H=0;H<t;H++)for(G=0,O=H>>h,E=H*g|0,y=O*b|0,_=O*f|0,z=0;z<o;z++)G=z>>a,P=l[y+G]|0,A=d[_+G]|0,x=(409*A|0)-57088|0,m=(100*P|0)+(208*A|0)-34816|0,W=(516*P|0)-70912|0,s=298*c[E++]|0,i[k]=s+x>>8,i[k+1]=s-m>>8,i[k+2]=s+W>>8,k+=4}Nt.exports={convertYCbCr:e}})()});var Mt=fe((lr,Bt)=>{(function(){"use strict";var n=$e(),e=Dt();function r(i){var o=this,t=i.getContext("2d"),a=null,h=null,c=null;function l(g,b){a=t.createImageData(g,b);for(var f=a.data,w=g*b*4,E=0;E<w;E+=4)f[E+3]=255}function d(g,b){h=document.createElement("canvas"),h.width=g,h.height=b,c=h.getContext("2d")}return o.drawFrame=function(b){var f=b.format;(i.width!==f.displayWidth||i.height!==f.displayHeight)&&(i.width=f.displayWidth,i.height=f.displayHeight),(a===null||a.width!=f.width||a.height!=f.height)&&l(f.width,f.height),e.convertYCbCr(b,a.data);var w=f.cropWidth!=f.displayWidth||f.cropHeight!=f.displayHeight,E;w?(h||d(f.cropWidth,f.cropHeight),E=c):E=t,E.putImageData(a,-f.cropLeft,-f.cropTop,f.cropLeft,f.cropTop,f.cropWidth,f.cropHeight),w&&t.drawImage(h,0,0,f.displayWidth,f.displayHeight)},o.clear=function(){t.clearRect(0,0,i.width,i.height)},o}r.prototype=Object.create(n.prototype),Bt.exports=r})()});var Ht=fe((dr,Ut)=>{Ut.exports={vertex:`precision mediump float;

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
`}});var Rt=fe((cr,Gt)=>{(function(){"use strict";var n=$e(),e=Ht();function r(i){var o=this,t=r.contextForCanvas(i),a=!1;if(t===null)throw new Error("WebGL unavailable");function h(){if(a&&(g=t.getError(),g!==0))throw new Error("GL error "+g)}function c(N,I){var B=t.createShader(N);if(t.shaderSource(B,I),t.compileShader(B),!t.getShaderParameter(B,t.COMPILE_STATUS)){var U=t.getShaderInfoLog(B);throw t.deleteShader(B),new Error("GL shader compilation for "+N+" failed: "+U)}return B}var l,d,g,b=new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),f={},w={},E={},v,u,y,_,k,D,L,P,A,s,x;function m(N,I){return(!f[N]||I)&&(f[N]=t.createTexture()),f[N]}function W(N,I,B,U,R){var j=!f[N]||I,Y=m(N,I);if(t.activeTexture(t.TEXTURE0),r.stripe){var S=!f[N+"_temp"]||I,F=m(N+"_temp",I);t.bindTexture(t.TEXTURE_2D,F),S?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B/4,U,0,t.RGBA,t.UNSIGNED_BYTE,R)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B/4,U,t.RGBA,t.UNSIGNED_BYTE,R);var V=f[N+"_stripe"],J=!V||I;J&&(V=m(N+"_stripe",I)),t.bindTexture(t.TEXTURE_2D,V),J&&(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.NEAREST),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.NEAREST),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,1,0,t.RGBA,t.UNSIGNED_BYTE,G(B,1)))}else t.bindTexture(t.TEXTURE_2D,Y),j?(t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.ALPHA,B,U,0,t.ALPHA,t.UNSIGNED_BYTE,R)):t.texSubImage2D(t.TEXTURE_2D,0,0,0,B,U,t.ALPHA,t.UNSIGNED_BYTE,R)}function z(N,I,B,U){var R=f[N];t.useProgram(d);var j=w[N];(!j||I)&&(t.activeTexture(t.TEXTURE0),t.bindTexture(t.TEXTURE_2D,R),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.texImage2D(t.TEXTURE_2D,0,t.RGBA,B,U,0,t.RGBA,t.UNSIGNED_BYTE,null),j=w[N]=t.createFramebuffer()),t.bindFramebuffer(t.FRAMEBUFFER,j),t.framebufferTexture2D(t.FRAMEBUFFER,t.COLOR_ATTACHMENT0,t.TEXTURE_2D,R,0);var Y=f[N+"_temp"];t.activeTexture(t.TEXTURE1),t.bindTexture(t.TEXTURE_2D,Y),t.uniform1i(L,1);var S=f[N+"_stripe"];t.activeTexture(t.TEXTURE2),t.bindTexture(t.TEXTURE_2D,S),t.uniform1i(D,2),t.bindBuffer(t.ARRAY_BUFFER,v),t.enableVertexAttribArray(u),t.vertexAttribPointer(u,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,_),t.enableVertexAttribArray(k),t.vertexAttribPointer(k,2,t.FLOAT,!1,0,0),t.viewport(0,0,B,U),t.drawArrays(t.TRIANGLES,0,b.length/2),t.bindFramebuffer(t.FRAMEBUFFER,null)}function H(N,I,B){t.activeTexture(I),t.bindTexture(t.TEXTURE_2D,f[N]),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_S,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_WRAP_T,t.CLAMP_TO_EDGE),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MIN_FILTER,t.LINEAR),t.texParameteri(t.TEXTURE_2D,t.TEXTURE_MAG_FILTER,t.LINEAR),t.uniform1i(t.getUniformLocation(l,N),B)}function G(N){if(E[N])return E[N];for(var I=N,B=new Uint32Array(I),U=0;U<I;U+=4)B[U]=255,B[U+1]=65280,B[U+2]=16711680,B[U+3]=4278190080;return E[N]=new Uint8Array(B.buffer)}function O(N,I){var B=c(t.VERTEX_SHADER,N),U=c(t.FRAGMENT_SHADER,I),R=t.createProgram();if(t.attachShader(R,B),t.attachShader(R,U),t.linkProgram(R),!t.getProgramParameter(R,t.LINK_STATUS)){var j=t.getProgramInfoLog(R);throw t.deleteProgram(R),new Error("GL program linking failed: "+j)}return R}function Q(){if(r.stripe){d=O(e.vertexStripe,e.fragmentStripe),y=t.getAttribLocation(d,"aPosition"),_=t.createBuffer();var N=new Float32Array([0,0,1,0,0,1,0,1,1,0,1,1]);t.bindBuffer(t.ARRAY_BUFFER,_),t.bufferData(t.ARRAY_BUFFER,N,t.STATIC_DRAW),k=t.getAttribLocation(d,"aTexturePosition"),D=t.getUniformLocation(d,"uStripe"),L=t.getUniformLocation(d,"uTexture")}l=O(e.vertex,e.fragment),v=t.createBuffer(),t.bindBuffer(t.ARRAY_BUFFER,v),t.bufferData(t.ARRAY_BUFFER,b,t.STATIC_DRAW),u=t.getAttribLocation(l,"aPosition"),P=t.createBuffer(),A=t.getAttribLocation(l,"aLumaPosition"),s=t.createBuffer(),x=t.getAttribLocation(l,"aChromaPosition")}return o.drawFrame=function(N){var I=N.format,B=!l||i.width!==I.displayWidth||i.height!==I.displayHeight;if(B&&(i.width=I.displayWidth,i.height=I.displayHeight,o.clear()),l||Q(),B){var U=function(R,j,Y){var S=I.cropLeft/Y,F=(I.cropLeft+I.cropWidth)/Y,V=(I.cropTop+I.cropHeight)/I.height,J=I.cropTop/I.height,T=new Float32Array([S,V,F,V,S,J,S,J,F,V,F,J]);t.bindBuffer(t.ARRAY_BUFFER,R),t.bufferData(t.ARRAY_BUFFER,T,t.STATIC_DRAW)};U(P,A,N.y.stride),U(s,x,N.u.stride*I.width/I.chromaWidth)}W("uTextureY",B,N.y.stride,I.height,N.y.bytes),W("uTextureCb",B,N.u.stride,I.chromaHeight,N.u.bytes),W("uTextureCr",B,N.v.stride,I.chromaHeight,N.v.bytes),r.stripe&&(z("uTextureY",B,N.y.stride,I.height),z("uTextureCb",B,N.u.stride,I.chromaHeight),z("uTextureCr",B,N.v.stride,I.chromaHeight)),t.useProgram(l),t.viewport(0,0,i.width,i.height),H("uTextureY",t.TEXTURE0,0),H("uTextureCb",t.TEXTURE1,1),H("uTextureCr",t.TEXTURE2,2),t.bindBuffer(t.ARRAY_BUFFER,v),t.enableVertexAttribArray(u),t.vertexAttribPointer(u,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,P),t.enableVertexAttribArray(A),t.vertexAttribPointer(A,2,t.FLOAT,!1,0,0),t.bindBuffer(t.ARRAY_BUFFER,s),t.enableVertexAttribArray(x),t.vertexAttribPointer(x,2,t.FLOAT,!1,0,0),t.drawArrays(t.TRIANGLES,0,b.length/2)},o.clear=function(){t.viewport(0,0,i.width,i.height),t.clearColor(0,0,0,0),t.clear(t.COLOR_BUFFER_BIT)},o.clear(),o}r.stripe=!1,r.contextForCanvas=function(i){var o={preferLowPowerToHighPerformance:!0,powerPreference:"low-power",failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!0};return i.getContext("webgl",o)||i.getContext("experimental-webgl",o)},r.isAvailable=function(){var i=document.createElement("canvas"),o;i.width=1,i.height=1;try{o=r.contextForCanvas(i)}catch{return!1}if(o){var t=o.TEXTURE0,a=4,h=4,c=o.createTexture(),l=new Uint8Array(a*h),d=r.stripe?a/4:a,g=r.stripe?o.RGBA:o.ALPHA,b=r.stripe?o.NEAREST:o.LINEAR;o.activeTexture(t),o.bindTexture(o.TEXTURE_2D,c),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_S,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_WRAP_T,o.CLAMP_TO_EDGE),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MIN_FILTER,b),o.texParameteri(o.TEXTURE_2D,o.TEXTURE_MAG_FILTER,b),o.texImage2D(o.TEXTURE_2D,0,g,d,h,0,g,o.UNSIGNED_BYTE,l);var f=o.getError();return!f}else return!1},r.prototype=Object.create(n.prototype),Gt.exports=r})()});var zt=fe((ur,Ft)=>{(function(){"use strict";var n=$e(),e=Mt(),r=Rt(),i={FrameSink:n,SoftwareFrameSink:e,WebGLFrameSink:r,attach:function(o,t){t=t||{};var a="webGL"in t?t.webGL:r.isAvailable();return a?new r(o,t):new e(o,t)}};Ft.exports=i})()});var Jn={};dn(Jn,{apply:()=>nn,default:()=>Qn,installDshGoModelFilter:()=>ft,name:()=>en});var ue=ve(Ae("react"),1);var p=ve(Ae("react"),1);var un=`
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

/* 40px Gemini-Web minimalist top bar */
.dshgb-topbar {
  height: 40px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 0 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1));
}

.dshgb-ghost-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 8px;
  border: none;
  border-radius: var(--dsw-radius-sm, 8px);
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4f5562);
  font: inherit;
  font-size: 13px;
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

/* Popover menu anchored under top-left trigger */
.dshgb-popover {
  position: absolute;
  top: 44px;
  left: 10px;
  z-index: 50;
  width: 268px;
  max-width: calc(100% - 20px);
  max-height: calc(100% - 56px);
  overflow-y: auto;
  padding: 6px;
  border-radius: var(--dsw-radius-lg, 16px);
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
.dshgb-menu-item:disabled {
  opacity: 0.45;
  cursor: default;
}
.dshgb-menu-hint {
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #61666b);
}

/* Main viewport (~90% height) */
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
  background: var(--dsw-alias-bg-layer-1, #f9fafb);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  transition: border-color 140ms ease, box-shadow 140ms ease;
}
.dshgb-screen-stage.takeover {
  border-color: var(--dsw-alias-state-business-primary, #4176e6);
  box-shadow: 0 0 0 1.5px var(--dsw-alias-state-business-primary, #4176e6);
}

/* Hover-only whisper-quiet telemetry pill */
.dshgb-tech-pill {
  position: absolute;
  top: 10px;
  left: 10px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 500;
  line-height: 16px;
  color: #f5f7fa;
  background: rgba(15, 17, 21, 0.64);
  backdrop-filter: blur(8px);
  pointer-events: none;
  opacity: 0;
  transition: opacity 150ms ease;
}
.dshgb-screen-stage:hover .dshgb-tech-pill {
  opacity: 1;
}

/* Subtle bottom overlay bar inside stage (handoff / transient notice) */
.dshgb-stage-overlay {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 12px;
  z-index: 10;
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

/* 34px bottom bar */
.dshgb-bottombar {
  position: relative;
  height: 34px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 0 10px;
}
.dshgb-bottom-hint {
  font-size: 12px;
  color: var(--dsw-alias-label-tertiary, #61666b);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dshgb-bottom-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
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

.dshgb-ime-popover {
  position: absolute;
  bottom: 38px;
  left: 12px;
  right: 12px;
  z-index: 30;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px;
  border-radius: var(--dsw-radius-md, 12px);
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  box-shadow: var(--dsw-elevation-prominent, 0 8px 24px rgba(0, 0, 0, 0.14));
}

/* Shared minimalist controls */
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
.dshgb-input::placeholder {
  color: var(--dsw-alias-label-caption, #81858c);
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
  height: 30px;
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
.dshgb-btn-danger:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #ec1313) 8%, transparent);
}
.dshgb-btn-danger:disabled {
  opacity: 0.45;
  cursor: default;
}

.dshgb-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l3, rgba(0, 0, 0, 0.12));
  background: var(--dsw-alias-bg-layer-2, #ffffff);
  color: var(--dsw-alias-label-primary, #0f1115);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.dshgb-chip:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(38, 49, 72, 0.06));
}
.dshgb-chip:disabled {
  opacity: 0.45;
  cursor: default;
}

/* Native DSH Settings -> Plugins -> DSH Go tab */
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
  color: var(--dsw-alias-label-primary, #0f1115);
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
`;function xe(){if(typeof document>"u")return;let n="dsh-go-bridge/native";if(document.querySelector(`style[data-plugin-css="${n}"]`))return;let e=document.createElement("style");e.dataset.plugin="dsh-go-bridge",e.dataset.pluginCss=n,e.textContent=un,document.head.appendChild(e)}var M=ve(Ae("react"),1);var ye={H264:1748121140,H265:1748121141,AV1:6387249};var ge=class{#e;get promise(){return this.#e}#t;#i;#n="running";get state(){return this.#n}constructor(){this.#e=new Promise((e,r)=>{this.#t=e,this.#i=r})}resolve=e=>{this.#t(e),this.#n="resolved"};reject=e=>{this.#i(e),this.#n="rejected"}};function mt(n,e){return(n[e]|n[e+1]<<8|n[e+2]<<16|n[e+3]<<24)>>>0}var{AbortController:vi}=globalThis;var{WritableStream:Re,TransformStream:xi}=globalThis;var Si={Level2:1,Level21:2,Level22:4,Level23:8,Level3:16,Level31:32,Level32:64,Level33:128,Level4:256,Level41:512,Level42:1024,Level43:2048,Level5:4096,Level51:8192,Level52:16384,Level53:32768,Level6:65536,Level61:1<<17,Level62:1<<18,Level63:1<<19,Level7:1<<20,Level71:1<<21,Level72:1<<22,Level73:1<<23},it=class{#e;#t;#i=0;#n=7;get byteAligned(){return this.#n===7}get ended(){return this.#i>=this.#e.length}constructor(e){this.#e=e,this.#t=e[0]}f1(){let e=this.#t>>this.#n;return this.#n-=1,this.#n<0&&(this.#i+=1,this.#n=7,this.#t=this.#e[this.#i]),e&1}f(e){let r=0;for(;e>0;e-=1)r<<=1,r|=this.f1();return r}skip(e){if(e<=this.#n+1){this.#i+=1,this.#n=7,this.#t=this.#e[this.#i];return}e-=this.#n+1,this.#i+=1;let r=e/8|0;r>0&&(this.#i+=r,e-=r*8),this.#n=7-e,this.#t=this.#e[this.#i]}readBytes(e){if(!this.byteAligned)throw new Error("Bytes must be byte-aligned");let r=this.#e.subarray(this.#i,this.#i+e);return this.#i+=e,this.#t=this.#e[this.#i],r}getPosition(){return[this.#i,this.#n]}setPosition([e,r]){this.#i=e,this.#n=r,this.#t=this.#e[e]}},pn={SequenceHeader:1,TemporalDelimiter:2,FrameHeader:3,TileGroup:4,Metadata:5,Frame:6,RedundantFrameHeader:7,TileList:8,Padding:15},fn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,GenericFilm:8,Bt2020:9,Xyz:10,Smpte431:11,Smpte432:12,Ebu3213:22},hn={Bt709:1,Unspecified:2,Bt470M:4,Bt470BG:5,Bt601:6,Smpte240:7,Linear:8,Log100:9,Log100Sqrt10:10,Iec61966:11,Bt1361:12,Srgb:13,Bt2020Ten:14,Bt2020Twelve:15,Smpte2084:16,Smpte428:17,Hlg:18},mn={Identity:0,Bt709:1,Unspecified:2,Fcc:4,Bt470BG:5,Bt601:6,Smpte240:7,YCgCo:8,Bt2020Ncl:9,Bt2020Cl:10,Smpte2085:11,ChromatNcl:12,ChromatCl:13,ICtCp:14},be=class n extends it{static ObuType=pn;static ColorPrimaries=fn;static TransferCharacteristics=hn;static MatrixCoefficients=mn;#e=0;uvlc(){let e=0;for(;!this.f1();)e+=1;return e>=32?2**32-1:this.f(e)+(1<<e>>>0)-1}leb128(){if(!this.byteAligned)throw new Error("LEB128 must be byte-aligned");let e=0n;this.#e=0;for(let r=0n;r<8n;r+=1n){let i=this.f(8);if(e|=BigInt(i&127)<<7n*r,this.#e+=1,(i&128)==0)break}return e}*annexBBitstream(){for(;!this.ended;){let e=this.leb128();yield*this.temporalUnit(e)}}*temporalUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e),yield*this.frameUnit(r),e-=r}}*frameUnit(e){for(;e>0;){let r=this.leb128();e-=BigInt(this.#e);let i=this.openBitstreamUnit(r);i&&(yield i),e-=r}}#t=0;openBitstreamUnit(e){let r=this.obuHeader(),i;if(r.obu_has_size_field)i=this.leb128();else if(e!==void 0)i=e-1n-(r.obu_extension_flag?1n:0n);else throw new Error("obu_has_size_field must be true");let o=this.getPosition();if(r.obu_type!==n.ObuType.SequenceHeader&&r.obu_type!==n.ObuType.TemporalDelimiter&&this.#t!==0&&r.obu_extension_header){let c=!!(this.#t&1<<r.obu_extension_header.temporal_id),l=!!(this.#t&1<<r.obu_extension_header.spatial_id+8);if(!c||!l){this.skip(Number(i));return}}let t;switch(r.obu_type){case n.ObuType.SequenceHeader:t=this.sequenceHeaderObu();break}let a=this.getPosition(),h=(a[0]-o[0])*8+(o[1]-a[1]);return i>0&&this.skip(Number(i)*8-h),{obu_header:r,obu_size:i,sequence_header_obu:t}}obuHeader(){if(!!this.f1())throw new Error("Invalid data");let r=this.f(4),i=!!this.f1(),o=!!this.f1();this.f1();let t;return i&&(t=this.obuExtensionHeader()),{obu_type:r,obu_extension_flag:i,obu_has_size_field:o,obu_extension_header:t}}obuExtensionHeader(){let e=this.f(3),r=this.f(2);return this.skip(3),{temporal_id:e,spatial_id:r}}static SelectScreenContentTools=2;static SelectIntegerMv=2;sequenceHeaderObu(){let e=this.f(3),r=!!this.f1(),i=!!this.f1(),o=!1,t,a=!1,h,c=!1,l=0,d=[],g=[],b=[],f=[],w=[],E,v;if(i)d[0]=0,g[0]=this.f(5),b[0]=0,f[0]=!1,w[0]=!1;else{o=!!this.f1(),o&&(t=this.timingInfo(),a=!!this.f1(),a&&(h=this.decoderModelInfo(),E=[])),c=!!this.f1(),c&&(v=[]),l=this.f(5);for(let T=0;T<=l;T+=1)d[T]=this.f(12),g[T]=this.f(5),g[T]>7?b[T]=this.f1():b[T]=0,a?(f[T]=!!this.f1(),f[T]&&(E[T]=this.operatingParametersInfo(h))):f[T]=!1,c&&(w[T]=!!this.f1(),w[T]&&(v[T]=this.f(4)))}let u=this.chooseOperatingPoint();this.#t=d[u];let y=this.f(4),_=this.f(4),k=this.f(y+1),D=this.f(_+1),L=!1,P,A;i||(L=!!this.f1(),L&&(P=this.f(4),A=this.f(3)));let s=!!this.f1(),x=!!this.f1(),m=!!this.f1(),W=!1,z=!1,H=!1,G=!1,O=!1,Q=!1,N=!1,I=!1,B=n.SelectScreenContentTools,U=!1,R=n.SelectIntegerMv,j;i||(W=!!this.f1(),z=!!this.f1(),H=!!this.f1(),G=!!this.f1(),O=!!this.f1(),O&&(Q=!!this.f1(),N=!!this.f1()),I=!!this.f1(),I||(B=this.f1()),B>0&&(U=!!this.f1(),U||(R=this.f1())),O&&(j=this.f(3)));let Y=!!this.f1(),S=!!this.f1(),F=!!this.f1(),V=this.colorConfig(e),J=!!this.f1();return{seq_profile:e,still_picture:r,reduced_still_picture_header:i,timing_info_present_flag:o,timing_info:t,decoder_model_info_present_flag:a,decoder_model_info:h,initial_display_delay_present_flag:c,initial_display_delay_minus_1:v,operating_points_cnt_minus_1:l,operating_point_idc:d,seq_level_idx:g,seq_tier:b,decoder_model_present_for_this_op:f,operating_parameters_info:E,initial_display_delay_present_for_this_op:w,frame_width_bits_minus_1:y,frame_height_bits_minus_1:_,max_frame_width_minus_1:k,max_frame_height_minus_1:D,frame_id_numbers_present_flag:L,delta_frame_id_length_minus_2:P,additional_frame_id_length_minus_1:A,use_128x128_superblock:s,enable_filter_intra:x,enable_intra_edge_filter:m,enable_interintra_compound:W,enable_masked_compound:z,enable_warped_motion:H,enable_dual_filter:G,enable_order_hint:O,enable_jnt_comp:Q,enable_ref_frame_mvs:N,seq_choose_screen_content_tools:I,seq_force_screen_content_tools:B,seq_choose_integer_mv:U,seq_force_integer_mv:R,order_hint_bits_minus_1:j,enable_superres:Y,enable_cdef:S,enable_restoration:F,color_config:V,film_grain_params_present:J}}searchSequenceHeaderObu(){for(;!this.ended;){let e=this.openBitstreamUnit();if(e&&e.sequence_header_obu)return e.sequence_header_obu}}timingInfo(){let e=this.f(32),r=this.f(32),i=!!this.f1(),o;return i&&(o=this.uvlc()),{num_units_in_display_tick:e,time_scale:r,equal_picture_interval:i,num_ticks_per_picture_minus_1:o}}decoderModelInfo(){let e=this.f(5),r=this.f(32),i=this.f(5),o=this.f(5);return{buffer_delay_length_minus_1:e,num_units_in_decoding_tick:r,buffer_removal_time_length_minus_1:i,frame_presentation_time_length_minus_1:o}}operatingParametersInfo(e){let r=e.buffer_delay_length_minus_1+1,i=this.f(r),o=this.f(r),t=!!this.f1();return{decoder_buffer_delay:i,encoder_buffer_delay:o,low_delay_mode_flag:t}}chooseOperatingPoint(){return 0}colorConfig(e){let r=!!this.f1(),i=!1,o=8;e===2&&r?(i=!!this.f1(),o=i?12:10):e<=2&&(o=r?10:8);let t=!1;e===1&&(t=!!this.f1());let a=!!this.f1(),h=n.ColorPrimaries.Unspecified,c=n.TransferCharacteristics.Unspecified,l=n.MatrixCoefficients.Unspecified;a&&(h=this.f(8),c=this.f(8),l=this.f(8));let d=!1,g,b,f=0,w=!1;if(t)d=!!this.f1(),g=!0,b=!0;else{if(h===n.ColorPrimaries.Bt709&&c===n.TransferCharacteristics.Srgb&&l===n.MatrixCoefficients.Identity)d=!0,g=!1,b=!1;else{switch(d=!!this.f1(),e){case 0:g=!0,b=!0;break;case 1:g=!1,b=!1;break;default:o==12?(g=!!this.f1(),g?b=!!this.f1():b=!1):(g=!0,b=!1);break}g&&b&&(f=this.f(2))}w=!!this.f1()}return{high_bitdepth:r,twelve_bit:i,BitDepth:o,mono_chrome:t,color_description_present_flag:a,color_primaries:h,transfer_characteristics:c,matrix_coefficients:l,color_range:d,subsampling_x:g,subsampling_y:b,chroma_sample_position:f,separate_uv_delta_q:w}}};function*Fe(n){let e=-1,r=0,i=!1;for(let o=0;o<n.length;o+=1){let t=n[o];if(i){if(t>3)throw new Error("Invalid data");i=!1;continue}if(t===0){r+=1;continue}let a=r;if(r=0,e===-1){if(a>=2&&t===1){e=o+1;continue}throw new Error("Invalid data")}if(!(a<2)){if(t===1){yield n.subarray(e,o-a),e=o+1;continue}if(a>2)throw new Error("Invalid data");switch(t){case 2:throw new Error("Invalid data");case 3:i=!0;break;default:break}}}if(i)throw new Error("Invalid data");yield n.subarray(e,n.length)}var he=class{#e;#t;#i;#n=0;#o=0;#r=7;#l=0;get byteLength(){return this.#t}get stopBitIndex(){return this.#i}get bytePosition(){return this.#o}get bitPosition(){return this.#r}get ended(){return this.#o>=this.#t&&this.#r<=this.#i}constructor(e){this.#e=e;for(let r=e.length-1;r>=0;r-=1){if(this.#e[r]===0)continue;let i=e[r];for(let o=0;o<8;o+=1)if((i>>o&1)===1){this.#t=r,this.#i=o,this.#s();return}}throw new Error("Stop bit not found")}#s(){if(this.#l=this.#e[this.#o],this.#n===2&&this.#l===3){this.#n=0,this.#o+=1,this.#s();return}this.#l===0?this.#n+=1:this.#n=0}next(){if(this.ended)throw new Error("Bit index out of bounds");let e=this.#l>>this.#r&1;return this.#r-=1,this.#r<0&&(this.#o+=1,this.#r=7,this.#s()),e}read(e){if(e>32)throw new Error("Read length too large");let r=0;for(let i=0;i<e;i+=1)r=r<<1|this.next();return r}#a(){if(this.#o>=this.#t&&this.#r<this.#i)throw new Error("Bit index out of bounds")}skip(e){if(e<=this.#r+1){this.#r-=e,this.#a();return}for(e-=this.#r+1,this.#o+=1,this.#r=7,this.#s(),this.#a();e>=8;e-=8)this.#o+=1,this.#s(),this.#a();this.#r=7-e,this.#a()}decodeExponentialGolombNumber(){let e=0;for(;this.next()===0;)e+=1;return e===0?0:(1<<e|this.read(e))-1}#d(){return{zeroCount:this.#n,bytePosition:this.#o,bitPosition:this.#r,byte:this.#l}}#p(e){this.#n=e.zeroCount,this.#o=e.bytePosition,this.#r=e.bitPosition,this.#l=e.byte}peek(e){let r=this.#d(),i=this.read(e);return this.#p(r),i}readBytes(e){let r=new Uint8Array(e);for(let i=0;i<e;i+=1)r[i]=this.read(8);return r}peekBytes(e){let r=this.#d(),i=this.readBytes(e);return this.#p(r),i}};var gt={Baseline:1,Main:2,Extended:4,High:8,High10:16,High422:32,High444:64,ConstrainedBaseline:65536,ConstrainedHigh:1<<19},bt={Level1:1,Level1b:2,Level11:4,Level12:8,Level13:16,Level2:32,Level21:64,Level22:128,Level3:256,Level31:512,Level32:1024,Level4:2048,Level41:4096,Level42:8192,Level5:16384,Level51:32768,Level52:65536,Level6:1<<17,Level61:1<<18,Level62:1<<19};function gn(n){let e=new he(n);if(e.next()!==0)throw new Error("Invalid data");let r=e.read(2);if(e.read(5)!==7)throw new Error("Invalid data");if(r===0)throw new Error("Invalid data");let o=e.read(8),t=e.peek(8),a=!!e.next(),h=!!e.next(),c=!!e.next(),l=!!e.next(),d=!!e.next(),g=!!e.next();if(e.read(2)!==0)throw new Error("Invalid data");let b=e.read(8),f=e.decodeExponentialGolombNumber();if(o===100||o===110||o===122||o===244||o===44||o===83||o===86||o===118||o===128||o===138||o===139||o===134){let A=e.decodeExponentialGolombNumber();if(A===3&&e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber(),e.next(),!!e.next()){let x=[];for(let m=0;m<(A!==3?8:12);m+=1)x[m]=!!e.next(),x[m]&&m<6}}e.decodeExponentialGolombNumber();let w=e.decodeExponentialGolombNumber();if(w===0)e.decodeExponentialGolombNumber();else if(w===1){e.next(),e.decodeExponentialGolombNumber(),e.decodeExponentialGolombNumber();let A=e.decodeExponentialGolombNumber(),s=[];for(let x=0;x<A;x+=1)s[x]=e.decodeExponentialGolombNumber()}e.decodeExponentialGolombNumber(),e.next();let E=e.decodeExponentialGolombNumber(),v=e.decodeExponentialGolombNumber(),u=e.next();u||e.next(),e.next();let y=!!e.next(),_,k,D,L;y?(_=e.decodeExponentialGolombNumber(),k=e.decodeExponentialGolombNumber(),D=e.decodeExponentialGolombNumber(),L=e.decodeExponentialGolombNumber()):(_=0,k=0,D=0,L=0);let P=!!e.next();return{profile_idc:o,constraint_set:t,constraint_set0_flag:a,constraint_set1_flag:h,constraint_set2_flag:c,constraint_set3_flag:l,constraint_set4_flag:d,constraint_set5_flag:g,level_idc:b,seq_parameter_set_id:f,pic_width_in_mbs_minus1:E,pic_height_in_map_units_minus1:v,frame_mbs_only_flag:u,frame_cropping_flag:y,frame_crop_left_offset:_,frame_crop_right_offset:k,frame_crop_top_offset:D,frame_crop_bottom_offset:L}}function bn(n){let e,r;for(let i of Fe(n))switch(i[0]&31){case 7:if(e=i,r)return{sequenceParameterSet:e,pictureParameterSet:r};break;case 8:if(r=i,e)return{sequenceParameterSet:e,pictureParameterSet:r};break;default:break}throw new Error("Invalid data")}function ze(n){let{sequenceParameterSet:e,pictureParameterSet:r}=bn(n),{profile_idc:i,constraint_set:o,level_idc:t,pic_width_in_mbs_minus1:a,pic_height_in_map_units_minus1:h,frame_mbs_only_flag:c,frame_crop_left_offset:l,frame_crop_right_offset:d,frame_crop_top_offset:g,frame_crop_bottom_offset:b}=gn(e),f=(a+1)*16,w=(h+1)*(2-c)*16,E=l*2,v=d*2,u=g*2,y=b*2,_=f-E-v,k=w-u-y;return{pictureParameterSet:r,sequenceParameterSet:e,profileIndex:i,constraintSet:o,levelIndex:t,encodedWidth:f,encodedHeight:w,cropLeft:E,cropRight:v,cropTop:u,cropBottom:y,croppedWidth:_,croppedHeight:k}}var Li={MainTierLevel1:1,HighTierLevel1:2,MainTierLevel2:4,HighTierLevel2:8,MainTierLevel21:16,HighTierLevel21:32,MainTierLevel3:64,HighTierLevel3:128,MainTierLevel31:256,HighTierLevel31:512,MainTierLevel4:1024,HighTierLevel4:2048,MainTierLevel41:4096,HighTierLevel41:8192,MainTierLevel5:16384,HighTierLevel5:32768,MainTierLevel51:65536,HighTierLevel51:1<<17,MainTierLevel52:1<<18,HighTierLevel52:1<<19,MainTierLevel6:1<<20,HighTierLevel6:1<<21,MainTierLevel61:1<<22,HighTierLevel61:1<<23,MainTierLevel62:1<<24,HighTierLevel62:1<<25};function _n(n){switch(n){case 0:case 3:return 1;case 1:case 2:return 2;default:throw new Error("Invalid chroma_format_idc")}}function vn(n){switch(n){case 0:case 2:case 3:return 1;case 1:return 2;default:throw new Error("Invalid chroma_format_idc")}}function xn(n){let e=new he(n);if(e.next()!==0)throw new Error("Invalid NALU header");let r=e.read(6),i=e.read(6),o=e.read(3);return{nal_unit_type:r,nuh_layer_id:i,nuh_temporal_id_plus1:o}}function yn(n){let e=new he(n),r=e.read(4),i=!!e.next(),o=!!e.next(),t=e.read(6),a=e.read(3),h=!!e.next();e.skip(16);let c=yt(e,!0,a),l=!!e.next(),d=[],g=[],b=[];for(let x=l?0:a;x<=a;x+=1)d[x]=e.decodeExponentialGolombNumber(),g[x]=e.decodeExponentialGolombNumber(),b[x]=e.decodeExponentialGolombNumber();let f=e.read(6),w=e.decodeExponentialGolombNumber(),E=[];for(let x=1;x<=w;x+=1){E[x]=[];for(let m=0;m<=f;m+=1)E[x][m]=!!e.next()}let v=!!e.next(),u,y,_,k,D,L,P,A;if(v){u=e.read(32),y=e.read(32),_=!!e.next(),_&&(k=e.decodeExponentialGolombNumber()),D=e.decodeExponentialGolombNumber(),L=[],P=[!0],A=[];for(let x=0;x<D;x+=1)L[x]=e.decodeExponentialGolombNumber(),x>0&&(P[x]=!!e.next()),A[x]=wt(e,P[x],a)}let s=!!e.next();return{vps_video_parameter_set_id:r,vps_base_layer_internal_flag:i,vps_base_layer_available_flag:o,vps_max_layers_minus1:t,vps_max_sub_layers_minus1:a,vps_temporal_id_nesting_flag:h,profileTierLevel:c,vps_sub_layer_ordering_info_present_flag:l,vps_max_dec_pic_buffering_minus1:d,vps_max_num_reorder_pics:g,vps_max_latency_increase_plus1:b,vps_max_layer_id:f,vps_num_layer_sets_minus1:w,layer_id_included_flag:E,vps_timing_info_present_flag:v,vps_num_units_in_tick:u,vps_time_scale:y,vps_poc_proportional_to_timing_flag:_,vps_num_ticks_poc_diff_one_minus1:k,vps_num_hrd_parameters:D,hrd_layer_set_idx:L,cprms_present_flag:P,hrdParameters:A,vps_extension_flag:s}}function wn(n){let e=new he(n),r=e.read(4),i=e.read(3),o=!!e.next(),t=yt(e,!0,i),a=e.decodeExponentialGolombNumber(),h=e.decodeExponentialGolombNumber(),c;h===3&&(c=!!e.next());let l=e.decodeExponentialGolombNumber(),d=e.decodeExponentialGolombNumber(),g=!!e.next(),b,f,w,E;g&&(b=e.decodeExponentialGolombNumber(),f=e.decodeExponentialGolombNumber(),w=e.decodeExponentialGolombNumber(),E=e.decodeExponentialGolombNumber());let v=e.decodeExponentialGolombNumber(),u=e.decodeExponentialGolombNumber(),y=e.decodeExponentialGolombNumber(),_=[],k=[],D=[],L=!!e.next();for(let $=L?0:i;$<=i;$+=1)_[$]=e.decodeExponentialGolombNumber(),k[$]=e.decodeExponentialGolombNumber(),D[$]=e.decodeExponentialGolombNumber();let P=e.decodeExponentialGolombNumber(),A=e.decodeExponentialGolombNumber(),s=e.decodeExponentialGolombNumber(),x=e.decodeExponentialGolombNumber(),m=e.decodeExponentialGolombNumber(),W=e.decodeExponentialGolombNumber(),z=!!e.next(),H,G;z&&(H=!!e.next(),H&&(G=Sn(e)));let O=!!e.next(),Q=!!e.next(),N=!!e.next(),I,B,U,R,j;N&&(I=e.read(4),B=e.read(4),U=e.decodeExponentialGolombNumber(),R=e.decodeExponentialGolombNumber(),j=!!e.next());let Y=e.decodeExponentialGolombNumber(),S=[];for(let $=0;$<Y;$+=1)S[$]=En(e,$,Y,S);let F=!!e.next(),V,J,T;if(F){V=e.decodeExponentialGolombNumber(),J=[],T=[];for(let $=0;$<V;$+=1)J[$]=e.read(y+4),T[$]=!!e.next()}let X=!!e.next(),Z=!!e.next(),q=!!e.next(),se;q&&(se=Pn(e,i));let ie=!!e.next(),ae,le,de,ee,ce;if(ie&&(ae=!!e.next(),le=!!e.next(),de=!!e.next(),ee=!!e.next(),ce=e.read(4)),ae)throw new Error("Not implemented");let pe;le&&(pe=Cn(e));let He;if(de&&(He=Ln(e)),ee)throw new Error("Not implemented");let nt;if(ce){nt=[];let $=0;for(;!e.ended;)nt[$]=!!e.next(),$+=1}return{sps_video_parameter_set_id:r,sps_max_sub_layers_minus1:i,sps_temporal_id_nesting_flag:o,profileTierLevel:t,sps_seq_parameter_set_id:a,chroma_format_idc:h,separate_colour_plane_flag:c,pic_width_in_luma_samples:l,pic_height_in_luma_samples:d,conformance_window_flag:g,conf_win_left_offset:b,conf_win_right_offset:f,conf_win_top_offset:w,conf_win_bottom_offset:E,bit_depth_luma_minus8:v,bit_depth_chroma_minus8:u,log2_max_pic_order_cnt_lsb_minus4:y,sps_sub_layer_ordering_info_present_flag:L,sps_max_dec_pic_buffering_minus1:_,sps_max_num_reorder_pics:k,sps_max_latency_increase_plus1:D,log2_min_luma_coding_block_size_minus3:P,log2_diff_max_min_luma_coding_block_size:A,log2_min_luma_transform_block_size_minus2:s,log2_diff_max_min_luma_transform_block_size:x,max_transform_hierarchy_depth_inter:m,max_transform_hierarchy_depth_intra:W,scaling_list_enabled_flag:z,sps_scaling_list_data_present_flag:H,scalingListData:G,amp_enabled_flag:O,sample_adaptive_offset_enabled_flag:Q,pcm_enabled_flag:N,pcm_sample_bit_depth_luma_minus1:I,pcm_sample_bit_depth_chroma_minus1:B,log2_min_pcm_luma_coding_block_size_minus3:U,log2_diff_max_min_pcm_luma_coding_block_size:R,pcm_loop_filter_disabled_flag:j,num_short_term_ref_pic_sets:Y,shortTermRefPicSets:S,long_term_ref_pics_present_flag:F,num_long_term_ref_pics_sps:V,lt_ref_pic_poc_lsb_sps:J,used_by_curr_pic_lt_sps_flag:T,sps_temporal_mvp_enabled_flag:X,strong_intra_smoothing_enabled_flag:Z,vui_parameters_present_flag:q,vuiParameters:se,sps_extension_present_flag:ie,sps_range_extension_flag:ae,sps_multilayer_extension_flag:le,sps_3d_extension_flag:de,sps_scc_extension_flag:ee,sps_extension_4bits:ce,spsMultilayerExtension:pe,sps3dExtension:He,sps_extension_data_flag:nt}}function _t(n){let e=n.read(2),r=!!n.next(),i=n.read(5),o=n.peekBytes(4),t=[];for(let L=0;L<32;L+=1)t[L]=!!n.next();let a=n.peekBytes(6),h=!!n.next(),c=!!n.next(),l=!!n.next(),d=!!n.next(),g,b,f,w,E,v,u,y,_,k;i===4||t[4]||i===5||t[5]||i===6||t[6]||i===7||t[7]||i===8||t[8]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(g=!!n.next(),b=!!n.next(),f=!!n.next(),w=!!n.next(),E=!!n.next(),v=!!n.next(),u=!!n.next(),y=!!n.next(),_=!!n.next(),i===5||t[5]||i===9||t[9]||i===10||t[10]||i===11||t[11]?(k=!!n.next(),n.skip(33)):n.skip(34)):i===2||t[2]?(n.skip(7),y=!!n.next(),n.skip(35)):n.skip(43);let D;return i===1||t[1]||i===2||t[2]||i===3||t[3]||i===4||t[4]||i===5||t[5]||i===9||t[9]||i===11||t[11]?D=!!n.next():n.skip(1),{profile_space:e,tier_flag:r,profile_idc:i,profileCompatibilitySet:o,profile_compatibility_flag:t,constraintSet:a,progressive_source_flag:h,interlaced_source_flag:c,non_packed_constraint_flag:l,frame_only_constraint_flag:d,max_12bit_constraint_flag:g,max_10bit_constraint_flag:b,max_8bit_constraint_flag:f,max_422chroma_constraint_flag:w,max_420chroma_constraint_flag:E,max_monochrome_constraint_flag:v,intra_constraint_flag:u,one_picture_only_constraint_flag:y,lower_bit_rate_constraint_flag:_,max_14bit_constraint_flag:k,inbld_flag:D}}function yt(n,e,r){let i;e&&(i=_t(n));let o=n.read(8),t=[],a=[];for(let l=0;l<r;l+=1)t[l]=!!n.next(),a[l]=!!n.next();if(r>0)for(let l=r;l<8;l+=1)n.read(2);let h=[],c=[];for(let l=0;l<r;l+=1)t[l]&&(h[l]=_t(n)),a[l]&&(c[l]=n.read(8));return{generalProfileTier:i,general_level_idc:o,sub_layer_profile_present_flag:t,sub_layer_level_present_flag:a,subLayerProfileTier:h,sub_layer_level_idc:c}}function Sn(n){let e=[];for(let r=0;r<4;r+=1){e[r]=[];for(let i=0;i<6;i+=r===3?3:1)if(!!!n.next())n.decodeExponentialGolombNumber();else{let t=8,a=Math.min(64,1<<4+(r<<1));r>1&&(t=n.decodeExponentialGolombNumber()+8),e[r][i]=[];for(let h=0;h<a;h+=1){let c=n.decodeExponentialGolombNumber();t=(t+c+256)%256,e[r][i][h]=t}}}return e}function En(n,e,r,i){let o=!1;e!==0&&(o=!!n.next());let t=0,a=!1,h=0,c=[],l=[],d=0,g=0,b=[],f=[],w=[],E=[];if(o){e===r&&(t=n.decodeExponentialGolombNumber()),a=!!n.next(),h=n.decodeExponentialGolombNumber();let v=e-(t+1),u=i[v],y=u.num_negative_pics+u.num_positive_pics;for(let m=0;m<=y;m+=1)c[m]=!!n.next(),c[m]?l[m]=!0:l[m]=!!n.next();let _=(1-2*Number(a))*(h+1),k=[],D=[],L=[],P=[],A=0;for(let m=0;m<u.num_negative_pics;m+=1)A-=u.delta_poc_s0_minus1[m]+1,k[m]=A;A=0;for(let m=0;m<u.num_positive_pics;m+=1)A+=u.delta_poc_s1_minus1[m]+1,D[m]=A;let s=0;if(u.num_positive_pics>0)for(let m=u.num_positive_pics-1;m>=0;m-=1)A=D[m]+_,A<0&&l[u.num_negative_pics+m]&&(L[s]=A,f[s]=c[u.num_negative_pics+m],s+=1);_<0&&l[y]&&(L[s]=_,f[s]=c[y],s+=1);for(let m=0;m<u.num_negative_pics;m+=1)A=k[m]+_,A<0&&l[m]&&(L[s]=A,f[s]=c[m],s+=1);d=s;let x=0;for(s=0;s<d;s+=1){let m=L[s];b[s]=-(m-x-1),x=m}if(s=0,u.num_negative_pics>0)for(let m=u.num_negative_pics-1;m>=0;m-=1)A=k[m]+_,A>0&&l[m]&&(P[s]=A,E[s]=c[m],s+=1);_>0&&l[y]&&(P[s]=_,E[s]=c[y],s+=1);for(let m=0;m<u.num_positive_pics;m+=1)A=D[m]+_,A>0&&l[u.num_negative_pics+m]&&(P[s]=A,E[s]=c[u.num_negative_pics+m],s+=1);for(g=s,x=0,s=0;s<g;s+=1){let m=P[s];w[s]=m-x-1,x=m}}else{d=n.decodeExponentialGolombNumber(),g=n.decodeExponentialGolombNumber();for(let v=0;v<d;v+=1)b[v]=n.decodeExponentialGolombNumber(),f[v]=!!n.next();for(let v=0;v<g;v+=1)w[v]=n.decodeExponentialGolombNumber(),E[v]=!!n.next()}return{stRpsIdx:e,num_short_term_ref_pic_sets:r,inter_ref_pic_set_prediction_flag:o,delta_idx_minus1:t,delta_rps_sign:a,abs_delta_rps_minus1:h,used_by_curr_pic_flag:c,use_delta_flag:l,num_negative_pics:d,num_positive_pics:g,delta_poc_s0_minus1:b,used_by_curr_pic_s0_flag:f,delta_poc_s1_minus1:w,used_by_curr_pic_s1_flag:E}}var Tn={Unspecified:0,Square:1,_12_11:2,_10_11:3,_16_11:4,_40_33:5,_24_11:6,_20_11:7,_32_11:8,_80_33:9,_18_11:10,_15_11:11,_64_33:12,_160_99:13,_4_3:15,_3_2:16,_2_1:17,Extended:255};function Pn(n,e){let r=!!n.next(),i,o,t;r&&(i=n.read(8),i===Tn.Extended&&(o=n.read(16),t=n.read(16)));let a=!!n.next(),h;a&&(h=!!n.next());let c=!!n.next(),l,d,g,b,f,w;c&&(l=n.read(3),d=!!n.next(),g=!!n.next(),g&&(b=n.read(8),f=n.read(8),w=n.read(8)));let E=!!n.next(),v,u;E&&(v=n.decodeExponentialGolombNumber(),u=n.decodeExponentialGolombNumber());let y=!!n.next(),_=!!n.next(),k=!!n.next(),D=!!n.next(),L,P,A,s;D&&(L=n.decodeExponentialGolombNumber(),P=n.decodeExponentialGolombNumber(),A=n.decodeExponentialGolombNumber(),s=n.decodeExponentialGolombNumber());let x=!!n.next(),m,W,z,H,G,O;x&&(m=n.read(32),W=n.read(32),z=!!n.next(),z&&(H=n.decodeExponentialGolombNumber()),G=!!n.next(),G&&(O=wt(n,!0,e)));let Q=!!n.next(),N,I,B,U,R,j,Y,S;return Q&&(N=!!n.next(),I=!!n.next(),B=!!n.next(),U=n.decodeExponentialGolombNumber(),R=n.decodeExponentialGolombNumber(),j=n.decodeExponentialGolombNumber(),Y=n.decodeExponentialGolombNumber(),S=n.decodeExponentialGolombNumber()),{aspect_ratio_info_present_flag:r,aspect_ratio_idc:i,sar_width:o,sar_height:t,overscan_info_present_flag:a,overscan_appropriate_flag:h,video_signal_type_present_flag:c,video_format:l,video_full_range_flag:d,colour_description_present_flag:g,colour_primaries:b,transfer_characteristics:f,matrix_coeffs:w,chroma_loc_info_present_flag:E,chroma_sample_loc_type_top_field:v,chroma_sample_loc_type_bottom_field:u,neutral_chroma_indication_flag:y,field_seq_flag:_,frame_field_info_present_flag:k,default_display_window_flag:D,def_disp_win_left_offset:L,def_disp_win_right_offset:P,def_disp_win_top_offset:A,def_disp_win_bottom_offset:s,vui_timing_info_present_flag:x,vui_num_units_in_tick:m,vui_time_scale:W,vui_poc_proportional_to_timing_flag:z,vui_num_ticks_poc_diff_one_minus1:H,vui_hrd_parameters_present_flag:G,vui_hrd_parameters:O,bitstream_restriction_flag:Q,tiles_fixed_structure_flag:N,motion_vectors_over_pic_boundaries_flag:I,restricted_ref_pic_lists_flag:B,min_spatial_segmentation_idc:U,max_bytes_per_pic_denom:R,max_bits_per_min_cu_denom:j,log2_max_mv_length_horizontal:Y,log2_max_mv_length_vertical:S}}function wt(n,e,r){let i,o,t,a,h,c,l,d,g,b,f,w,E;e&&(i=!!n.next(),o=!!n.next(),(i||o)&&(t=!!n.next(),t&&(a=n.read(8),h=n.read(5),c=!!n.next(),l=n.read(5)),d=n.read(4),g=n.read(4),t&&(b=n.read(4)),f=n.read(5),w=n.read(5),E=n.read(5)));let v=[],u=[],y=[],_=[],k=[],D=[],L=[];for(let P=0;P<=r;P+=1)v[P]=!!n.next(),v[P]||(u[P]=!!n.next()),u[P]?y[P]=n.decodeExponentialGolombNumber():_[P]=!!n.next(),_[P]||(k[P]=n.decodeExponentialGolombNumber()),i&&(D[P]=vt(n,P,xt(k[P]))),o&&(L[P]=vt(n,P,xt(k[P])));return{nal_hrd_parameters_present_flag:i,vcl_hrd_parameters_present_flag:o,sub_pic_hrd_params_present_flag:t,tick_divisor_minus2:a,du_cpb_removal_delay_increment_length_minus1:h,sub_pic_cpb_params_in_pic_timing_sei_flag:c,dpb_output_delay_du_length_minus1:l,bit_rate_scale:d,cpb_size_scale:g,cpb_size_du_scale:b,initial_cpb_removal_delay_length_minus1:f,au_cpb_removal_delay_length_minus1:w,dpb_output_delay_length_minus1:E,fixed_pic_rate_general_flag:v,fixed_pic_rate_within_cvs_flag:u,elemental_duration_in_tc_minus1:y,low_delay_hrd_flag:_,cpb_cnt_minus1:k,nalHrdParameters:D,vclHrdParameters:L}}function vt(n,e,r){let i=[],o=[],t=[],a=[],h=[];for(let c=0;c<r;c+=1)i[c]=n.decodeExponentialGolombNumber(),o[c]=n.decodeExponentialGolombNumber(),e>0&&(h[c]=!!n.next());return{bit_rate_value_minus1:i,cpb_size_value_minus1:o,cpb_size_du_value_minus1:t,bit_rate_du_value_minus1:a,cbr_flag:h}}function xt(n){return n+1}function kn(n){let e,r,i,o=0;for(let t of Fe(n)){let a=xn(t),h={...a,data:t,rbsp:t.subarray(2)};switch(a.nal_unit_type){case 32:e=h;break;case 33:r=h;break;case 34:i=h;break;default:continue}if(o+=1,o===3)return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}}throw new Error("Invalid data")}function Cn(n){return{inter_view_mv_vert_constraint_flag:!!n.next()}}function Ln(n){let e=[],r=[];e[0]=!!n.next(),r[0]=!!n.next();let i=n.decodeExponentialGolombNumber(),o=!!n.next(),t=!!n.next(),a=!!n.next(),h=!!n.next();e[1]=!!n.next(),r[1]=!!n.next();let c=!!n.next(),l=n.decodeExponentialGolombNumber(),d=!!n.next(),g=!!n.next(),b=!!n.next(),f=!!n.next(),w=!!n.next();return{iv_di_mc_enabled_flag:e,iv_mv_scal_enabled_flag:r,log2_ivmc_sub_pb_size_minus3:i,iv_res_pred_enabled_flag:o,depth_ref_enabled_flag:t,vsp_mc_enabled_flag:a,dbbp_enabled_flag:h,tex_mc_enabled_flag:c,log2_texmc_sub_pb_size_minus3:l,intra_contour_enabled_flag:d,intra_dc_only_wedge_enabled_flag:g,cqt_cu_part_pred_enabled_flag:b,inter_dc_only_enabled_flag:f,skip_intra_enabled_flag:w}}function St(n){let{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i}=kn(n),{profileTierLevel:{generalProfileTier:{profile_space:o,tier_flag:t,profile_idc:a,profileCompatibilitySet:h,constraintSet:c},general_level_idc:l}}=yn(e.rbsp),{chroma_format_idc:d,pic_width_in_luma_samples:g,pic_height_in_luma_samples:b,conf_win_left_offset:f=0,conf_win_right_offset:w=0,conf_win_top_offset:E=0,conf_win_bottom_offset:v=0}=wn(r.rbsp),u=_n(d),y=vn(d),_=g-u*(f+w),k=b-y*(E+v);return{videoParameterSet:e,sequenceParameterSet:r,pictureParameterSet:i,generalProfileSpace:o,generalProfileIndex:a,generalProfileCompatibilitySet:h,generalTierFlag:t,generalLevelIndex:l,generalConstraintSet:c,encodedWidth:g,encodedHeight:b,cropLeft:f,cropRight:w,cropTop:E,cropBottom:v,croppedWidth:_,croppedHeight:k}}function rt(n){return n.toString(16).toUpperCase()}function We(n){return n.toString(16).toUpperCase().padStart(2,"0")}function we(n){return n.toString(10).padStart(2,"0")}var Oe=class{#e;#t;#i;#n;#o=!1;constructor(e,r,i){this.#e=e,this.#t=r,this.#i=i}#r(e){let i=new be(e).searchSequenceHeaderObu();if(!i)return;let{seq_profile:o,seq_level_idx:[t=0],max_frame_width_minus_1:a,max_frame_height_minus_1:h,color_config:{BitDepth:c,mono_chrome:l,subsampling_x:d,subsampling_y:g,chroma_sample_position:b,color_description_present_flag:f}}=i,w,E,v,u;f?{color_primaries:w,transfer_characteristics:E,matrix_coefficients:v,color_range:u}=i.color_config:(w=be.ColorPrimaries.Bt709,E=be.TransferCharacteristics.Bt709,v=be.MatrixCoefficients.Bt709,u=!1);let y=a+1,_=h+1;this.#t(y,_);let k=["av01",o.toString(16),we(t)+(i.seq_tier[0]?"H":"M"),we(c),l?"1":"0",(d?"1":"0")+(g?"1":"0")+b.toString(),we(w),we(E),we(v),u?"1":"0"].join(".");this.#n={codec:k,hardwareAcceleration:this.#i?.hardwareAcceleration??"no-preference",optimizeForLatency:!0},this.#o=!1}decode(e){if(e.type!=="configuration"){if(this.#r(e.data),!this.#n)throw new Error("Decoder not configured");e.keyframe&&(this.#e.decodeQueueSize?(this.#e.reset(),this.#e.configure(this.#n),this.#o=!0):this.#o||(this.#e.configure(this.#n),this.#o=!0)),this.#e.decode(new EncodedVideoChunk({type:e.keyframe?"key":"delta",timestamp:0,data:e.data}))}}};var Se=class{#e;#t;#i=!1;constructor(e){this.#e=e}#n(e,r){this.#e.configure(e),this.#i=!0;let{raw:i}=e,o=new Uint8Array(i.length+r.data.length);o.set(i,0),o.set(r.data,i.length),this.#e.decode(new EncodedVideoChunk({type:"key",timestamp:0,data:o}))}decode(e){if(e.type==="configuration"){this.#t={...this.configure(e.data),raw:e.data},this.#i=!1;return}if(!this.#t)throw new Error("Decoder not configured");if(e.keyframe){if(this.#e.decodeQueueSize){this.#e.reset(),this.#n(this.#t,e);return}if(!this.#i){this.#n(this.#t,e);return}}if(!this.#i){if(e.keyframe===void 0){this.#n(this.#t,e);return}throw new Error("Expect a keyframe but got a delta frame")}this.#e.decode(new EncodedVideoChunk({type:e.keyframe===!1?"delta":"key",timestamp:0,data:e.data}))}};var Xe=class extends Se{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{profileIndex:r,constraintSet:i,levelIndex:o,croppedWidth:t,croppedHeight:a}=ze(e);return this.#e(t,a),{codec:"avc1."+We(r)+We(i)+We(o),hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var je=class extends Se{#e;#t;constructor(e,r,i){super(e),this.#e=r,this.#t=i}configure(e){let{generalProfileSpace:r,generalProfileIndex:i,generalProfileCompatibilitySet:o,generalTierFlag:t,generalLevelIndex:a,generalConstraintSet:h,croppedWidth:c,croppedHeight:l}=St(e);return this.#e(c,l),{codec:["hev1",["","A","B","C"][r]+i.toString(),rt(mt(o,0)),(t?"H":"L")+a.toString(),...Array.from(h,rt)].join("."),codedWidth:c,codedHeight:l,hardwareAcceleration:this.#t?.hardwareAcceleration??"no-preference",optimizeForLatency:!0}}};var Ye=class{#e=[];constructor(){this.dispose=this.dispose.bind(this)}addDisposable(e){return this.#e.push(e),e}dispose(){for(let e of this.#e)e.dispose();this.#e=[]}};var Ee=class{listeners=[];constructor(){this.event=this.event.bind(this)}addEventListener(e){this.listeners.push(e);let r=()=>{let i=this.listeners.indexOf(e);i!==-1&&this.listeners.splice(i,1)};return r.dispose=r,r}event=(e,r,...i)=>{let o={listener:e,thisArg:r,args:i};return this.addEventListener(o)};fire(e){for(let r of this.listeners.slice())r.listener.call(r.thisArg,e,...r.args)}dispose(){this.listeners.length=0}};var Et=Symbol("undefined"),Te=class extends Ee{#e=Et;addEventListener(e){return this.#e!==Et&&e.listener.call(e.thisArg,this.#e,...e.args),super.addEventListener(e)}fire(e){this.#e=e,super.fire(e)}};var qe=class{#e;#t=new ReadableStream({start:e=>{this.#e=e},pull:e=>{e.enqueue(this.#n())}},{highWaterMark:0});#i=this.#t.getReader();#n;#o=0;#r;constructor(e,r){this.#n=e,this.#r=r}async borrow(){return(await this.#i.read()).value}return(e){this.#o<this.#r&&(this.#e.enqueue(e),this.#o+=1)}};var Ve=class{#e;#t;constructor(){typeof OffscreenCanvas<"u"?this.#e=new OffscreenCanvas(1,1):(this.#e=document.createElement("canvas"),this.#e.width=1,this.#e.height=1),this.#t=this.#e.getContext("bitmaprenderer",{alpha:!1})}async capture(e){this.#e.width=e.displayWidth,this.#e.height=e.displayHeight;let r=await createImageBitmap(e);return this.#t.transferFromImageBitmap(r),this.#e instanceof OffscreenCanvas?await this.#e.convertToBlob({type:"image/png"}):new Promise((i,o)=>{this.#e.toBlob(t=>{t?i(t):o(new Error("Failed to convert canvas to blob"))},"image/png")})}};var Tt=new qe(()=>new Ve,4),Ie=class{static get isSupported(){return typeof globalThis.VideoDecoder<"u"}static capabilities={h264:{},h265:{},av1:{}};#e;get codec(){return this.#e}#t;get renderer(){return this.#t}#i;#n;#o;get writable(){return this.#o}#r;#l;#s=0;#a=0;get framesRendered(){return this.#a}#d=0;get framesSkipped(){return this.#d}#p=new Te;get sizeChanged(){return this.#p.event}#g=0;get width(){return this.#g}#b=0;get height(){return this.#b}#u;#m=!1;#c;#f;#_=0;constructor({codec:e,renderer:r,...i}){switch(this.#e=e,this.#t=r,this.#i=i,this.#u=new VideoDecoder({output:o=>{if(this.#f?.close(),this.#f=o.clone(),this.#m){this.#c&&(this.#c.close(),this.#d+=1),this.#c=o;return}this.#x(o)},error:o=>{this.#v(o)}}),this.#e){case ye.H264:this.#n=new Xe(this.#u,this.#h,this.#i);break;case ye.H265:this.#n=new je(this.#u,this.#h,this.#i);break;case ye.AV1:this.#n=new Oe(this.#u,this.#h,this.#i);break;default:throw new Error(`Unsupported codec: ${this.#e}`)}this.#o=new Re({start:o=>{this.#r?o.error(this.#r):this.#l=o},write:o=>{this.#n.decode(o)}}),this.#y()}#v(e){if(this.#l)try{this.#l.error(e)}catch{}else this.#r=e}async#x(e){try{if(this.#m=!0,this.#h(e.displayWidth,e.displayHeight),await this.#t.draw(e),this.#s+=1,e.close(),this.#c){let r=this.#c;this.#c=void 0,await this.#x(r)}this.#m=!1}catch(r){this.#v(r)}}#h=(e,r)=>{this.#t.setSize(e,r),this.#g=e,this.#b=r,this.#p.fire({width:e,height:r})};#y=()=>{this.#s>0&&(this.#a+=1,this.#d+=this.#s-1,this.#s=0),this.#_=requestAnimationFrame(this.#y)};async snapshot(){let e=this.#f;if(!e)return;let r=await Tt.borrow(),i=await r.capture(e);return Tt.return(r),i}dispose(){cancelAnimationFrame(this.#_),this.#u.state!=="closed"&&this.#u.close(),this.#c?.close(),this.#f?.close()}};var Pe=ve(Ct(),1),jt=ve(zt(),1);var In={},Ne,Wt=!1,ot=[],Ke=0,st=new Map;function An(n,e){return st.set(n,e),{dispose(){st.delete(n)}}}var Qe=class extends Ye{streamId;#e=new Ee;get onPictureReady(){return this.#e.event}constructor(e){super(),this.streamId=e,this.addDisposable(An(e,this.#t))}#t=e=>{this.#e.fire(e)};feed(e){Ne.postMessage({type:"decode",data:e,offset:0,length:e.byteLength,renderStateId:this.streamId},[e])}dispose(){super.dispose(),Ne.postMessage({type:"release",renderStateId:this.streamId})}};function Ot(){if(Ne||(Ne=new Worker(new URL("./worker.js",In.url),{type:"module"}),Ne.addEventListener("message",({data:e})=>{switch(e.type){case"decoderReady":Wt=!0;for(let r of ot)r.resolve(new Qe(Ke)),Ke+=1;ot.length=0;break;case"pictureReady":st.get(e.renderStateId)?.(e);break}})),!Wt){let e=new ge;return ot.push(e),e.promise}let n=new Qe(Ke);return Ke+=1,Promise.resolve(n)}var Nn=()=>{};function ke(){if(typeof document<"u")return document.createElement("canvas");if(typeof OffscreenCanvas<"u")return new OffscreenCanvas(1,1);throw new Error("no canvas input found nor any canvas can be created")}var Xt=class{static capabilities={h264:{maxProfile:gt.Baseline,maxLevel:bt.Level4}};#e;get renderer(){return this.#e}#t=new Te;get sizeChanged(){return this.#t.event}#i=0;get width(){return this.#i}#n=0;get height(){return this.#n}#o=0;get framesRendered(){return this.#o}#r=0;get framesSkipped(){return this.#r}#l;get writable(){return this.#l}#s;#a;constructor({canvas:e}={}){e?this.#e=e:this.#e=ke(),this.#l=new Re({write:async r=>{switch(r.type){case"configuration":await this.#d(r.data);break;case"data":{if(!this.#a)throw new Error("Decoder not configured");(await this.#a.promise).feed(r.data.slice().buffer);break}}}})}async#d(e){if(this.dispose(),this.#a=new ge,!this.#s){let w=ke(),E={failIfMajorPerformanceCaveat:!0},v=w.getContext("webgl2",E)||w.getContext("webgl",E);this.#s=jt.default.attach(this.#e,{webGL:!!v})}let{encodedWidth:r,encodedHeight:i,croppedWidth:o,croppedHeight:t,cropLeft:a,cropTop:h}=ze(e);this.#i=o,this.#n=t,this.#t.fire({width:o,height:t});let c=r/2,l=i/2,d=Pe.default.format({width:r,height:i,chromaWidth:c,chromaHeight:l,cropLeft:a,cropTop:h,cropWidth:o,cropHeight:t,displayWidth:o,displayHeight:t}),g=await Ot();this.#a.resolve(g);let b=r*i,f=b+c*l;g.onPictureReady(({data:w})=>{this.#o+=1;let E=new Uint8Array(w),v=Pe.default.frame(d,Pe.default.lumaPlane(d,E,r,0),Pe.default.chromaPlane(d,E,c,b),Pe.default.chromaPlane(d,E,c,f));this.#s.drawFrame(v)}),g.feed(e.slice().buffer)}dispose(){this.#a?.promise.then(e=>e.dispose()).catch(Nn),this.#a=void 0}};var Ce=class{#e;get canvas(){return this.#e}constructor(e){e?this.#e=e:this.#e=ke()}setSize(e,r){(this.#e.width!==e||this.#e.height!==r)&&(this.#e.width=e,this.#e.height=r)}};var Je=class extends Ce{#e;constructor(e){super(e),this.#e=this.canvas.getContext("bitmaprenderer",{alpha:!1})}async draw(e){let r=await createImageBitmap(e);this.#e.transferFromImageBitmap(r)}};var Dn=Promise.resolve();function Yt(n,e){let r={powerPreference:"low-power",alpha:!1,failIfMajorPerformanceCaveat:!0,preserveDrawingBuffer:!!e};return n.getContext("webgl2",r)||n.getContext("webgl",r)}var De=class n extends Ce{static vertexShaderSource=`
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
`;static get isSupported(){let e=ke();return!!Yt(e)}#e;constructor(e,r){super(e);let i=Yt(this.canvas,r);if(!i)throw new Error("WebGL not supported");this.#e=i;let o=i.createShader(i.VERTEX_SHADER);if(i.shaderSource(o,n.vertexShaderSource),i.compileShader(o),!i.getShaderParameter(o,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(o));let t=i.createShader(i.FRAGMENT_SHADER);if(i.shaderSource(t,n.fragmentShaderSource),i.compileShader(t),!i.getShaderParameter(t,i.COMPILE_STATUS))throw new Error(i.getShaderInfoLog(t));let a=i.createProgram();if(i.attachShader(a,o),i.attachShader(a,t),i.linkProgram(a),!i.getProgramParameter(a,i.LINK_STATUS))throw new Error(i.getProgramInfoLog(a));i.useProgram(a);let h=i.createBuffer();i.bindBuffer(i.ARRAY_BUFFER,h),i.bufferData(i.ARRAY_BUFFER,new Float32Array([-1,-1,-1,1,1,1,1,-1]),i.STATIC_DRAW);let c=i.getAttribLocation(a,"xy");i.vertexAttribPointer(c,2,i.FLOAT,!1,0,0),i.enableVertexAttribArray(c);let l=i.createTexture();i.bindTexture(i.TEXTURE_2D,l),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MAG_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_MIN_FILTER,i.NEAREST),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_S,i.CLAMP_TO_EDGE),i.texParameteri(i.TEXTURE_2D,i.TEXTURE_WRAP_T,i.CLAMP_TO_EDGE)}draw(e){let r=this.#e;return r.texImage2D(r.TEXTURE_2D,0,r.RGBA,r.RGBA,r.UNSIGNED_BYTE,e),r.viewport(0,0,r.drawingBufferWidth,r.drawingBufferHeight),r.drawArrays(r.TRIANGLE_FAN,0,4),Dn}};function Bn({size:n=28}){return M.default.createElement("svg",{width:n,height:n,viewBox:"0 0 24 24",fill:"none",stroke:"currentColor",strokeWidth:"1.5",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},M.default.createElement("rect",{x:"6.5",y:"2.5",width:"11",height:"19",rx:"2.5"}),M.default.createElement("line",{x1:"10.5",y1:"18.2",x2:"13.5",y2:"18.2"}))}function Mn(n,e,r,i,o){let t;n==="shizuku-h264"?t=`Shizuku H.264 ${r}fps`:n==="adb-scrcpy"?t=`USB H.264 ${r}fps`:n==="shizuku-snapshot"?t="Shizuku \u9759\u5E27":n==="adb-snapshot"?t="ADB \u9759\u5E27":t=e==="h264"?`H.264 ${r}fps`:"\u9759\u5E27";let a=[t];return i!==null&&a.push(`${i}ms`),o!==0&&a.push(`\u865A\u62DF\u5C4F #${o}`),a.join(" \xB7 ")}function qt(n){let{registerFrameHandler:e,controlMode:r,onSendControl:i,onRequestTakeover:o,activeDisplayId:t,activeTransport:a,rttMs:h,phase:c,hasConnection:l,errorMessage:d,lanPhones:g,busy:b,onQuickConnect:f,onConnectLanPhone:w}=n,E=(0,M.useRef)(null),v=(0,M.useRef)(null),u=(0,M.useRef)(null),y=(0,M.useRef)({width:1080,height:2400}),_=(0,M.useRef)(null),k=(0,M.useRef)(0),D=(0,M.useRef)(null),L=(0,M.useRef)({count:0,lastMark:performance.now()}),[P,A]=(0,M.useState)("none"),[s,x]=(0,M.useState)(null),[m,W]=(0,M.useState)(0),[z,H]=(0,M.useState)(!1),[G,O]=(0,M.useState)(""),Q=(0,M.useRef)(null),N=()=>{let T=u.current;if(u.current=null,!!T){try{T.disposeSizeListener?.()}catch{}try{T.writer.releaseLock()}catch{}try{T.decoder.dispose()}catch{}}},I=()=>{if(u.current)return u.current;let T=v.current;if(!T||!Ie.isSupported)return null;try{let X=De.isSupported?new De(T,!1):new Je(T),Z=new Ie({codec:ye.H264,renderer:X}),q=Z.sizeChanged(({width:ae,height:le})=>{ae>0&&le>0&&(y.current={width:ae,height:le})}),se=Z.writable.getWriter(),ie={decoder:Z,writer:se,configured:!1,disposeSizeListener:typeof q=="function"?q:void 0};return u.current=ie,ie}catch{return null}};(0,M.useEffect)(()=>{let T=e(X=>{if(X.byteLength<=14)return;let Z=new DataView(X),q=Z.getUint8(0),se=Z.getUint32(1,!1),ie=Z.getUint32(5,!1),ae=Z.getUint8(13),le=new Uint8Array(X,14);se>0&&ie>0&&(y.current={width:se,height:ie});let de=performance.now();if(L.current.count+=1,de-L.current.lastMark>=1e3){let ee=Math.round(L.current.count*1e3/(de-L.current.lastMark));W(ee),L.current={count:0,lastMark:de}}if(q===3){let ee=new Blob([le],{type:"image/png"}),ce=URL.createObjectURL(ee),pe=D.current;D.current=ce,x(ce),A("snapshot"),pe&&window.setTimeout(()=>URL.revokeObjectURL(pe),250);return}if(q===1||q===2){let ee=I();if(!ee)return;if(A("h264"),q===1)ee.configured=!0,ee.writer.write({type:"configuration",data:le}).catch(()=>{N()});else if(ee.configured){let ce=(ae&1)!==0,pe=BigInt(Math.round(de))*1000n;ee.writer.write({type:"data",keyframe:ce,pts:pe,data:le}).catch(()=>{N()})}}});return()=>{T(),N(),D.current&&(URL.revokeObjectURL(D.current),D.current=null),Q.current!==null&&window.clearTimeout(Q.current)}},[e]),(0,M.useEffect)(()=>{(c==="idle"||c==="revoked")&&(N(),A("none"),x(null),W(0))},[c]),(0,M.useEffect)(()=>{r==="view-only"&&(_.current=null)},[r]);let B=(T,X)=>{let Z=E.current;if(!Z)return null;let q=Z.getBoundingClientRect(),{width:se,height:ie}=y.current;if(q.width<=0||q.height<=0||se<=0||ie<=0)return null;let ae=Math.min(q.width/se,q.height/ie),le=se*ae,de=ie*ae,ee=q.left+(q.width-le)/2,ce=q.top+(q.height-de)/2,pe=Math.max(0,Math.min(se-1,Math.round((T-ee)/ae))),He=Math.max(0,Math.min(ie-1,Math.round((X-ce)/ae)));return{x:pe,y:He,width:se,height:ie}},U=()=>{H(!0),Q.current!==null&&window.clearTimeout(Q.current),Q.current=window.setTimeout(()=>H(!1),2200)},R=T=>{if(P==="none"||T.button!==0)return;if(r!=="takeover"){U();return}let X=B(T.clientX,T.clientY);X&&(T.currentTarget.setPointerCapture(T.pointerId),_.current=T.pointerId,i({type:"touch-down",pointerId:T.pointerId,...X}))},j=T=>{if(r!=="takeover"||_.current!==T.pointerId)return;let X=performance.now();if(X-k.current<14)return;k.current=X;let Z=B(T.clientX,T.clientY);Z&&i({type:"touch-move",pointerId:T.pointerId,...Z})},Y=T=>{if(_.current!==T.pointerId)return;if(_.current=null,T.currentTarget.hasPointerCapture(T.pointerId))try{T.currentTarget.releasePointerCapture(T.pointerId)}catch{}if(r!=="takeover")return;let X=B(T.clientX,T.clientY);X&&i({type:"touch-up",pointerId:T.pointerId,...X})};return M.default.createElement("div",{ref:E,className:`dshgb-screen-stage ${r==="takeover"?"takeover":""}`,style:{cursor:P==="none"?"default":r==="takeover"?"pointer":"default",userSelect:P==="none"?"auto":"none",touchAction:P==="none"?"auto":"none"},onPointerDown:R,onPointerMove:j,onPointerUp:Y,onPointerCancel:Y,onWheel:T=>{if(P==="none"||r!=="takeover")return;let X=B(T.clientX,T.clientY);X&&(T.preventDefault(),i({type:"scroll",...X,deltaX:Math.max(-1,Math.min(1,-T.deltaX/120)),deltaY:Math.max(-1,Math.min(1,-T.deltaY/120))}))}},M.default.createElement("canvas",{ref:v,style:{display:P==="h264"?"block":"none",width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),P==="snapshot"&&s&&M.default.createElement("img",{src:s,alt:"\u624B\u673A\u5C4F\u5E55",draggable:!1,style:{width:"100%",height:"100%",objectFit:"contain",pointerEvents:"none"}}),P==="none"&&M.default.createElement("div",{style:{display:"flex",flexDirection:"column",alignItems:"center",textAlign:"center",gap:12,padding:"24px 20px",width:"100%",maxWidth:300,color:"var(--dsw-alias-label-secondary, #4f5562)"}},M.default.createElement("div",{style:{color:"var(--dsw-alias-label-tertiary, #61666b)"}},M.default.createElement(Bn,{size:28})),c==="authorized"||l&&c==="connecting"?M.default.createElement(M.default.Fragment,null,M.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},"\u6B63\u5728\u5EFA\u7ACB\u624B\u673A\u753B\u9762\u6D41\u2026"),M.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},"\u7B49\u5F85\u89C6\u9891\u9996\u5E27")):M.default.createElement(M.default.Fragment,null,M.default.createElement("div",{style:{display:"flex",flexDirection:"column",gap:4}},M.default.createElement("div",{style:{fontSize:13.5,fontWeight:500,color:"var(--dsw-alias-label-primary, #0f1115)"}},c==="needs-pairing"?"\u8F93\u5165\u914D\u5BF9\u7801\u5B8C\u6210\u6388\u6743":c==="revoked"?"\u624B\u673A\u7AEF\u5DF2\u64A4\u9500\u6388\u6743":c==="plugin-missing"?"\u672A\u68C0\u6D4B\u5230\u624B\u673A\u7AEF\u6865\u63A5":c==="error"?"\u8FDE\u63A5\u672A\u80FD\u5EFA\u7ACB":"\u8FDE\u63A5\u624B\u673A dsh-Go"),M.default.createElement("div",{style:{fontSize:12,color:c==="error"||c==="revoked"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-tertiary, #61666b)"}},d||(c==="needs-pairing"?"\u8F93\u5165\u624B\u673A dsh-Go \u4E2D\u663E\u793A\u7684 8 \u4F4D\u4E00\u6B21\u6027\u914D\u5BF9\u7801":"\u9009\u62E9\u5C40\u57DF\u7F51\u8BBE\u5907\uFF0C\u6216\u8F93\u5165\u914D\u5BF9\u7801 / ip:3089"))),g.length>0&&M.default.createElement("div",{style:{display:"flex",flexWrap:"wrap",justifyContent:"center",gap:6}},g.map(T=>M.default.createElement("button",{key:T.bridgeInstanceId,type:"button",className:"dshgb-chip",disabled:b,onClick:()=>void w(T)},M.default.createElement("span",null,T.name),M.default.createElement("span",{style:{color:"var(--dsw-alias-label-tertiary, #61666b)",fontSize:11}},T.lanIp)))),M.default.createElement("form",{style:{display:"flex",gap:6,width:"100%"},onSubmit:T=>{T.preventDefault();let X=G.trim();!X||b||f(X).then(()=>O(""))}},M.default.createElement("input",{className:"dshgb-input",placeholder:"\u914D\u5BF9\u7801 / dshbridge:// / ip:3089",value:G,onChange:T=>O(T.target.value)}),M.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:b||!G.trim()},"\u8FDE\u63A5")))),P!=="none"&&M.default.createElement("div",{className:"dshgb-tech-pill"},Mn(a,P,m,h,t)),z&&r==="view-only"&&P!=="none"&&M.default.createElement("div",{className:"dshgb-stage-overlay",style:{left:"50%",right:"auto",transform:"translateX(-50%)",width:"max-content",maxWidth:"calc(100% - 24px)",padding:"5px 10px"}},M.default.createElement("span",{style:{color:"var(--dsw-alias-label-secondary, #4f5562)"}},"\u5F53\u524D\u4E3A\u4EC5\u67E5\u770B\u6A21\u5F0F"),o&&M.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:24,padding:"0 9px",fontSize:11.5},onClick:T=>{T.stopPropagation(),H(!1),o()}},"\u7ACB\u5373\u63A5\u7BA1")))}var K=Ae("react"),Vt="/dsh-go-bridge/api",Un="/dsh-go-bridge/ws";async function $t(n){let e=await fetch(`${Vt}${n}`,{cache:"no-store"}),r=await e.json().catch(()=>({}));if(!e.ok)throw new Error(r?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${e.status})`);return r}async function re(n,e={}){let r=await fetch(`${Vt}${n}`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(e)}),i=await r.json().catch(()=>({}));if(!r.ok)throw new Error(i?.error?.message||`\u8BF7\u6C42\u5931\u8D25 (${r.status})`);return i}var te=null,Me=!1,oe=null,Le=null,_e=0,at=new Set,lt=new Set,dt=new Set;function Be(){for(let n of at)n()}function ne(n){te=n,Be()}function Kt(){if(typeof window>"u"||_e<=0||oe&&(oe.readyState===WebSocket.OPEN||oe.readyState===WebSocket.CONNECTING))return;let n=location.protocol==="https:"?"wss:":"ws:",e=new WebSocket(`${n}//${location.host}${Un}`);e.binaryType="arraybuffer",oe=e,e.onopen=()=>{Me=!0,Be()},e.onmessage=r=>{if(r.data instanceof ArrayBuffer){for(let i of lt)i(r.data);return}if(typeof r.data=="string")try{let i=JSON.parse(r.data);if(i.type==="state"&&i.state)te=i.state,Be();else if(i.type==="control-rejected"&&i.message)for(let o of dt)o(i.message)}catch{}},e.onclose=()=>{oe===e&&(oe=null),Me=!1,Be(),_e>0&&Le===null&&(Le=window.setTimeout(()=>{Le=null,Kt()},1500))},e.onerror=()=>{e.close()}}function Hn(){return _e+=1,_e===1&&($t("/state").then(n=>{te=n,Be()}).catch(()=>{}),Kt()),()=>{_e=Math.max(0,_e-1),_e===0&&(Le!==null&&(window.clearTimeout(Le),Le=null),oe?.close(),oe=null,Me=!1)}}function Gn(n){return lt.add(n),()=>{lt.delete(n)}}function Ze(n={}){let[e,r]=(0,K.useState)(te),[i,o]=(0,K.useState)(Me),{onControlRejected:t}=n;(0,K.useEffect)(()=>{let u=()=>{r(te),o(Me)};at.add(u),u();let y=Hn();return()=>{at.delete(u),y()}},[]),(0,K.useEffect)(()=>{if(t)return dt.add(t),()=>{dt.delete(t)}},[t]);let a=(0,K.useCallback)(async()=>{let u=await $t("/state");return ne(u),u},[]),h=(0,K.useCallback)(async()=>{let u=await re("/refresh-devices");return u.state&&ne(u.state),u.state??null},[]),c=(0,K.useCallback)(u=>{oe&&oe.readyState===WebSocket.OPEN&&oe.send(JSON.stringify({type:"control",command:u}))},[]),l=(0,K.useCallback)(async u=>{te&&ne({...te,controlMode:u,handoffAlert:u==="takeover"?null:te.handoffAlert}),oe&&oe.readyState===WebSocket.OPEN?oe.send(JSON.stringify({type:"set-control-mode",mode:u})):await re("/control-mode",{mode:u})},[]),d=(0,K.useCallback)(async u=>{let y=await re("/tool-scope",{scope:u});y.state?ne(y.state):te&&ne({...te,toolScope:u})},[]),g=(0,K.useCallback)(async u=>{let y=await re("/quality-mode",{mode:u});y.streamState&&te&&ne({...te,streamState:y.streamState})},[]),b=(0,K.useCallback)(async u=>{await re("/display",{displayId:u}),te&&ne({...te,activeDisplayId:u})},[]),f=(0,K.useCallback)(async(u,y)=>{let _=await re("/connect",{serial:u,...y!==void 0?{bridgePort:y}:{}});return ne(_),_},[]),w=(0,K.useCallback)(async(u,y,_)=>{let k=await re("/connect-direct",{host:u,...y!==void 0?{port:y}:{},..._?{code:_}:{}});return ne(k),k},[]),E=(0,K.useCallback)(async(u,y)=>{let _=u.trim(),k=te;if(/^\d{8}$/.test(_)&&(k?.activeSerial||k?.activeHost)){let L=await re("/pair",{code:_});return ne(L),L}let D=await re("/quick-connect",{input:_,...y?{serial:y}:{}});return ne(D),D},[]),v=(0,K.useCallback)(async(u={})=>{let y=await re("/unpair",{revokeOnPhone:u.revokeOnPhone??!0,...u.bridgeInstanceId?{bridgeInstanceId:u.bridgeInstanceId}:{}});return ne(y),y},[]);return{state:e,wsConnected:i,registerFrameHandler:Gn,refreshState:a,refreshDevices:h,sendControl:c,switchControlMode:l,setToolScope:d,setQualityMode:g,setActiveDisplay:b,connectSerial:f,connectDirect:w,quickConnect:E,unpair:v}}var Rn=[{id:"auto",label:"\u81EA\u52A8"},{id:"ultra",label:"\u8D85\u6E05"},{id:"balanced",label:"\u5747\u8861"},{id:"low-bandwidth",label:"\u7701\u6D41"},{id:"snapshot",label:"\u9759\u6001\u5E27"}];function Fn({size:n=15}){return p.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},p.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),p.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function zn({size:n=12}){return p.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.5",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},p.default.createElement("path",{d:"M4 6L8 10L12 6"}))}function Wn({size:n=14}){return p.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},p.default.createElement("path",{d:"M5.5 2.5L12.5 8.2L9.1 9.1L10.9 12.9L9.4 13.6L7.6 9.8L5.5 12V2.5Z"}))}function me(){return p.default.createElement("svg",{width:"13",height:"13",viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.7",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},p.default.createElement("path",{d:"M3.5 8.2L6.6 11.3L12.5 5"}))}function Qt(n){let[e,r]=(0,p.useState)(null),i=(0,p.useRef)(null),o=(0,p.useCallback)(S=>{r(S),i.current!==null&&window.clearTimeout(i.current),i.current=window.setTimeout(()=>r(null),3200)},[]),{state:t,registerFrameHandler:a,refreshDevices:h,sendControl:c,switchControlMode:l,setToolScope:d,setQualityMode:g,setActiveDisplay:b,connectSerial:f,connectDirect:w,quickConnect:E}=Ze({onControlRejected:o}),[v,u]=(0,p.useState)(!1),[y,_]=(0,p.useState)(!1),[k,D]=(0,p.useState)(""),[L,P]=(0,p.useState)(!1),[A,s]=(0,p.useState)(""),[x,m]=(0,p.useState)(!1),W=(0,p.useRef)(null),z=(0,p.useRef)(null),H=(0,p.useRef)(null);(0,p.useEffect)(()=>(xe(),()=>{i.current!==null&&window.clearTimeout(i.current)}),[]);let G=t?.controlMode??"view-only",O=t?.toolScope??"phone-only",Q=t?.streamState?.mode??"auto",N=t?.activeDisplayId??0;(0,p.useEffect)(()=>{let S=F=>{F.ctrlKey&&F.shiftKey&&F.key.toLowerCase()==="t"?(F.preventDefault(),l(G==="takeover"?"view-only":"takeover").catch(J=>{o(J instanceof Error?J.message:String(J))})):F.key==="Escape"&&(u(!1),P(!1))};return window.addEventListener("keydown",S),()=>window.removeEventListener("keydown",S)},[G,l,o]),(0,p.useEffect)(()=>{if(!v)return;let S=F=>{let V=F.target;z.current?.contains(V)||H.current?.contains(V)||u(!1)};return document.addEventListener("mousedown",S),()=>document.removeEventListener("mousedown",S)},[v]);let I=(0,p.useCallback)(async S=>{m(!0);try{await S()}catch(F){o(F instanceof Error?F.message:String(F))}finally{m(!1)}},[o]),B=t?.health?.deviceName||"\u624B\u673A\u5C4F\u5E55",U=t?.displays??[],R=t?.devices??[],j=t?.lanPhones??[],Y=R.length>1||R.length+j.length>1;return p.default.createElement("div",{ref:W,className:"dshgb-panel"},p.default.createElement("div",{className:"dshgb-topbar"},p.default.createElement("button",{ref:H,type:"button",className:"dshgb-ghost-btn","aria-haspopup":"menu","aria-expanded":v,onClick:()=>u(S=>!S),style:{minWidth:0,maxWidth:"70%"}},p.default.createElement(Fn,{size:15}),p.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis"}},B),p.default.createElement(zn,{size:12})),p.default.createElement("button",{type:"button",className:`dshgb-ghost-btn ${G==="takeover"?"active":""}`,title:"\u5FEB\u6377\u952E Ctrl+Shift+T",onClick:()=>{l(G==="takeover"?"view-only":"takeover").catch(F=>{o(F instanceof Error?F.message:String(F))})}},p.default.createElement(Wn,{size:14}),p.default.createElement("span",null,G==="takeover"?"\u63A5\u7BA1\u4E2D":"\u63A5\u7BA1"))),v&&p.default.createElement("div",{ref:z,className:"dshgb-popover",role:"menu"},p.default.createElement("div",{className:"dshgb-menu-section"},"\u63A7\u5236\u6A21\u5F0F"),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{l("view-only"),u(!1)}},p.default.createElement("span",null,"\u4EC5\u67E5\u770B"),G==="view-only"&&p.default.createElement(me,null)),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{l("takeover"),u(!1)}},p.default.createElement("span",null,"\u63A5\u7BA1\u64CD\u4F5C ",p.default.createElement("span",{className:"dshgb-menu-hint"},"(Ctrl+Shift+T)")),G==="takeover"&&p.default.createElement(me,null)),p.default.createElement("div",{className:"dshgb-menu-divider"}),p.default.createElement("div",{className:"dshgb-menu-section"},"\u534F\u4F5C\u8303\u56F4"),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{I(()=>d("phone-only")),u(!1)}},p.default.createElement("span",null,"\u4EC5\u63A7\u5236\u624B\u673A"),O==="phone-only"&&p.default.createElement(me,null)),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>{I(()=>d("collaborate")),u(!1)}},p.default.createElement("span",null,"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)"),O==="collaborate"&&p.default.createElement(me,null)),p.default.createElement("div",{className:"dshgb-menu-divider"}),p.default.createElement("div",{className:"dshgb-menu-section"},"\u753B\u9762\u8D28\u91CF"),Rn.map(S=>p.default.createElement("button",{key:S.id,type:"button",className:"dshgb-menu-item",onClick:()=>{I(()=>g(S.id)),u(!1)}},p.default.createElement("span",null,S.label),Q===S.id&&p.default.createElement(me,null))),U.length>1&&p.default.createElement(p.default.Fragment,null,p.default.createElement("div",{className:"dshgb-menu-divider"}),p.default.createElement("div",{className:"dshgb-menu-section"},"\u5C4F\u5E55\u5207\u6362"),U.map(S=>p.default.createElement("button",{key:S.id,type:"button",className:"dshgb-menu-item",onClick:()=>{I(()=>b(S.id)),u(!1)}},p.default.createElement("span",null,S.id===0?"\u4E3B\u5C4F":S.isDshBackground?"\u540E\u53F0\u865A\u62DF\u5C4F":S.name),N===S.id&&p.default.createElement(me,null)))),Y&&p.default.createElement(p.default.Fragment,null,p.default.createElement("div",{className:"dshgb-menu-divider"}),p.default.createElement("div",{className:"dshgb-menu-section"},"\u8BBE\u5907\u5207\u6362"),R.map(S=>p.default.createElement("button",{key:S.serial,type:"button",className:"dshgb-menu-item",disabled:S.state!=="device",onClick:()=>{I(async()=>{await f(S.serial)}),u(!1)}},p.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},S.model||S.serial),t?.activeSerial===S.serial?p.default.createElement(me,null):p.default.createElement("span",{className:"dshgb-menu-hint"},S.transport.toUpperCase()))),j.map(S=>p.default.createElement("button",{key:S.bridgeInstanceId,type:"button",className:"dshgb-menu-item",onClick:()=>{I(async()=>{await w(S.lanIp,S.bridgePort)}),u(!1)}},p.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},S.name),t?.activeHost===S.lanIp?p.default.createElement(me,null):p.default.createElement("span",{className:"dshgb-menu-hint"},S.lanIp)))),p.default.createElement("div",{className:"dshgb-menu-divider"}),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",onClick:()=>_(S=>!S)},p.default.createElement("span",null,"\u914D\u5BF9\u65B0\u8BBE\u5907"),p.default.createElement("span",{className:"dshgb-menu-hint"},y?"\u6536\u8D77":"\u5C55\u5F00")),y&&p.default.createElement("form",{style:{display:"flex",gap:6,padding:"4px 6px 6px"},onSubmit:S=>{S.preventDefault();let F=k.trim();!F||x||I(async()=>{await E(F,t?.activeSerial||void 0),D(""),_(!1),u(!1)})}},p.default.createElement("input",{className:"dshgb-input",style:{height:28,fontSize:12},placeholder:"\u914D\u5BF9\u7801 / dshbridge:// / ip:3089",value:k,onChange:S=>D(S.target.value)}),p.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",style:{height:28,padding:"0 9px",fontSize:12},disabled:x||!k.trim()},"\u8FDE\u63A5")),p.default.createElement("button",{type:"button",className:"dshgb-menu-item",disabled:x,onClick:()=>{I(async()=>{await h()}),u(!1)}},p.default.createElement("span",null,"\u5237\u65B0\u8FDE\u63A5"))),p.default.createElement("div",{className:"dshgb-stage-wrap"},p.default.createElement(qt,{registerFrameHandler:a,controlMode:G,onSendControl:c,onRequestTakeover:()=>{l("takeover")},activeDisplayId:N,activeTransport:t?.activeTransport??null,rttMs:t?.streamState?.lastRttMs??null,phase:t?.phase??"idle",hasConnection:!!(t?.activeSerial||t?.activeHost),errorMessage:t?.errorMessage??null,lanPhones:j,busy:x,onQuickConnect:S=>I(async()=>{await E(S,t?.activeSerial||void 0)}),onConnectLanPhone:S=>I(async()=>{await w(S.lanIp,S.bridgePort)})}),t?.handoffAlert&&p.default.createElement("div",{className:"dshgb-stage-overlay"},p.default.createElement("span",{style:{overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}},"\u624B\u673A AI \u8BF7\u6C42\u4EBA\u5DE5\u63A5\u7BA1",t.handoffAlert.reason?` \xB7 ${t.handoffAlert.reason}`:""),p.default.createElement("button",{type:"button",className:"dshgb-btn-primary",style:{height:26,padding:"0 10px",fontSize:12},onClick:()=>void l("takeover")},"\u7ACB\u5373\u63A5\u7BA1")),!t?.handoffAlert&&e&&p.default.createElement("div",{className:"dshgb-stage-overlay",style:{justifyContent:"center",color:"var(--dsw-alias-label-secondary, #4f5562)"}},p.default.createElement("span",null,e))),p.default.createElement("div",{className:"dshgb-bottombar"},L&&G==="takeover"&&p.default.createElement("form",{className:"dshgb-ime-popover",onSubmit:S=>{S.preventDefault(),A&&(c({type:"clipboard-set",text:A,paste:!0}),s(""),P(!1),o("\u5DF2\u53D1\u9001\u6587\u672C\u5230\u624B\u673A\u5F53\u524D\u7126\u70B9"))}},p.default.createElement("input",{autoFocus:!0,className:"dshgb-input",style:{height:28,fontSize:12},placeholder:"\u8F93\u5165\u6587\u672C\u5E76\u7C98\u8D34\u5230\u624B\u673A\u2026",value:A,onChange:S=>s(S.target.value)}),p.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",style:{height:28,padding:"0 10px",fontSize:12},disabled:!A},"\u53D1\u9001")),G==="view-only"?p.default.createElement("span",{className:"dshgb-bottom-hint"},"\u4EC5\u67E5\u770B\u6A21\u5F0F\uFF0C\u6309 Ctrl+Shift+T \u6216\u70B9\u51FB\u53F3\u4E0A\u89D2\u968F\u65F6\u63A5\u7BA1\u64CD\u4F5C"):p.default.createElement(p.default.Fragment,null,p.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>c({type:"key",keyCode:4})},"\u8FD4\u56DE"),p.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>c({type:"key",keyCode:3})},"\u4E3B\u9875"),p.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>c({type:"key",keyCode:187})},"\u591A\u4EFB\u52A1"),p.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>P(S=>!S)},"\u6587\u672C\u8F93\u5165"),p.default.createElement("button",{type:"button",className:"dshgb-bottom-btn",onClick:()=>{P(!1),l("view-only")}},"\u9000\u51FA\u63A5\u7BA1"))))}var C=ve(Ae("react"),1);var On={"shizuku-h264":"Shizuku H.264 \u786C\u4EF6\u6D41 (\u514D ADB)","shizuku-snapshot":"Shizuku \u9759\u5E27\u8F6E\u8BE2","adb-scrcpy":"USB / ADB scrcpy \u5B9E\u65F6\u6D41","adb-snapshot":"ADB \u9759\u5E27\u515C\u5E95"},Jt={idle:"\u672A\u8FDE\u63A5",connecting:"\u8FDE\u63A5\u4E2D","plugin-missing":"\u672A\u68C0\u6D4B\u5230\u624B\u673A\u7AEF\u63D2\u4EF6","needs-pairing":"\u7B49\u5F85\u8F93\u5165\u4E00\u6B21\u6027\u914D\u5BF9\u7801",authorized:"\u5DF2\u6388\u6743\u5728\u7EBF",revoked:"\u6388\u6743\u5DF2\u64A4\u9500",error:"\u8FDE\u63A5\u5F02\u5E38"};function Xn(n){return n==="rish-ready"?"rish \u5DF2\u5C31\u7EEA\uFF08\u652F\u6301\u786C\u4EF6 H.264 \u63A8\u6D41\uFF09":n==="detected-no-rish"?"\u5DF2\u68C0\u6D4B\u5230 Shizuku\uFF08\u672A\u914D rish\uFF0C\u4F7F\u7528\u539F\u751F Shizuku \u5DE5\u5177\u515C\u5E95\uFF09":n==="unavailable"?"\u672A\u8FD0\u884C":"\u7B49\u5F85\u624B\u673A\u7AEF\u4E0A\u62A5"}function Zt(){let{state:n,refreshDevices:e,setToolScope:r,connectDirect:i,quickConnect:o,unpair:t}=Ze(),[a,h]=(0,C.useState)(""),[c,l]=(0,C.useState)(!1),[d,g]=(0,C.useState)(""),[b,f]=(0,C.useState)(""),[w,E]=(0,C.useState)(""),[v,u]=(0,C.useState)(!1),[y,_]=(0,C.useState)(null);(0,C.useEffect)(()=>{xe()},[]);let k=async s=>{u(!0),_(null);try{await s()}catch(x){_({kind:"error",text:x instanceof Error?x.message:String(x)})}finally{u(!1)}},D=n?.toolScope??"phone-only",L=n?.health?.selfCheck,P=n?.pairedDevices??[],A=n?.lanPhones??[];return C.default.createElement("div",{className:"dshgb-settings"},y&&C.default.createElement("div",{className:"dshgb-row-card",style:{padding:"8px 12px",color:y.kind==="error"?"var(--dsw-alias-state-error-primary, #ec1313)":"var(--dsw-alias-label-primary, #0f1115)"}},C.default.createElement("span",null,y.text)),C.default.createElement("section",{className:"dshgb-settings-section"},C.default.createElement("h3",{className:"dshgb-settings-title"},"\u8FDE\u63A5\u4E0E\u4E00\u6B21\u6027\u914D\u5BF9"),C.default.createElement("p",{className:"dshgb-settings-desc"},"\u652F\u6301\u5C40\u57DF\u7F51\u6216\u8DE8\u7F51\u76F4\u63A5\u8FDE\u63A5\u624B\u673A :3089 \u7AEF\u53E3\uFF0C\u8F93\u5165\u4E00\u6B21\u6027\u914D\u5BF9\u7801\u540E\u5C06\u81EA\u52A8\u8BB0\u4F4F\u8BBE\u5907\u5E76\u9759\u9ED8\u91CD\u8FDE\u3002"),C.default.createElement("form",{style:{display:"flex",gap:8},onSubmit:s=>{s.preventDefault();let x=a.trim();!x||v||k(async()=>{let m=await o(x,n?.activeSerial||void 0);h(""),_({kind:"info",text:m.phase==="authorized"?"\u914D\u5BF9\u6388\u6743\u6210\u529F\uFF0C\u5DF2\u4FDD\u5B58\u6301\u4E45\u4EE4\u724C":`\u5F53\u524D\u72B6\u6001\uFF1A${Jt[m.phase]??m.phase}`})})}},C.default.createElement("input",{className:"dshgb-input",placeholder:"8 \u4F4D\u914D\u5BF9\u7801 / dshbridge:// \u53E3\u4EE4 / ip:3089 \u76F4\u8FDE",value:a,onChange:s=>h(s.target.value)}),C.default.createElement("button",{type:"submit",className:"dshgb-btn-primary",disabled:v||!a.trim()},"\u8FDE\u63A5 / \u914D\u5BF9")),A.length>0&&C.default.createElement("div",{style:{display:"flex",flexWrap:"wrap",alignItems:"center",gap:6}},C.default.createElement("span",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},"\u5C40\u57DF\u7F51\u53D1\u73B0\uFF1A"),A.map(s=>C.default.createElement("button",{key:s.bridgeInstanceId,type:"button",className:"dshgb-chip",disabled:v,onClick:()=>void k(async()=>{await i(s.lanIp,s.bridgePort),_({kind:"info",text:`\u5DF2\u8FDE\u63A5 ${s.name} (${s.lanIp}:${s.bridgePort})`})})},C.default.createElement("span",null,s.name),C.default.createElement("span",{style:{color:"var(--dsw-alias-label-tertiary, #61666b)",fontSize:11}},s.lanIp,":",s.bridgePort)))),C.default.createElement("div",null,C.default.createElement("button",{type:"button",className:"dshgb-ghost-btn",style:{padding:"0 6px",fontSize:12},onClick:()=>l(s=>!s)},c?"\u6536\u8D77":"\u5C55\u5F00"," \u9AD8\u7EA7\uFF1A\u9996\u6B21\u65E0\u7EBF ADB \u914D\u5BF9 / USB \u8F6C\u65E0\u7EBF"),c&&C.default.createElement("div",{style:{marginTop:8,padding:12,borderRadius:"var(--dsw-radius-md, 12px)",background:"var(--dsw-alias-bg-layer-1, #f9fafb)",border:"1px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1))",display:"flex",flexDirection:"column",gap:8}},C.default.createElement("div",{style:{display:"flex",gap:8}},C.default.createElement("input",{className:"dshgb-input",placeholder:"\u914D\u5BF9 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:37123)",value:d,onChange:s=>g(s.target.value)}),C.default.createElement("input",{className:"dshgb-input",style:{maxWidth:120},placeholder:"6 \u4F4D\u914D\u5BF9\u7801",value:b,onChange:s=>f(s.target.value)})),C.default.createElement("div",{style:{display:"flex",gap:8,flexWrap:"wrap"}},C.default.createElement("input",{className:"dshgb-input",style:{flex:"1 1 200px"},placeholder:"\u53EF\u9009\uFF1A\u8FDE\u63A5 IP:\u7AEF\u53E3 (\u5982 192.168.1.8:40123)",value:w,onChange:s=>E(s.target.value)}),C.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:v||!d.trim()||!b.trim(),onClick:()=>void k(async()=>{let s=await re("/wireless-pair",{pairAddress:d.trim(),pairingCode:b.trim(),connectAddress:w.trim()||void 0});s.state&&ne(s.state),_({kind:"info",text:"\u65E0\u7EBF ADB \u914D\u5BF9\u5B8C\u6210"})})},"\u6267\u884C\u65E0\u7EBF\u914D\u5BF9"),C.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:v||!n?.activeSerial,onClick:()=>void k(async()=>{let s=await re("/usb-to-wireless",{serial:n?.activeSerial||void 0});s.state&&ne(s.state),_({kind:"info",text:`\u5DF2\u5F00\u542F\u65E0\u7EBF ADB: ${s.endpoint||"5555"}`})})},"USB \u8F6C\u65E0\u7EBF (5555)"))))),C.default.createElement("section",{className:"dshgb-settings-section"},C.default.createElement("h3",{className:"dshgb-settings-title"},"Shizuku \u901A\u9053\u4E0E\u81EA\u68C0"),C.default.createElement("div",{className:"dshgb-row-card",style:{alignItems:"flex-start",flexDirection:"column",gap:6}},C.default.createElement("div",{style:{display:"flex",justifyContent:"space-between",width:"100%",gap:8,flexWrap:"wrap"}},C.default.createElement("span",{style:{fontWeight:500}},"\u5F53\u524D\u4F20\u8F93\u901A\u9053\uFF1A",n?.activeTransport?On[n.activeTransport]:"\u672A\u63A8\u6D41"),C.default.createElement("span",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},"\u8FDE\u63A5\u72B6\u6001\uFF1A",Jt[n?.phase??"idle"]??n?.phase)),C.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-secondary, #4f5562)"}},"Shizuku\uFF1A",Xn(L?.shizukuStatus),L?.lanIps?.length?` \xB7 LAN ${L.lanIps[0]}`:"",L?.vpnIps?.length?` \xB7 VPN ${L.vpnIps[0]}`:""),C.default.createElement("div",{style:{display:"flex",gap:8,marginTop:4}},C.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:v,onClick:()=>void k(async()=>{await e(),_({kind:"info",text:"\u5DF2\u5237\u65B0\u8BBE\u5907\u4E0E Shizuku \u81EA\u68C0\u72B6\u6001"})})},"\u5237\u65B0\u81EA\u68C0"),n?.phase==="authorized"&&!L?.adbTcpListening&&C.default.createElement("button",{type:"button",className:"dshgb-btn-outline",disabled:v,onClick:()=>void k(async()=>{let s=await re("/shizuku-tcpip",{port:5555});_({kind:"info",text:s.message||"\u5DF2\u89E6\u53D1 Shizuku \u5F00\u542F\u65E0\u7EBF 5555"})})},"Shizuku \u5F00\u542F\u65E0\u7EBF 5555")))),C.default.createElement("section",{className:"dshgb-settings-section"},C.default.createElement("h3",{className:"dshgb-settings-title"},"DSH Go \u6A21\u5F0F\u534F\u4F5C\u8303\u56F4"),C.default.createElement("p",{className:"dshgb-settings-desc"},"\u51B3\u5B9A\u300CDSH Go\u300D\u6A21\u5F0F\u4F1A\u8BDD\u4E2D\u6302\u8F7D\u7684\u5DE5\u5177\u8303\u56F4\uFF1B\u5728\u666E\u901A\u6807\u51C6\u6A21\u5F0F\u4E0B\u4E0D\u4F1A\u52A0\u8F7D\u4EFB\u4F55\u624B\u673A\u5DE5\u5177\u3002"),C.default.createElement("div",{className:"dshgb-segmented",role:"radiogroup","aria-label":"DSH Go \u534F\u4F5C\u8303\u56F4"},C.default.createElement("button",{type:"button",role:"radio","aria-checked":D==="phone-only",className:`dshgb-segmented-btn ${D==="phone-only"?"active":""}`,disabled:v,onClick:()=>void k(async()=>{await r("phone-only"),_({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u4EC5\u63A7\u5236\u624B\u673A\u300D"})})},"\u4EC5\u63A7\u5236\u624B\u673A"),C.default.createElement("button",{type:"button",role:"radio","aria-checked":D==="collaborate",className:`dshgb-segmented-btn ${D==="collaborate"?"active":""}`,disabled:v,onClick:()=>void k(async()=>{await r("collaborate"),_({kind:"info",text:"\u5DF2\u5207\u6362\u4E3A\u300C\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)\u300D"})})},"\u8DE8\u7AEF\u534F\u4F5C (\u542B PC \u5DE5\u5177)")),C.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},D==="phone-only"?`\u4EC5\u6302\u8F7D\u624B\u673A dshgo__* \u5DE5\u5177\u4E0E\u770B\u5C4F\u64CD\u63A7\u80FD\u529B\uFF08\u5F53\u524D\u5DF2\u540C\u6B65 ${n?.syncedTools?.length??0} \u4E2A\u624B\u673A\u5DE5\u5177\uFF09\u3002`:`\u5728\u624B\u673A dshgo__* \u5DE5\u5177\u57FA\u7840\u4E0A\uFF0C\u540C\u65F6\u6302\u8F7D PC \u6587\u4EF6\u3001\u641C\u7D22\u3001\u7EC8\u7AEF\u4E0E\u8054\u7F51\u5DE5\u5177\uFF08\u5F53\u524D\u5DF2\u540C\u6B65 ${n?.syncedTools?.length??0} \u4E2A\u624B\u673A\u5DE5\u5177\uFF09\u3002`)),C.default.createElement("section",{className:"dshgb-settings-section"},C.default.createElement("h3",{className:"dshgb-settings-title"},"\u5DF2\u6388\u6743\u8BBE\u5907\u7BA1\u7406"),n?.phase==="authorized"&&n.health&&C.default.createElement("div",{className:"dshgb-row-card"},C.default.createElement("div",{style:{minWidth:0}},C.default.createElement("div",{style:{fontWeight:500}},n.health.deviceName,"\uFF08\u5F53\u524D\u5DF2\u8FDE\u63A5\uFF09"),C.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},n.activeHost?`\u76F4\u8FDE ${n.activeHost}:${n.activeBridgePort??n.health.bridgePort}`:n.activeSerial||"ADB \u96A7\u9053")),C.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:v,onClick:()=>void k(async()=>{await t({revokeOnPhone:!0}),_({kind:"info",text:"\u5DF2\u89E3\u9664\u5F53\u524D\u8BBE\u5907\u6388\u6743\u5E76\u6E05\u9664\u672C\u5730\u4EE4\u724C"})})},"\u89E3\u9664\u6388\u6743")),P.length===0&&n?.phase!=="authorized"?C.default.createElement("p",{className:"dshgb-settings-desc"},"\u6682\u65E0\u5DF2\u4FDD\u5B58\u7684\u914D\u5BF9\u8BBE\u5907\u8BB0\u5F55\u3002"):P.map(s=>n?.health?.bridgeInstanceId===s.bridgeInstanceId&&n?.phase==="authorized"?null:C.default.createElement("div",{key:s.bridgeInstanceId,className:"dshgb-row-card"},C.default.createElement("div",{style:{minWidth:0}},C.default.createElement("div",{style:{fontWeight:500}},s.deviceName),C.default.createElement("div",{style:{fontSize:12,color:"var(--dsw-alias-label-tertiary, #61666b)"}},s.lastHost?`${s.lastHost}:${s.lastBridgePort??3089}`:s.lastSerial||s.bridgeInstanceId)),C.default.createElement("button",{type:"button",className:"dshgb-btn-danger",disabled:v,onClick:()=>void k(async()=>{await t({revokeOnPhone:!0,bridgeInstanceId:s.bridgeInstanceId}),_({kind:"info",text:`\u5DF2\u79FB\u9664\u8BBE\u5907 ${s.deviceName} \u7684\u6388\u6743\u8BB0\u5F55`})})},"\u89E3\u9664\u6388\u6743")))))}var en="dsh-go-bridge",et="dsh-go-bridge",pt="dsh-go-bridge",tt="dsh-go-phone",jn="dsh-go";function tn({size:n=15}){return ue.default.createElement("svg",{width:n,height:n,viewBox:"0 0 16 16",fill:"none",stroke:"currentColor",strokeWidth:"1.35",strokeLinecap:"round",strokeLinejoin:"round","aria-hidden":"true"},ue.default.createElement("rect",{x:"4.25",y:"1.75",width:"7.5",height:"12.5",rx:"1.75"}),ue.default.createElement("line",{x1:"7",y1:"12",x2:"9",y2:"12"}))}function Yn({size:n=22}){return ue.default.createElement(tn,{size:n})}function qn(){return ue.default.createElement(Qt,{layout:"sidebar"})}function Vn(){return ue.default.createElement("span",{style:{display:"inline-flex",alignItems:"center",gap:5}},ue.default.createElement(tn,{size:14}),ue.default.createElement("span",null,"\u624B\u673A\u5C4F\u5E55"))}function Ue(n,e){return n?.list?.getSnapshot?.().byId?.[e]?.projectionValues?.agentPreset===jn}function $n(n,e){if(e)return n;let r=n.groups.filter(o=>o.id!==tt).map(o=>o.models.some(a=>a.provider===tt)?{...o,models:o.models.filter(a=>a.provider!==tt)}:o).filter(o=>o.models.length>0||n.groups.some(t=>t.id===o.id&&t.models.length===0)),i=n.routable===null?null:n.current!==null&&r.some(o=>o.id===n.current.provider&&o.models.some(t=>t.id===n.current.model));return{...n,groups:r,routable:i}}var ct=new WeakSet,ut=new WeakSet;function ft(n){let e=[],r=(i,o)=>{if(!i||typeof i.directoryFor!="function"||ct.has(i))return;ct.add(i);let t=i.directoryFor.bind(i),a=new Set,h=(l,d)=>{if(!d||!d.store||ut.has(d))return d;ut.add(d);let g=d.store.getSnapshot.bind(d.store),b=d.store.subscribe.bind(d.store),f=Object.prototype.hasOwnProperty.call(d,"load"),w=typeof d.load=="function"?d.load.bind(d):void 0,E=new Set,v,u,y,_=()=>{let s=g(),x=Ue(o,l);return y!==void 0&&v===s&&u===x||(v=s,u=x,y=$n(s,x)),y},k=()=>{if(!o.list?.getSnapshot?.().byId?.[l]?.blank||Ue(o,l))return;let x=g();if(x.current?.provider!==tt)return;let W=_().groups.find(G=>G.models.length>0),z=W?.models[0];if(!W||!z||typeof d.select!="function")return;let H=`${l}:${x.current.provider}/${x.current.model}`;a.has(H)||(a.add(H),d.select({provider:W.id,model:z.id}).catch(()=>{}))};d.store.getSnapshot=_,d.store.subscribe=s=>{E.add(s);let x=b(s);return()=>{E.delete(s),x()}},w&&(d.load=async()=>(await w(),_()));let D=Ue(o,l),L=typeof o.list?.subscribe=="function"?o.list.subscribe(()=>{let s=Ue(o,l);if(s!==D)if(D=s,k(),typeof d.syncInputs=="function"&&!d.disposed)d.syncInputs();else for(let x of E)x()}):()=>{},P=Object.prototype.hasOwnProperty.call(d,"dispose"),A=typeof d.dispose=="function"?d.dispose.bind(d):void 0;return A&&(d.dispose=()=>{L(),A()}),e.push(()=>{L(),d.store.getSnapshot=g,d.store.subscribe=b,w&&(f?d.load=w:delete d.load),A&&(P?d.dispose=A:delete d.dispose),ut.delete(d),typeof d.syncInputs=="function"&&!d.disposed&&d.syncInputs()}),d},c=i.live?.directories?.values;if(c&&typeof c[Symbol.iterator]=="function")for(let l of c)l&&typeof l.sessionId=="string"&&(h(l.sessionId,l),typeof l.syncInputs=="function"&&!l.disposed&&l.syncInputs());i.directoryFor=l=>{let d=t(l);return h(l,d)},e.push(()=>{i.directoryFor=t,ct.delete(i)})};if(typeof n.inject=="function")n.inject(["modelDirectories","sessions"],i=>{i.modelDirectories&&i.sessions&&r(i.modelDirectories,i.sessions)});else{let i=n.get?.("modelDirectories")??n.modelDirectories,o=n.get?.("sessions")??n.sessions;i&&o&&r(i,o)}return()=>{for(let i of e)try{i()}catch{}e.length=0}}function Kn(n){let e=[],r=new Set,i=(o,t)=>{let a=()=>n.get?.("uiSession")??n.uiSession,h=()=>{let d=a()?.adapter?.current?.getSnapshot?.()?.key;if(d)return d;let g=t.list?.getSnapshot?.().byId??{};return Object.values(g).find(b=>b&&(b.retainedBy?.mainView??0)>0)?.id},c=()=>{let d=h();if(!d||!Ue(t,d)||r.has(d)||o.mounted&&o.mounted.getSnapshot()!==d)return;if((o.tabsIn?.(d)??[]).some(f=>f.kind===pt)&&(o.isExpanded?o.isExpanded():!0)){r.add(d);return}if(typeof o.openTab=="function")try{o.openTab(pt),r.add(d)}catch{}};typeof t.list?.subscribe=="function"&&e.push(t.list.subscribe(c));let l=a()?.adapter?.current;l&&typeof l.subscribe=="function"&&e.push(l.subscribe(c)),o.mounted&&typeof o.mounted.subscribe=="function"&&e.push(o.mounted.subscribe(c)),c()};if(typeof n.inject=="function")n.inject(["sidebarRight","sessions"],o=>{o.sidebarRight&&o.sessions&&i(o.sidebarRight,o.sessions)});else{let o=n.get?.("sidebarRight")??n.sidebarRight,t=n.get?.("sessions")??n.sessions;o&&t&&i(o,t)}return()=>{for(let o of e)try{o()}catch{}e.length=0}}function nn(n){xe();let e=[],r=t=>{typeof t=="function"&&e.push(t)},i=t=>{typeof t.register=="function"&&r(t.register({id:et,kind:pt,multiple:!1,title:()=>"\u624B\u673A\u5C4F\u5E55",keepMounted:!0,guide:[{id:"open",order:40,title:()=>"\u624B\u673A\u5C4F\u5E55",description:()=>"\u5B9E\u65F6\u67E5\u770B\u4E0E\u63A5\u7BA1 Android \u624B\u673A\u5C4F\u5E55",icon:Yn}]}))},o=t=>{if(typeof t.inject!="function")return;let a=(h,c,l)=>{typeof t.register=="function"?r(t.inject(h,()=>t.register({name:h,...c},l))):r(t.inject(h,{...c,render:()=>ue.default.createElement(l,null)}))};a("sidebar.right.pane.tab",{key:et},qn),a("sidebar.right.pane.tab.title",{key:et},Vn),a("settings.plugins.tab",{id:et,order:60,label:()=>"DSH Go"},Zt)};typeof n.inject=="function"?(n.inject(["sidebarRightTabs"],t=>{t.sidebarRightTabs&&i(t.sidebarRightTabs)}),n.inject(["slots"],t=>{t.slots&&o(t.slots)})):(n.sidebarRightTabs&&i(n.sidebarRightTabs),n.slots&&o(n.slots)),r(ft(n)),r(Kn(n)),n.effect?.(()=>()=>{for(let t of e)try{t()}catch{}e.length=0},"dsh-go-bridge: web client")}var Qn={name:en,apply:nn,installDshGoModelFilter:ft};return cn(Jn);})();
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
