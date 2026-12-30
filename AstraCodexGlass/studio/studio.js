'use strict';
const $=id=>document.getElementById(id),bridge=window.chrome.webview;
const frameCmd=op=>bridge.postMessage({cmd:'frame',op});
const header=document.querySelector('header');
let dragOrigin;
header.addEventListener('mousedown',e=>{
 if(e.button===0&&!e.target.closest('button'))dragOrigin={x:e.screenX,y:e.screenY}
});
document.addEventListener('mousemove',e=>{
 if(!(e.buttons&1))dragOrigin=null;
 if(dragOrigin&&Math.hypot(e.screenX-dragOrigin.x,e.screenY-dragOrigin.y)>3){dragOrigin=null;frameCmd('move')}
});
document.addEventListener('mouseup',()=>dragOrigin=null);
header.ondblclick=e=>{if(!e.target.closest('button'))frameCmd('max')};
for(const b of document.querySelectorAll('[data-window]'))b.onclick=()=>frameCmd(b.dataset.window);
for(const dir of ['n','s','w','e','nw','se','ne','sw']){
 const edge=document.createElement('div');edge.className='grip '+dir;edge.style.cursor=dir+'-resize';
 edge.onmousedown=e=>{if(e.button===0){e.preventDefault();frameCmd(dir)}};document.body.append(edge)
}
function syncWall(){
 const w=data.wall,c=look(data.cfg,'wall'),box=$('backdrop');
 if(!w)return;
 document.documentElement.dataset.theme=w.theme;
 let v=box.firstElementChild;
 if(!v||v.dataset.src!==w.src){
  v=document.createElement(w.video?'video':'img');
  v.dataset.src=w.src;
  if(w.video){v.muted=true;v.loop=true;v.playsInline=true;v.autoplay=true}
  const loaded=()=>{bridge.postMessage({cmd:'wall',value:w.theme+' '+(v.videoWidth||v.naturalWidth)+'x'+(v.videoHeight||v.naturalHeight)+' dpr='+devicePixelRatio});wallPlay()};
  v.addEventListener(w.video?'loadeddata':'load',loaded,{once:true});
  v.onerror=()=>{if(v.src!==w.src)return;bridge.postMessage({cmd:'wall',value:'decode error'})};
  box.replaceChildren(v);v.src=w.src
 }
 v.style.objectFit=c.fit||'cover';
 v.style.objectPosition=(c.focalX??(w.theme==='day'?8:60))+'% '+(c.focalY??50)+'%';
 v.style.filter='brightness('+(w.theme==='day'?c.dayBrightness??.94:c.nightBrightness??.88)+') saturate('+((c.saturation??1)*(w.theme==='day'?.90:.82))+') contrast(.94)';
 v.style.opacity=c.videoOpacity??1;
 if(w.video)v.playbackRate=c.speed||1;
 wallPlay()
}
let minimized=false;
function wallPlay(){
 const v=$('backdrop').querySelector('video');
 if(!v||!data)return;
 if(document.hidden||minimized||data.cfg.freeze||!data.cfg.enabled||(data.cfg.pauseBlur&&!document.hasFocus()))v.pause();else v.play().catch(()=>{})
}
document.addEventListener('visibilitychange',wallPlay);
window.addEventListener('focus',wallPlay);window.addEventListener('blur',wallPlay);
const paths={grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',glass:'M12 3 2 9l10 6 10-6zM2 14l10 6 10-6',play:'M6 4v16l14-8z',pause:'M7 4v16M17 4v16',list:'M3 5h18M3 11h11M3 17h8M16 14v8l6-4z',settings:'M3 6h6m4 0h8M3 18h11m4 0h3M9 3v6h4V3zM14 15v6h4v-6z',heart:'M20 5q-4-3-8 2Q8 2 4 5q-5 5 8 16Q25 10 20 5z',folder:'M2 6h8l2 2h10v12H2zM2 6V4h8l2 2',add:'M12 4v16M4 12h16',reload:'M20 11a8 8 0 1 0-2 7M20 4v7h-7',expand:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',eye:'M2 12q10-15 20 0-10 15-20 0zM15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0',sun:'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',moon:'M21 14A9 9 0 0 1 10 3 9 9 0 1 0 21 14z',up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',x:'M6 6l12 12M6 18 18 6'};
const icon=k=>k?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>':'';
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
const btn=(cmd,title='',i='',cls='',id='')=>'<button class="'+cls+'" data-a="'+cmd+'" data-id="'+esc(id)+'">'+icon(i)+title+'</button>';
const tabs={library:['壁纸库','grid'],glass:['玻璃外观','glass'],zones:['分区编辑','grid'],play:['播放轮播','list'],conditions:['条件','settings'],entry:['悬浮入口','glass'],system:['系统','settings']};
const groups={all:'全部',original:'原版',local:'本地',steam:'创意工坊',builtin:'引擎自带',fav:'收藏',recent:'最近使用'};
const areas={sidebar:'侧边栏',main:'聊天背景',header:'顶部栏',user:'用户气泡',assistant:'回复区',code:'代码块',card:'任务卡',input:'输入框',tools:'工具栏',editor:'编辑器',menu:'菜单',dialog:'弹窗'};
const presets={'原有玻璃':[.08,0,0,1],'清透':[.04,.1,0,1],'柔光':[.24,.38,2,.94],'浮岛':[.12,.24,1,1],'专注':[.55,.6,6,.8]};
let data,style,base,active,tab='library',filter='all',type='all',q='',area='sidebar',mock=false,request='',timer,dirty=false,infoTimer;
const send=(cmd,props={})=>{if(request)return toast('请等待当前操作完成');request=cmd;bridge.postMessage({cmd,...props});infoTimer=setTimeout(()=>toast('正在处理素材…',120000),800)};
function toast(msg,ms=2600){clearTimeout(timer);$('toast').textContent=msg;$('toast').classList.add('show');timer=setTimeout(()=>$('toast').classList.remove('show'),ms)}
const row=(txt,content)=>'<div class="line"><span>'+txt+'</span>'+content+'</div>';
const check=(name,label,val)=>row(label,'<input type="checkbox" data-k="'+name+'" '+(val?'checked':'')+'>');
const range=(key,label,val,min,max,step=1,unit='%',mult=100)=>row(label,'<input aria-label="'+label+'" type="range" data-k="'+key+'" data-m="'+mult+'" data-u="'+unit+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+(val*mult)+'"><output>'+Number((val*mult).toFixed(2))+unit+'</output>');
const pick=(name,value,opts)=>'<select data-k="'+name+'">'+Object.entries(opts).map(([k,v])=>'<option value="'+k+'" '+(value==k?'selected':'')+'>'+v+'</option>').join('')+'</select>';
const item=id=>data.items.find(o=>o.id===id),cur=()=>item(active),fav=id=>data.state.fav.includes(id),queued=id=>data.state.queue.includes(id);
const size=o=>(o.size/1048576).toFixed(1)+' MB';
const label=o=>o.scene?(o.ready?'场景 · '+o.format:'场景 · 待解析'):o.format;
function render(){
 $('status').textContent=data.pending?'待重开 Codex':data.watch?'守护运行中':'守护未开启';$('status').className=(!data.watch||data.pending)?'wait':'';
 $('toggle').innerHTML=icon(data.cfg.enabled?'pause':'play')+(data.cfg.enabled?'暂停':'启用');
 $('tabs').innerHTML=Object.entries(tabs).map(([k,v])=>btn('tab',v[0],v[1],tab===k?'on':'',k)).join('');
 $('top').innerHTML='<div class="row"><h1>'+tabs[tab][0]+'</h1>'+(tab==='library'?'<span class="count" id="count"></span><div class="spacer"></div>'+btn('list','','reload','icon')+btn('folder','文件夹','folder')+btn('pick','导入','add','primary'):'')+'</div>';
 if(tab==='library'){
 $('top').innerHTML+='<div class="filters"><input type="search" id="search" placeholder="搜索壁纸名称" value="'+esc(q)+'">'+pick('type',type,{all:'所有类型',movie:'视频',image:'图片',scene:'场景'})+'</div><div class="chips">'+Object.entries(groups).map(([k,v])=>btn('filter',v,'',filter===k?'on':'',k)).join('')+'</div>';
 $('body').innerHTML='<div id="grid"></div>';$('search').oninput=e=>{q=e.target.value;grid()};grid();
 }else if(tab==='glass'||tab==='zones')glass();else if(tab==='play')playback();else if(tab==='entry')entryPage();else if(tab==='conditions')conditions();else system();
 preview();details();paint();
}
function grid(){
 const rows=data.items.filter(o=>((filter==='all'||filter===o.group)||(filter==='fav'&&fav(o.id))||(filter==='recent'&&data.state.history.includes(o.id)))&&(!q||o.label.toLowerCase().includes(q.toLowerCase()))&&(type==='all'||(type==='scene'&&o.scene)||(type==='movie'&&o.video)||(type==='image'&&o.ready&&!o.video)));
 if(filter==='recent')rows.sort((a,b)=>data.state.history.indexOf(a.id)-data.state.history.indexOf(b.id));
 $('count').textContent=rows.length+' 项';
 $('grid').innerHTML=rows.map(o=>'<div role="button" tabindex="0" class="card '+(o.id===active?'selected':'')+'" data-a="select" data-id="'+o.id+'" title="'+esc(o.label)+'"><div class="frame">'+thumb(o)+'<span class="badge">'+label(o)+'</span>'+(o.id===data.state.slots[data.cfg.theme]?.id?'<span class="mark">当前</span>':'')+btn('fav','','heart','star '+(fav(o.id)?'liked':''),o.id)+'</div><div class="caption trim">'+esc(o.label)+'</div><div class="sub">'+groups[o.group]+'　·　'+size(o)+'</div></div>').join('')||'<div class="empty">这里还没有匹配的壁纸</div>';
}
function thumb(o){return o.cover||!o.video?'<img loading="lazy" alt="" src="'+esc(o.cover||o.src)+'">':'<video muted playsinline preload="auto" src="'+esc(o.src)+'#t=0.25"></video>'}
function preview(){
 const o=cur();if(!o)return;
 $('expand').innerHTML=icon('expand');$('eye').innerHTML=icon('eye');
 if($('media').dataset.src===o.src)return;
 $('media').dataset.src=o.src;$('media').replaceChildren();$('meta').textContent=o.ready?'加载中…':'场景封面';
 const v=document.createElement(o.video?'video':'img');v.id='frame';$('media').append(v);
 $('preview').style.display=o.video?'':'none';
 v.onerror=()=>{$('meta').textContent='当前格式无法预览';bridge.postMessage({cmd:'report',value:'preview error'})};
 const ready=()=>{$('meta').textContent=(o.ready?'':'封面 · ')+(v.videoWidth||v.naturalWidth)+' × '+(v.videoHeight||v.naturalHeight)+(o.video?'   /   '+Math.round(v.duration)+' s':'');bridge.postMessage({cmd:'report',value:'ready '+data.items.length+' '+$('meta').textContent+' dpr='+window.devicePixelRatio+' css='+innerWidth+'x'+innerHeight})};
 if(o.video){v.muted=true;v.loop=true;v.playsInline=true;v.autoplay=true;v.onloadedmetadata=ready;v.onplay=()=>$('preview').innerHTML=icon('pause');v.onpause=()=>$('preview').innerHTML=icon('play')}else v.onload=ready;
 v.src=o.src;
}
function details(){
 const o=cur();if(!o)return;
 $('info').innerHTML='<div class="row"><strong class="trim" title="'+esc(o.label)+'">'+esc(o.label)+'</strong><span class="spacer"></span>'+btn('fav','','heart','icon '+(fav(o.id)?'on':''),o.id)+'</div><p>'+label(o)+'　·　'+size(o)+'　·　'+groups[o.group]+'</p>'+
 (o.scene&&!o.ready?'<div class="row">'+btn('prepare','提取高清图像或视频','glass','primary',o.id)+'</div><p>封面仅供预览。提取后可应用独立媒体，不包含原引擎特效。</p>':/\.(mkv|mov)$/i.test(o.src)?'<div class="row">'+btn('prepare','无损封装为 MP4','play','primary',o.id)+'</div>':'<div class="row">'+btn('apply','设为白天','sun','primary','day')+btn('apply','设为夜间','moon','','night')+'</div>')+
 '<div class="row">'+(o.video?btn('opening','设为开场'):'' )+btn('queue',queued(o.id)?'移出轮播':'加入轮播',queued(o.id)?'x':'add','',o.id)+(o.removable?btn('forget','移出库','','',o.id):'')+'</div>'+
 (data.pending?'<div class="hint">自定义素材可先保存。当前窗口沿用旧壁纸服务。完全退出 Codex 后稍等几秒再打开，新版将接管。</div>':'');
 $('controls').innerHTML='<div class="set"><div class="row"><strong>画面调节</strong><div class="spacer"></div>'+btn('reset','撤销修改','','icon')+'</div>'+check('fullWindow','覆盖整个窗口',style.fullWindow)+range('sidebarAlpha','侧栏遮罩',style.regions.sidebar?.alpha??style.sidebarAlpha,0,100)+range('surfaceAlpha','聊天遮罩',style.regions.main?.alpha??style.surfaceAlpha,0,100)+range('glassBlurPx','壁纸柔焦',style.glassBlurPx,0,16,.2,'px',1)+range('videoOpacity','壁纸浓度',style.videoOpacity,0,100)+'<div class="row">'+btn('save','应用外观','','primary')+btn('restore','还原昼夜原片')+'</div><p id="dirty"></p></div>';
}
function region(){return style.regions[area]||(['sidebar','main'].includes(area)?{alpha:area==='main'?style.surfaceAlpha:style.sidebarAlpha,blur:0,sat:1,shadow:0,radius:0}:{alpha:.18,blur:8,sat:1,shadow:.1,radius:10})}

let entryDraft,ruleDraft,scope='global',resetPosition=false;
const gestures={left:'左键单击',right:'右键单击',middle:'中键单击',double:'左键双击',up:'滚轮向上',down:'滚轮向下'};
const actions={open:'打开工作台',menu:'快捷菜单',next:'下一张',prev:'上一张',random:'随机壁纸',favorite:'随机收藏',theme:'切换昼夜',freeze:'暂停 / 恢复播放',toggle:'显示 / 隐藏壁纸',preset:'切换玻璃预设',star:'收藏 / 取消收藏',none:'无操作'};
const scopes={global:'全局默认',theme:'当前昼夜模式',wall:'当前已应用的壁纸'};
const shapes={prism:'M2 7L6 2H14L18 7L10 17ZM2 7H18M6 2L7 7L10 17L13 7L14 2',star:'M10 1Q11 9 19 10Q11 11 10 19Q9 11 1 10Q9 9 10 1Z',photo:'M2 3H18V17H2ZM2 15L8 10L11 13L15 9L18 12M6 5a2 2 0 1 0 .01 0Z'};
function sampleEntry(){
 const v=entryDraft,tone=v.tone==='auto'?data.cfg.theme==='night'?'dark':'light':v.tone;
 $('sample').innerHTML='<div class="glyph '+tone+'" style="--s:'+v.size+'px;--o:'+(v.autoHide?.03:v.opacity/100)+';--h:'+v.hover/100+'"><svg viewBox="0 0 20 20"><path d="'+shapes[v.shape]+'"/></svg></div><div><strong>'+v.size+' px</strong><p>指针移入图标可预览悬停效果</p></div>';
}
function entryPage(){
 const v=entryDraft;
 $('body').innerHTML='<div class="block"><div class="row"><h2>入口外观</h2><div class="spacer"></div>'+btn('entryDefault','恢复默认')+btn('saveEntry','保存入口','','primary')+'</div><div id="sample"></div>'+
 row('图标',pick('e.shape',v.shape,{prism:'棱镜',star:'星芒',photo:'画框'}))+row('颜色',pick('e.tone',v.tone,{auto:'跟随昼夜',light:'浅色',dark:'深色'}))+
 range('e.size','图标大小',v.size,12,64,1,' px',1)+range('e.opacity','默认不透明度',v.opacity,5,100,1,'%',1)+range('e.hover','悬停不透明度',v.hover,10,100,1,'%',1)+
 check('e.enabled','在 Codex 前台显示',v.enabled)+check('e.drag','允许拖动调整位置',v.drag)+check('e.remember','记住拖动位置',v.remember)+check('e.autoHide','移开后淡出',v.autoHide)+check('e.tray','同时显示系统托盘图标',v.tray)+
 '<div class="actions">'+btn('entryPos',resetPosition?'保存后恢复位置':'重置到左下角')+'</div><p>关闭悬浮入口时须保留托盘入口。默认图标 16 px，点击区域 28 px。位置随窗口移动和缩放。</p></div>'+
 '<div class="block"><h2>鼠标操作</h2><p>至少保留一个直接打开工作台的操作。将双击设为无操作，即可免等待响应单击。</p>'+
 Object.entries(gestures).map(([k,label])=>row(label,pick('m.'+k,v.actions[k],actions))).join('')+'<div class="actions">'+btn('saveEntry','保存入口设置','','primary')+'</div><p>上一张和下一张优先使用轮播队列，队列为空时按已就绪的素材切换。滚轮仅在指针位于入口时响应。</p></div>';sampleEntry()
}
function conditions(){
 const v=ruleDraft;
 const time=(k)=>'<input type="time" data-k="c.'+k+'" value="'+esc(v[k])+'">';
 $('body').innerHTML='<div class="block"><h2>时间与电源</h2>'+check('c.schedule','按时间自动切换昼夜',v.schedule)+row('白天开始',time('day'))+row('夜间开始',time('night'))+check('c.battery','使用电池时定格，接通电源后恢复',v.battery)+
 '<p style="margin-top:14px">开启定时后，手动切换会在下次检查时回到计划时段。原有手动暂停状态会保留。</p></div>'+
 '<div class="block"><h2>窗口与场景</h2>'+check('c.compact','窄窗口自动居中构图',v.compact)+check('c.settings','在设置页面保留壁纸',v.settings)+
 '<p style="margin-top:14px">最小化时自动暂停。失焦暂停在「播放轮播」中设置，侧栏悬停在「分区编辑」中设置。</p><div class="actions">'+btn('rules','保存条件','','primary')+btn('defaultRules','还原默认')+'</div></div>';
}
function look(c,level){
 const key='wall_'+(c[c.theme+'Asset']||c.theme);
 return structuredClone({...defaults,focalX:c.theme==='night'?60:8,mainBottom:c.theme==='night'?.82:.78,sideBottom:0,divider:0,fadeWidth:0,hoverAlpha:.55,...c,...(level!=='global'?c.looks?.[c.theme]:{}),...(level==='wall'?c.looks?.[key]:{})})
}
function glass(){
 $('body').innerHTML='<div class="block"><h2>场景预设</h2><div class="group">'+Object.keys(presets).map(k=>btn('preset',k,'','',k)).join('')+'</div></div><div class="block"><h2>界面分区</h2><p>选择下方区域或点击预览中的区块，调节后点「应用外观」。</p><div class="group">'+Object.entries(areas).map(([k,v])=>btn('area',v,'',k===area?'on':'',k)).join('')+'</div><div id="zone"></div></div><div class="block"><h2>色彩</h2>'+range('dayBrightness','白天亮度',style.dayBrightness,40,160)+range('nightBrightness','夜间亮度',style.nightBrightness,40,160)+range('saturation','画面饱和度',style.saturation,0,200)+'</div>';
 const r=region();$('zone').innerHTML='<div class="actions">'+['清澈','柔雾','磨砂','浮光','实色'].map((x,i)=>btn('material',x,'','',i)).join('')+'</div>'+range('r.alpha','底色浓度',r.alpha,0,100)+range('r.blur','毛玻璃',r.blur,0,24,1,'px',1)+range('r.sat','饱和度',r.sat,0,200)+range('r.radius','圆角',r.radius,0,30,1,'px',1)+range('r.shadow','阴影',r.shadow,0,100)+'<div class="actions">'+btn('clear','恢复此区域')+btn('clearall','恢复全部区域')+btn('save','应用外观','','primary')+'</div>';
 const blocks=$('body').children;
 const zone=blocks[1];
 if(tab==='zones'){
  $('body').replaceChildren(zone);
  $('zone').innerHTML+=range('r.brightness','亮度',r.brightness??1,40,160)+range('r.contrast','对比度',r.contrast??1,40,160)+range('r.border','边框浓度',r.border??0,0,100)+row('自定义底色','<input type="color" data-k="r.tint" value="'+(r.tint|| (data.cfg.theme==='day'?'#ffffff':'#14161e'))+'">')+'<div class="actions">'+btn('copyZone','复制到其他区域')+pick('copyTo',area==='sidebar'?'main':'sidebar',areas)+btn('save','应用分区','','primary')+'</div>';
  const html='<div class="block"><h2>侧栏与聊天区</h2>'+check('syncSide','侧栏跟随聊天背景（消除遮罩色差）',style.syncSide)+
  '<p style="margin-top:10px">同步后，两区共用一层遮罩和渐变。取消同步即可取回独立设置。</p>'+
  range('mainBottom','聊天底部渐变',style.mainBottom,0,100)+range('sideBottom','侧栏底部渐变',style.sideBottom,0,100)+range('divider','交界线浓度',style.divider,0,100)+range('fadeWidth','交界柔化',style.fadeWidth,0,80,1,' px',1)+check('sidebarHover','侧栏悬停增强对比度',style.sidebarHover)+range('hoverAlpha','悬停遮罩',style.hoverAlpha,0,100)+'<div class="actions">'+btn('save','应用外观','','primary')+'</div></div>';
  $('body').insertAdjacentHTML('afterbegin',html);
 }else{
  zone.innerHTML='<h2>局部材质</h2><div class="group">'+['user','code','sidebar','main'].map(k=>btn('area',areas[k],'','',k)).join('')+'</div><div class="group">'+['清澈','柔雾','磨砂','浮光','实色'].map((x,i)=>btn('material',x,'','',i)).join('')+'</div><p>进入分区编辑，可分别调整各区域。当前区域为 '+areas[area]+'。</p>';
  $('body').insertAdjacentHTML('beforeend','<div class="block">'+row('原版白天羽化',pick('dayFeatherStyle',style.dayFeatherStyle,{whisper:'双段羽化',soft:'轻羽化',minimal:'极轻边缘',gallery:'右侧画廊'}))+'<p>关闭全窗口覆盖后生效。</p></div>');
 }
 $('body').insertAdjacentHTML('afterbegin','<div class="block">'+row('设置范围',pick('scope',scope,scopes))+'<p style="margin-top:10px">壁纸专属设置优先于昼夜设置，昼夜设置优先于全局设置。每次保存当前范围的外观快照。</p>'+(scope!=='global'?'<div class="actions">'+btn('inherit','取消此范围覆盖，继承上一级')+'</div>':'')+'</div>');

}
function playback(){
 const st=data.state;
 $('body').innerHTML='<div class="block"><h2>开场视频</h2><p>'+esc(data.cfg.introLabel||'选中视频后，点击预览下方的「设为开场」。')+'</p>'+(data.cfg.introAsset?check('opening','新窗口启动时静音播放一次',data.cfg.opening):'')+'</div><div class="block"><h2>播放与构图</h2>'+row('画面适配',pick('fit',style.fit,{cover:'等比铺满',contain:'完整显示',fill:'拉伸填充'}))+range('focalX','水平焦点',style.focalX,0,100,1,'%',1)+range('focalY','垂直焦点',style.focalY,0,100,1,'%',1)+range('speed','播放速度',style.speed,.25,2,.05,'×',1)+check('freeze','定格视频',style.freeze)+check('pauseBlur','窗口失焦时暂停',style.pauseBlur)+check('intro','打开时淡入壁纸',style.intro)+range('introSeconds','淡入时长',style.introSeconds,.2,12,.2,' s',1)+'<div class="actions">'+btn('save','应用播放设置','','primary')+'</div></div>'+
 '<div class="block"><div class="row"><h2>轮播队列</h2><span class="count">'+st.queue.length+' 项</span><div class="spacer"></div>'+btn('next','下一张','play')+'</div>'+row('切换方式',pick('mode',st.mode,{clock:'定时切换',end:'视频播完切换'}))+row('切换间隔',pick('interval',st.interval,{10:'10 秒',30:'30 秒',60:'1 分钟',300:'5 分钟',900:'15 分钟',1800:'30 分钟',3600:'1 小时'}))+check('shuffle','随机顺序',st.shuffle)+check('auto','启用定时轮播',st.auto)+'<p style="margin-top:12px">图片按间隔切换，视频播完后需等待几秒。轮播更新当前昼夜槽位。</p>'+
 (st.queue.map(item).filter(Boolean).map(o=>'<div class="row listrow"><div class="mini">'+thumb(o)+'</div><span class="trim">'+esc(o.label)+'</span><div class="spacer"></div>'+btn('up','','up','icon',o.id)+btn('down','','down','icon',o.id)+btn('queue','','x','icon',o.id)+'</div>').join('')||'<div class="empty">在壁纸库中选择素材，点击「加入轮播」</div>')+'</div>';
}
function system(){
 $('body').innerHTML='<div class="block"><h2>连接与后台</h2>'+row('壁纸守护',data.watch?'已运行':'未运行')+row('工作台入口',data.entryPrefs.enabled?'Codex 悬浮图标':'系统托盘')+row('全局快捷键','未注册')+row('白天',esc(item(data.state.slots.day?.id)?.label))+row('夜间',esc(item(data.state.slots.night?.id)?.label))+'<div class="actions">'+btn('list','重新扫描','reload')+btn('restore','还原昼夜原片')+'</div></div><div class="block"><h2>自定义文件夹</h2><p>最多扫描四层子目录，移出工作台不会删除原文件。</p>'+data.folders.map(d=>row(esc(d.label),btn('unfolder','移出','','',d.id))).join('')+'<div class="actions">'+btn('folder','添加文件夹','folder')+'</div></div><div class="block"><h2>素材兼容性</h2><p>支持 JPG、PNG、WebP、MP4、WebM，单个文件上限 512 MB。MOV、MKV 尝试无损封装，播放取决于本机解码器。工作台只在本机读写素材，图片和视频不会上传。场景解析使用本机 Wallpaper Prism 模块。网页项目读取独立视频，不运行网页脚本。分区样式取决于当前 Codex 界面结构。</p></div>';
}
function paint(){
 const v=$('frame');if(!v)return;
 const night=data.cfg.theme==='night';
 v.style.objectFit=style.fit;v.style.objectPosition=style.focalX+'% '+style.focalY+'%';v.style.opacity=style.videoOpacity*(night?1:.88);v.style.filter='blur('+style.glassBlurPx+'px) brightness('+(night?style.nightBrightness:style.dayBrightness)+') saturate('+(style.saturation*(night?.82:.9))+') contrast(.94)';
 if(v.tagName==='VIDEO')v.playbackRate=style.speed;
 $('hero').style.background=night?'#14151c':'#fff';
 const show=mock||tab==='zones'||tab==='glass',tint=night?'19,22,32':'255,255,255';
 $('mock').style.color=night?'#fff':'#17192a';
 const boxes=[['main',26,0,74,100],['sidebar',0,0,26,100],['header',27,1,72,12],['user',67,15,30,12],['assistant',29,29,40,12],['card',29,44,32,12],['code',63,44,34,12],['input',29,71,48,12],['tools',79,71,18,12],['editor',29,57,35,12],['menu',2,26,22,14],['dialog',65,57,32,12]];
 $('mock').innerHTML=boxes.map(([k,x,y,w,h],i)=>{
 if(i>1&&!show)return '';
 const r=style.regions[style.syncSide&&k==='sidebar'?'main':k]||{alpha:i===0?style.surfaceAlpha:i===1?(style.fullWindow?(style.syncSide?style.surfaceAlpha:style.sidebarAlpha):1):.6,blur:0,sat:1,radius:i<2?0:4,shadow:0};
 return '<button class="box '+((tab==='glass'||tab==='zones')&&area===k?'sel':'')+'" data-a="area" data-id="'+k+'" style="left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%;background:rgba('+tint+','+r.alpha+');border-radius:'+r.radius+'px;backdrop-filter:blur('+r.blur+'px) saturate('+r.sat+');box-shadow:0 4px 14px rgba(0,0,0,'+r.shadow+');pointer-events:'+(show?'auto':'none')+'">'+(show?areas[k]:'')+'</button>'
 }).join('');
 $('dirty').textContent=dirty?'预览中，点击「应用外观」保存更改。':'';
}
const defaults={focalX:8,focalY:50,speed:1,fit:'cover',nightBrightness:.88,saturation:1,regions:{},introSeconds:1.2};
bridge.addEventListener('message',e=>{
 if(e.data.windowState){
  minimized=e.data.windowState==='Minimized';
  const max=e.data.windowState==='Maximized';
  document.body.classList.toggle('maximized',max);
  $('maxwindow').querySelector('path').setAttribute('d',max?'M5 5V2.5H13.5V11H11 M2.5 5H11V13.5H2.5Z':'M2.5 2.5H13.5V13.5H2.5Z');
  const prev=$('frame');
  if(prev?.tagName==='VIDEO'){
    if(minimized&&!prev.paused){prev.dataset.resume='1';prev.pause()}
    if(!minimized&&prev.dataset.resume){delete prev.dataset.resume;prev.play().catch(()=>{})}
  }
  wallPlay();return;
 }
 const cmd=request;request='';clearTimeout(infoTimer);$('toast').classList.remove('show');
 if(e.data.error){toast(e.data.error,5500);return}
 data=e.data;
 if(!entryDraft||cmd==='entry'){entryDraft=structuredClone(data.entryPrefs);resetPosition=false}
 if(!ruleDraft||cmd==='rules')ruleDraft={...data.defaultRules,...data.cfg.rules};
 if(cmd==='entry')toast('悬浮入口设置已保存');
 if(cmd==='rules')toast('条件已保存');
 if(cmd==='inherit')dirty=false;
 syncWall();
 if(!dirty||cmd==='save'||cmd==='style'){style=look(data.cfg,scope);base=structuredClone(style);dirty=false}
 if(data.chosen)active=data.chosen;
 if(!item(active))active=data.state.slots[data.cfg.theme]?.id||data.items[0]?.id;
 if(cmd==='pick'||cmd==='folder'||cmd==='drop'){filter='local';type='all';q='';tab='library'}
 render();
 if(cmd==='apply'||cmd==='restore'||cmd==='next')toast(data.pending?'已保存，重开 Codex 后生效':'已更新壁纸设置');
 if(cmd==='style')toast('外观及播放设置已保存');
 if(cmd==='opening')toast('已设为开场，将在新版后台启动后播放');
 if(cmd==='prepare')toast('素材已就绪');
 if(data.notice)toast(data.notice);
});
document.addEventListener('input',e=>{
 const el=e.target,k=el.dataset.k;if(!k)return;
 let val=el.type==='checkbox'?el.checked:el.type==='range'?+el.value/+el.dataset.m:el.value;
 if(k==='scope'){if(dirty&&!confirm('切换设置范围将撤销未保存的预览，继续吗？')){el.value=scope;return}scope=val;dirty=false;style=look(data.cfg,scope);base=structuredClone(style);render();return}
 if(k==='copyTo')return;
 if(k.startsWith('e.')||k.startsWith('m.')){
  if(k.startsWith('m.'))entryDraft.actions[k.slice(2)]=val;else entryDraft[k.slice(2)]=val;
  if(el.type==='range')el.nextElementSibling.textContent=el.value+el.dataset.u;
  if(k==='e.enabled'&&!val){entryDraft.tray=true;entryPage()}else sampleEntry();return
 }
 if(k.startsWith('c.')){ruleDraft[k.slice(2)]=val;return}
 if(k==='type'){type=val;grid();return}
 if(k==='opening'){send('introToggle',{enabled:val});return}
 if(['interval','shuffle','auto','mode'].includes(k)){
 if(!data.state.queue.length){el.checked=false;toast('请先把壁纸加入轮播');return}
 const {interval,shuffle,auto,mode}=data.state;send('play',{interval,shuffle,auto,mode,[k]:val});return;
 }
 if(el.type==='range')el.nextElementSibling.textContent=el.value+el.dataset.u;
 if(k==='freeze'&&$('frame')?.tagName==='VIDEO'){if(val)$('frame').pause();else $('frame').play()}
 if(k.startsWith('r.'))style.regions[area]={...region(),[k.slice(2)]:val};else style[k]=val;
 if(k==='surfaceAlpha'&&style.regions.main)style.regions.main.alpha=val;
 if(k==='sidebarAlpha'&&style.regions.sidebar)style.regions.sidebar.alpha=val;
 dirty=true;paint();
});
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-a]');if(!b||!data)return;
 const {a,id}=b.dataset;
 if(a==='saveEntry'){if(!Object.values(entryDraft.actions).includes('open'))return toast('请保留一个打开工作台的操作');send('entry',{value:entryDraft,resetPosition});return}
 if(a==='entryDefault'){entryDraft=structuredClone(data.defaultEntry);resetPosition=true;entryPage();return}
 if(a==='entryPos'){resetPosition=true;entryPage();return}
 if(a==='rules'){send('rules',{rules:ruleDraft});return}
 if(a==='defaultRules'){ruleDraft=structuredClone(data.defaultRules);conditions();return}
 if(a==='inherit'){send('inherit',{scope});return}
 if(a==='copyZone'){const dest=document.querySelector('[data-k=copyTo]').value;style.regions[dest]=structuredClone(region());dirty=true;paint();toast('已复制到'+areas[dest]+'，请应用外观');return}
 if(a==='tab'){tab=id;$('left').scrollTop=0;render();return}
 if(a==='filter'){filter=id;render();return}
 if(a==='select'){active=id;render();return}
 if(a==='expand'){document.body.classList.toggle('wide');return}
 if(a==='preview'){const v=$('frame');if(v.paused)v.play();else v.pause();return}
 if(a==='mock'){mock=!mock;paint();return}
 if(a==='area'){area=id;tab='zones';render();return}
 if(a==='reset'){style=structuredClone(base);dirty=false;render();return}
 if(a==='save'){const values={...style};if(data.cfg.focalX==null&&base.focalX===style.focalX&&base.focalY===style.focalY){delete values.focalX;delete values.focalY}send('style',{style:values,scope});return}
 if(['preset','material','clear','clearall'].includes(a)){
 if(a==='preset'){const [surfaceAlpha,sidebarAlpha,glassBlurPx,videoOpacity]=presets[id];Object.assign(style,{surfaceAlpha,sidebarAlpha,glassBlurPx,videoOpacity,regions:{}});if(id==='浮岛')for(const k of ['input','user','card','code'])style.regions[k]={alpha:.44,blur:12,sat:1.2,radius:15,shadow:.18}}
 if(a==='material'){const [alpha,blur,sat,radius,shadow]=[[.08,0,1,8,0],[.22,5,1.1,10,.06],[.36,16,1.15,12,.09],[.2,10,1.55,18,.2],[.94,0,1,6,.04]][id];style.regions[area]={alpha,blur,sat,radius,shadow}}
 if(a==='clear')delete style.regions[area];if(a==='clearall')style.regions={};dirty=true;render();return
 }
 if(a==='opening'){send('opening',{id:active});return}
 if(a==='apply'){send(a,{id:active,slot:id});return}
 if(a==='up'||a==='down'){const ids=[...data.state.queue],i=ids.indexOf(id),j=i+(a==='up'?-1:1);if(j<0||j>=ids.length)return;[ids[i],ids[j]]=[ids[j],ids[i]];send('order',{ids});return}
 if(a==='restore'&&!confirm('恢复原版白龙王、黑龙王并停止轮播？收藏与本地文件都会保留。'))return;
 send(a,{id})
});
document.onkeydown=e=>{if(e.key==='Escape')document.body.classList.remove('wide');if(e.key==='Enter'&&e.target.matches('.card'))e.target.click()};
document.ondragover=e=>{e.preventDefault();$('drop').classList.add('show')};
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').classList.remove('show')};
document.ondrop=e=>{e.preventDefault();$('drop').classList.remove('show');if(!request&&e.dataTransfer.files.length){request='drop';bridge.postMessageWithAdditionalObjects({cmd:'drop'},Array.from(e.dataTransfer.files))}};
send('list');


