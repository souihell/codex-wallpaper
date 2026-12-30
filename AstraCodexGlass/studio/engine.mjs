import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const base=path.dirname(fileURLToPath(import.meta.url)),root=path.dirname(base),join=path.join;
const config=join(root,'config.json'),db=join(root,'studio.json'),media=join(root,'media'),cache=join(root,'studio-cache');
const read=(f,def)=>{try{return JSON.parse(fs.readFileSync(f,'utf8').replace(/^\uFEFF/,''))}catch(e){if(def!==undefined)return def;throw e}};
function save(f,v){const tmp=f+'.'+randomUUID()+'.tmp';fs.writeFileSync(tmp,JSON.stringify(v,null,2));fs.renameSync(tmp,f)}
const prefs=Object.assign({files:[],folders:[],fav:[],queue:[],interval:300,auto:false,shuffle:false,mode:'clock',scene:{},slots:{},history:[]},read(db,{}));
let cfg=read(config),items=[],byId=new Map(),changed=false,chosen='',notice='';
const sha=s=>createHash('sha256').update(s).digest('hex'),idOf=f=>sha(path.resolve(f).toLowerCase()).slice(0,20);
const url=f=>pathToFileURL(f).href,video=f=>/\.(webm|mp4|mov|mkv)$/i.test(f),ok=f=>/\.(mp4|webm|jpe?g|webp|png|mov|mkv)$/i.test(f);
const entries=dir=>{try{return fs.readdirSync(dir,{withFileTypes:true})}catch{return []}};
function list(dir,depth=0,result=[]){if(depth>4||result.length>=3000)return result;for(const e of entries(dir)){if(result.length>=3000)break;const f=join(dir,e.name);if(e.isSymbolicLink())continue;if(e.isDirectory())list(f,depth+1,result);else if(e.isFile()&&ok(f))result.push(f)}return result}
function add(f,group,label='',options={}){
 if(!f||!fs.existsSync(f))return;
 const id=idOf(f);if(byId.has(id))return id;
 const resolved=options.scene&&fs.existsSync(prefs.scene[id]||'')?prefs.scene[id]:f;
 const file=resolved===f&&options.scene?'':resolved;
 let cover=options.cover&&fs.existsSync(options.cover)?url(options.cover):'';
 if(options.origin&&fs.existsSync(join(base,options.origin+'.jpg')))cover=url(join(base,options.origin+'.jpg'));
 const entry={id,group,label:label||path.parse(f).name,src:file?url(file):cover,cover,video:video(file),size:fs.statSync(resolved).size,format:file?path.extname(file).slice(1).toUpperCase():'PKG',scene:!!options.scene,ready:!!file,origin:options.origin||'',f,file};
 items.push(entry);byId.set(id,entry);return id
}
function workshop(dir,group){
 for(const e of entries(dir)){
 if(!e.isDirectory()||e.isSymbolicLink())continue;
 try{
 const folder=join(dir,e.name),p=read(join(folder,'project.json'),{}),label=String(p.title||e.name),type=String(p.type||'').toLowerCase();
 const cover=join(folder,path.basename(p.preview||'preview.jpg'));
 const file=join(folder,path.basename(p.file||''));
 if(type==='scene'&&fs.existsSync(join(folder,'scene.pkg')))add(join(folder,'scene.pkg'),group,label,{scene:true,cover});
 else if(ok(file)&&fs.existsSync(file))add(file,group,label,{cover});
 else if(type==='web'){const movies=list(folder).filter(video).sort((a,b)=>fs.statSync(b).size-fs.statSync(a).size);for(const [i,m] of movies.entries())add(m,group,label+(i?' · '+path.parse(m).name:''),{cover:i?'':cover})}
 }catch{}
 }}
function scan(){
 items=[];byId.clear();
 add(join(media,'day.mp4'),'original','白龙王 · 昼',{origin:'day'});
 add(join(media,'night.mp4'),'original','黑龙王 · 夜',{origin:'night'});
 for(const f of prefs.files)if(ok(f))add(f,'local');
 for(const dir of prefs.folders)for(const f of list(dir))add(f,'local');
 for(const lib of ['E:/SteamLibrary','D:/SteamLibrary','C:/Program Files (x86)/Steam']){
 const apps=join(lib,'steamapps');
 workshop(join(apps,'common/wallpaper_engine/projects/myprojects'),'local');
 workshop(join(apps,'workshop/content/431960'),'steam');
 workshop(join(apps,'common/wallpaper_engine/projects/defaultprojects'),'builtin')}
 for(const slot of ['day','night']){
 const asset=cfg[slot+'Asset'];
 if(!asset){prefs.slots[slot]={id:items.find(x=>x.origin===slot)?.id,asset:''};continue}
 if(!/^(day|night)-[a-f0-9]{32}\.(png|jpe?g|webp|mp4|webm)$/i.test(asset))continue;
 if(prefs.slots[slot]?.asset!==asset||!byId.has(prefs.slots[slot]?.id)){
 const id=add(join(media,asset),'local',cfg[slot+'Label']||'已应用');prefs.slots[slot]={id,asset}
 }
 }
}
function prepare(o){
 if(!o)throw Error('找不到素材，请重新扫描壁纸库。');
 if(o.scene&&!o.file)return extract(o);
 if(!o.file||!fs.existsSync(o.file))throw Error('找不到原文件，请重新导入。');
 if(/\.(mov|mkv)$/i.test(o.file)){
 const dest=join(cache,o.id+'-'+Math.trunc(fs.statSync(o.file).mtimeMs)+'.mp4');
 if(!fs.existsSync(dest)){
 fs.mkdirSync(cache,{recursive:true});
 const ff=read(join(base,'paths.json')).ffmpeg;
 try{execFileSync(ff,['-nostdin','-v','error','-i',o.file,'-map','0:v:0','-an','-c:v','copy','-movflags','+faststart','-y',dest+'.tmp.mp4'],{windowsHide:true,timeout:120000});fs.renameSync(dest+'.tmp.mp4',dest)}catch{throw Error('无法无损封装此视频，请改用 H.264 MP4 或 WebM。')}
 }
 o.file=dest;o.src=url(dest);o.format='MP4'
 }
 return o
}
async function extract(o){
 const mod=await import(pathToFileURL(join(process.env.USERPROFILE,'.gemini/config/plugins/agy-wallpaper-prism/src/engine/pkg-scene.mjs')).href);
 const opts={cacheDir:cache,hasPreview:false};
 const data=mod.extractSceneVideoPayload(o.f,opts)||mod.extractSceneImagePayload(o.f,opts);
 if(!data?.absPath||!ok(data.absPath)||!fs.existsSync(data.absPath))throw Error('该场景没有可提取的独立图像或视频。');
 prefs.scene[o.id]=data.absPath;save(db,prefs);scan();return byId.get(o.id)
}
function digest(f){
 const fd=fs.openSync(f,'r'),hash=createHash('sha256'),buf=Buffer.alloc(1048576);
 try{let n;while((n=fs.readSync(fd,buf))>0)hash.update(buf.subarray(0,n));return hash.digest('hex')}finally{fs.closeSync(fd)}
}
async function apply(id,slot){
 if(!['day','night','intro'].includes(slot))throw Error('未知主题');
 const o=await prepare(byId.get(id));
 if(fs.statSync(o.file).size>512*1024*1024)throw Error('单个壁纸文件最大 512 MB。');
 const ext=path.extname(o.file).toLowerCase();
 const asset=o.origin===slot?'':slot+'-'+digest(o.file).slice(0,32)+ext;
 if(asset&&!fs.existsSync(join(media,asset))){
 const temp=join(media,randomUUID()+'.tmp');fs.copyFileSync(o.file,temp);fs.renameSync(temp,join(media,asset))
 }
 cfg=read(config);
 const old=cfg[slot+'Asset'];
 cfg[slot+'Asset']=asset;cfg[slot+'Label']=asset?o.label:'';
 if(slot==='intro'){cfg.opening=true}else{cfg.theme=slot;cfg.enabled=true;cfg.advance=!!(prefs.auto&&prefs.mode==='end'&&o.video&&prefs.queue.length>1)}
 save(config,cfg);
 if(old&&old!==asset&&prefs.managed?.includes(old)&&/^(day|night)-[a-f0-9]{32}\.(mp4|webm|png|webp|jpe?g)$/.test(old)){
 const safe=join(media,old);if(!items.some(x=>x.f===safe)&&!fs.lstatSync(media).isSymbolicLink())try{fs.unlinkSync(safe)}catch{}
 }
 prefs.managed=[...new Set([...(prefs.managed||[]),asset].filter(Boolean))].slice(-32);
 prefs.slots[slot]={id,asset};prefs.history=[id,...prefs.history.filter(x=>x!==id)].slice(0,40);
 prefs.next=Date.now()+prefs.interval*1000;chosen=id;changed=true;
}
const clamp=(v,min,max)=>Math.max(min,Math.min(max,Number(v)||0));
function patch(style,scope){
 const raw=cfg;
 const slot=cfg.theme;
 const key=scope==='wall'?'wall_'+(cfg[slot+'Asset']||slot):scope==='theme'?slot:'';
 if(key){raw.looks??={};cfg={}}

 const ranges={sideBottom:[0,1],mainBottom:[0,1],divider:[0,1],hoverAlpha:[0,1],fadeWidth:[0,80],surfaceAlpha:[0,1],sidebarAlpha:[0,1],glassBlurPx:[0,16],dayBrightness:[.4,1.6],videoOpacity:[0,1],focalX:[0,100],focalY:[0,100],speed:[.25,2],saturation:[0,2],nightBrightness:[.4,1.6],introSeconds:[0,12]};
 for(const k in ranges)if(k in style)cfg[k]=clamp(style[k],...ranges[k]);
 for(const k of ['fullWindow','intro','pauseBlur','syncSide','sidebarHover'])if(typeof style[k]==='boolean')cfg[k]=style[k];
 if(['gallery','soft','minimal','whisper'].includes(style.dayFeatherStyle))cfg.dayFeatherStyle=style.dayFeatherStyle;
 if(['cover','contain','fill'].includes(style.fit))cfg.fit=style.fit;
 if(style.regions){cfg.regions={};for(const k of ['sidebar','main','user','assistant','code','editor','header','card','menu','dialog','tools','input']){
 const v=style.regions[k];if(v)cfg.regions[k]={alpha:clamp(v.alpha,0,1),blur:clamp(v.blur,0,24),sat:clamp(v.sat,0,2),shadow:clamp(v.shadow,0,1),radius:clamp(v.radius,0,30),brightness:clamp(v.brightness??1,.4,1.6),contrast:clamp(v.contrast??1,.4,1.6),border:clamp(v.border??0,0,1),tint:/^#[0-9a-f]{6}$/i.test(v.tint)?v.tint:""}
 }}
 if(key){raw.looks[key]=cfg;cfg=raw}
 save(config,cfg)
}
const entryFile=join(root,'entry.json');
const defaultEntry={size:16,opacity:78,hover:100,drag:false,remember:true,autoHide:false,enabled:true,tray:false,shape:'prism',tone:'auto',actions:{left:'open',right:'menu',middle:'freeze',double:'next',up:'prev',down:'next'}};
const defaultRules={battery:false,schedule:false,day:'07:00',night:'19:00',compact:false,settings:false};
let entryPrefs={...defaultEntry,...read(entryFile,{})};
const gestures=['open','menu','prev','next','random','favorite','theme','freeze','toggle','preset','star','none'];
function saveEntry(a){
 const e=a.value;
 if(!e||!e.actions||!Object.keys(defaultEntry.actions).some(k=>e.actions[k]==='open'))throw Error('至少为一种鼠标操作保留「打开工作台」。');
 if(!e.enabled&&!e.tray)throw Error('隐藏悬浮入口前，请先开启托盘图标。');
 const out={...defaultEntry,actions:{}};
 for(const k of Object.keys(defaultEntry.actions)){if(!gestures.includes(e.actions[k]))throw Error('操作无效');out.actions[k]=e.actions[k]}
 for(const k of ['drag','remember','autoHide','enabled','tray'])out[k]=!!e[k];
 out.size=Math.round(clamp(e.size,12,64));out.opacity=Math.round(clamp(e.opacity,5,100));out.hover=Math.round(clamp(e.hover,10,100));
 out.shape=['prism','star','photo'].includes(e.shape)?e.shape:'prism';out.tone=['auto','dark','light'].includes(e.tone)?e.tone:'auto';
 if(a.resetPosition||!out.remember){const f=join(root,'entry-position.json');if(fs.existsSync(f))fs.unlinkSync(f)}
 save(entryFile,out);entryPrefs=out;
}
async function main(a){
 const beforeTheme=cfg.enabled?cfg.theme:'restore';
 scan();
 let {cmd,id}=a;
 if(cmd==='pick'||cmd==='folder'){
 for(const f of a.paths||[]){
 if(!path.isAbsolute(f)||!fs.existsSync(f))continue;
 if(cmd==='folder'&&fs.statSync(f).isDirectory()){if(!prefs.folders.includes(f))prefs.folders.push(f)}
 else if(ok(f)&&fs.statSync(f).isFile()){if(!byId.has(idOf(f))&&!prefs.files.includes(f))prefs.files.unshift(f);chosen=idOf(f)}
 }scan();changed=true;
 }
 if(cmd==='forget'){prefs.files=prefs.files.filter(f=>idOf(f)!==id);scan();changed=true}
 if(cmd==='unfolder'){prefs.folders=prefs.folders.filter(f=>idOf(f)!==id);scan();changed=true}
 if(cmd==='prepare'){await prepare(byId.get(id));chosen=id}
 if(cmd==='entry')saveEntry(a);
 if(cmd==='style')patch(a.style,a.scope);
 if(cmd==='inherit'){
  const key=a.scope==='wall'?'wall_'+(cfg[cfg.theme+'Asset']||cfg.theme):cfg.theme;
  if(cfg.looks)delete cfg.looks[key];save(config,cfg)
 }
 if(cmd==='rules'){
  const r={...defaultRules,...a.rules};
  if(![r.day,r.night].every(t=>/^([01]\d|2[0-3]):[0-5]\d$/.test(t))||r.day===r.night)throw Error('请设定不同的有效时间');
  cfg.rules=r;if(!r.battery)cfg.batteryFreeze=false;save(config,cfg)
 }
 if(cmd==='condition'){
  if(['day','night'].includes(a.mode))cfg.theme=a.mode;
  cfg.batteryFreeze=!!a.pause;save(config,cfg);scan()
 }
 if(cmd==='quick'){
  const op=a.action,current=prefs.slots[cfg.theme]?.id;
  if(op==='freeze'){cfg.freeze=!cfg.freeze;cfg.enabled=true;save(config,cfg)}
  else if(op==='toggle'){cfg.enabled=!cfg.enabled;save(config,cfg)}
  else if(op==='theme'){cfg.theme=cfg.theme==='day'?'night':'day';save(config,cfg);chosen=prefs.slots[cfg.theme]?.id}
  else if(op==='star'&&current){const idx=prefs.fav.indexOf(current);if(idx<0)prefs.fav.push(current);else prefs.fav.splice(idx,1);changed=true}
  else if(op==='preset'){
   const list=[[.08,0,0,1],[.04,.1,0,1],[.24,.38,2,.94],[.12,.24,1,1],[.55,.6,6,.8]];
   cfg.preset=((cfg.preset??0)+1)%5;
   const [surfaceAlpha,sidebarAlpha,glassBlurPx,videoOpacity]=list[cfg.preset];Object.assign(cfg,{surfaceAlpha,sidebarAlpha,glassBlurPx,videoOpacity});save(config,cfg)
  }else if(['next','prev','random','favorite'].includes(op)){
   let pool=(op==='favorite'?prefs.fav:prefs.queue.length?prefs.queue:items.filter(o=>o.ready).map(o=>o.id)).filter(k=>byId.has(k));
   if(!pool.length)throw Error('当前列表为空，请先添加壁纸。');
   let idx=pool.indexOf(current);
   const other=pool.filter(k=>k!==current);
   if(op==='random'||op==='favorite')id=other.length?other[Math.floor(Math.random()*other.length)]:pool[0];
   else id=pool[idx<0?(op==='prev'?pool.length-1:0):(idx+(op==='prev'?-1:1)+pool.length)%pool.length];
   await apply(id,cfg.theme);
  }
 }
 if(cmd==='apply')await apply(id,a.slot);
 if(cmd==='opening'){
 if(!byId.get(id)?.video)throw Error('请选择视频作为开场。');
 await apply(id,'intro')
 }
 if(cmd==='introToggle'){cfg.opening=!!a.enabled&&!!cfg.introAsset;save(config,cfg)}
 if(cmd==='toggle'){cfg.enabled=!cfg.enabled;save(config,cfg)}
 if(cmd==='restore'){
 for(const slot of ['day','night']){cfg[slot+'Asset']='';cfg[slot+'Label']=''}cfg.enabled=true;cfg.opening=false;cfg.advance=false;prefs.auto=false;save(config,cfg);scan();chosen=prefs.slots[cfg.theme].id;changed=true
 }
 if(cmd==='fav'||cmd==='queue'){const arr=prefs[cmd];if(arr.includes(id))arr.splice(arr.indexOf(id),1);else if(byId.has(id))arr.push(id);changed=true}
 if(cmd==='order'){prefs.queue=[...new Set(a.ids.filter(i=>byId.has(i)))];changed=true}
 if(cmd==='play'){prefs.mode=a.mode==='end'?'end':'clock';prefs.auto=!!a.auto;prefs.shuffle=!!a.shuffle;prefs.interval=clamp(a.interval,10,86400);prefs.next=Date.now()+prefs.interval*1000;changed=true}
 if(cmd==='next'||cmd==='tick'||cmd==='ended'){
 const pool=prefs.queue.filter(i=>byId.has(i));
 if(!pool.length)throw Error('请先将壁纸加入轮播。');
 const current=prefs.slots[cfg.theme]?.id,rest=pool.filter(i=>i!==current);
 const pick=prefs.shuffle&&rest.length?rest[Math.floor(Math.random()*rest.length)]:pool[(pool.indexOf(current)+1)%pool.length];
 if(cmd==='next'||(prefs.auto&&cfg.enabled&&(cmd==='ended'?cfg.advance&&a.key===(cfg[cfg.theme+'Asset']||cfg.theme):!cfg.advance&&Date.now()>=prefs.next)))await apply(pick,cfg.theme)
 else if(cmd==='tick')prefs.next=Date.now()+prefs.interval*1000
 }
 if(!prefs.queue.length)prefs.auto=false;
 if(['play','queue','order'].includes(cmd)){
 cfg.advance=!!(prefs.auto&&prefs.mode==='end'&&prefs.queue.length>1&&byId.get(prefs.slots[cfg.theme]?.id)?.video);
 save(config,cfg)
 }
 if(changed)save(db,prefs);
 const mode=cfg.enabled?cfg.theme:'restore';
 const sync=join(root,'sync_codex_theme.ps1');
 if(mode!==beforeTheme&&['day','night','restore'].includes(mode)&&fs.existsSync(sync)){
 try{execFileSync(join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe'),['-NoProfile','-File',sync,'-Mode',mode],{windowsHide:true,timeout:12000})}catch{notice='已更新壁纸，标题栏主题未同步。'}
 }
 const {files,folders,scene,managed,...state}=prefs;
 const theme=cfg.theme==='night'?'night':'day';
 const custom=cfg[theme+'Asset'];
 const primary=join(media,theme+'.mp4');
 const wallPath=(!a.pending && typeof custom==='string' && /^(day|night)-[a-f0-9]{32}\.(png|webp|jpe?g|mp4|webm)$/.test(custom)&&fs.existsSync(join(media,custom)))?join(media,custom):primary;
 const wall={src:url(wallPath),video:video(wallPath),theme};
 return {entryPrefs,defaultEntry,defaultRules,wall,items:items.map(({f,file,...o})=>({...o,removable:files.includes(f)})),folders:folders.map(f=>({label:path.basename(f),id:idOf(f)})),cfg,state,chosen,notice}
}
try{const a=JSON.parse(fs.readFileSync(0,'utf8').replace(/^\uFEFF/,''));process.stdout.write(JSON.stringify(await main(a)))}catch(e){process.stdout.write(JSON.stringify({error:String(e.message).slice(0,250)}))}


