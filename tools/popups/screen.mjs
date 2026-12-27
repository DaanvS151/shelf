// Draws openings of the pop-ups with the app's own code: its scissors, its three.js stage, camera, light and shadows.
import createGL from 'gl';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import fs from 'node:fs';
const W=384,H=726; // what a phone of 384 × 832 leaves the page
const Canvas=createCanvas(1,1).constructor;
globalThis.HTMLCanvasElement=Canvas;globalThis.HTMLImageElement=class{};
globalThis.document={createElement:()=>createCanvas(300,150),hidden:false,documentElement:{}};
globalThis.window=globalThis;globalThis.self=globalThis;
globalThis.requestAnimationFrame=f=>setTimeout(()=>f(performance.now()),16);globalThis.cancelAnimationFrame=clearTimeout;
export function screen(ratio){
  const w=Math.round(W*ratio),h=Math.round(H*ratio);
  const gl=createGL(w,h,{antialias:true,alpha:true,preserveDrawingBuffer:true},{contextType:'webgl2'});
  if(!gl) throw new Error('no gl');
  const asData=s=>{const c=s.getContext('2d');return new Uint8Array(c.getImageData(0,0,s.width,s.height).data.buffer)};
  for(const k of ['texImage2D','texSubImage2D']){const was=gl[k].bind(gl);gl[k]=(...a)=>{const s=a.at(-1);
    if(s&&typeof s==='object'&&s.getContext){const d=asData(s);if(k==='texImage2D')return a.length===6?was(a[0],a[1],a[2],s.width,s.height,0,a[3],a[4],d):was(...a.slice(0,-1),d);return a.length===7?was(a[0],a[1],a[2],a[3],s.width,s.height,a[4],a[5],d):was(...a.slice(0,-1),d)}
    return was(...a)}}
  const canvas={width:w,height:h,style:{},addEventListener(){},removeEventListener(){},getContext:()=>gl,clientWidth:W,clientHeight:H,dataset:{}};
  return {gl,canvas,w,h,W,H,shot(){const p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);const c=createCanvas(w,h),x=c.getContext('2d'),im=x.createImageData(w,h);for(let y=0;y<h;y++)im.data.set(p.subarray((h-1-y)*w*4,(h-y)*w*4),y*w*4);for(let i=3;i<im.data.length;i+=4)im.data[i]=255;x.putImageData(im,0,0);return c}};
}
