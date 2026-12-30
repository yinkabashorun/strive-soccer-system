const { chromium } = require('playwright');const {spawn}=require('child_process');
(async()=>{const T=+process.argv[2]||70.5, start=+(process.argv[3]||0), out=process.argv[4]||'video.mp4';
const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:960},deviceScaleFactor:2});
await p.goto('file://'+__dirname+'/vsl.html'+(process.env.Q||''));await p.waitForTimeout(800);
const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate','30','-i','-','-c:v','libx264','-pix_fmt','yuv420p','-crf','18','-preset','medium',out],{stdio:['pipe','inherit','inherit']});
const WP=require('./warp.json');const inv=t=>{for(let i=1;i<WP.length;i++){const[a0,b0]=WP[i-1],[a1,b1]=WP[i];if(t<=b1)return a0+(t-b0)*(a1-a0)/(b1-b0);}return WP[WP.length-1][0];};
const N=Math.round((T-start)*30);
for(let i=0;i<N;i++){const t=start+i/30;await p.evaluate(t=>window.render(t),inv(t));await p.evaluate(()=>Promise.all([...document.images].filter(i=>i.offsetParent!==null||true).map(i=>i.complete?1:new Promise(r=>{i.onload=i.onerror=r}))));const buf=await p.screenshot({type:'jpeg',quality:92});ff.stdin.write(buf);}
ff.stdin.end();ff.on('close',()=>b.close());})();
