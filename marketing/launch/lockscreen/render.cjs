const {chromium}=require('playwright');const fs=require('fs');const path=require('path');const {execSync}=require('child_process');
(async()=>{const b=await chromium.launch();fs.mkdirSync(__dirname+'/out',{recursive:true});
 const mode=process.argv[2]||'still';
 for(const f of ['post','story']){const H=f==='story'?1920:1350;
  const pg=await b.newPage({viewport:{width:1080,height:H},deviceScaleFactor:mode==='still'?2:1});
  await pg.goto('file://'+__dirname+'/lockscreen.html?f='+f+'&t=99');await pg.waitForSelector('body[data-ready]');await pg.waitForTimeout(400);
  if(mode==='still'){await pg.screenshot({path:`${__dirname}/out/lockscreen-${f}.png`});continue;}
  const dir=`${__dirname}/out/frames-${f}`;fs.rmSync(dir,{recursive:true,force:true});fs.mkdirSync(dir);
  const fps=30,dur=3.4;for(let i=0;i<fps*dur;i++){await pg.evaluate(t=>draw(t),i/fps);await pg.screenshot({path:`${dir}/${String(i).padStart(4,'0')}.png`});}
 }
 await b.close();})();
