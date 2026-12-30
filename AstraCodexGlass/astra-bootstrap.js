(() => {
  const VER = 19;
  if (window.__astraBootstrapVersion === VER) return;

  // Rescue existing blob URLs from previous version before upgrading in-place
  const rescuedBlobs = Object.create(null);
  try {
    if (window.__astraState && window.__astraState.blobCache) {
      Object.assign(rescuedBlobs, window.__astraState.blobCache);
    }
    const oldV = document.getElementById('astra-bg-video');
    if (oldV && oldV.src && oldV.src.startsWith('blob:')) {
      const t = document.documentElement?.getAttribute('data-astra-theme') || 'night';
      if (!rescuedBlobs[t]) rescuedBlobs[t] = oldV.src;
    }
  } catch (_) {}
  try { if (typeof window.__astraStopPrev === 'function') window.__astraStopPrev(); } catch (_) {}

  window.__astraBootstrapVersion = VER;
  window.__astraBootstrapInstalled = true;

  const STYLE_ID = 'astra-glass-style';
  const BG_ID = 'astra-main-bg';
  const VIDEO_ID = 'astra-bg-video';
  const VEIL_ID = 'astra-main-veil';

  const prevState = window.__astraState || {};
  const state = window.__astraState = {
    css: prevState.css || '',
    cfg: Object.assign(
      { theme: 'night', enabled: true, surfaceAlpha: 0.04, dayBrightness: 1.02, dayFeatherStyle: 'whisper', sidebarAlpha: 0.48, glassBlurPx: 0.0, videoOpacity: 1 },
      prevState.cfg || {}
    ),
    blobCache: Object.assign(Object.create(null), prevState.blobCache || {}, rescuedBlobs),
    chunks: Object.create(null),
    activeTheme: prevState.activeTheme || '',
    origCaptured: Boolean(prevState.origCaptured),
    origDataTheme: prevState.origDataTheme ?? null,
    origElectronDark: Boolean(prevState.origElectronDark),
    origElectronLight: Boolean(prevState.origElectronLight),
    origDarkClass: Boolean(prevState.origDarkClass),
    origLightClass: Boolean(prevState.origLightClass),
    origColorScheme: prevState.origColorScheme || '',
    lastMain: null,
    lastLeft: -1,
    lastTop: -1,
    lastWidth: -1,
    cachedBackdrops: []
  };

  const types = {jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',mp4:'video/mp4',webm:'video/webm'};
  const mimeOf = key => types[key.split('.').pop()] || 'video/mp4';
  const isPhoto = key => mimeOf(key).startsWith('image/');
  const rejected = new Set();
  const mediaKey = theme => {
    const name = state.cfg.managerMedia && state.cfg[theme+'Asset'];
    return name && !rejected.has(name) ? name : theme;
  };
  function isMainWorkspaceWindow() {
    return window.innerWidth >= 600 && window.innerHeight >= 420;
  }

  function captureOriginalTheme(root) {
    if (state.origCaptured || !root) return;
    state.origCaptured = true;
    state.origDataTheme = root.getAttribute('data-theme');
    state.origElectronDark = root.classList.contains('electron-dark');
    state.origElectronLight = root.classList.contains('electron-light');
    state.origDarkClass = root.classList.contains('dark');
    state.origLightClass = root.classList.contains('light');
    state.origColorScheme = root.style.colorScheme || '';
  }

  function syncNativeColorScheme(root, mode) {
    if (!root) return;
    captureOriginalTheme(root);
    if (mode === 'restore') {
      if (state.origDataTheme === null) root.removeAttribute('data-theme');
      else root.setAttribute('data-theme', state.origDataTheme);
      root.classList.toggle('electron-dark', state.origElectronDark);
      root.classList.toggle('electron-light', state.origElectronLight);
      root.classList.toggle('dark', state.origDarkClass);
      root.classList.toggle('light', state.origLightClass);
      root.style.colorScheme = state.origColorScheme;
      return;
    }
    const isDark = (mode === 'night');
    if (root.getAttribute('data-theme') !== (isDark ? 'dark' : 'light')) {
      root.setAttribute('data-theme', isDark ? 'dark' : 'light');
    }
    if (root.classList.contains('electron-dark') !== isDark) root.classList.toggle('electron-dark', isDark);
    if (root.classList.contains('electron-light') !== !isDark) root.classList.toggle('electron-light', !isDark);
    if (root.classList.contains('dark') !== isDark) root.classList.toggle('dark', isDark);
    if (root.classList.contains('light') !== !isDark) root.classList.toggle('light', !isDark);
    const scheme = isDark ? 'dark' : 'light';
    if (root.style.colorScheme !== scheme) root.style.colorScheme = scheme;
  }

  function ensureStyle() {
    const parent = document.head || document.documentElement;
    if (!parent) return;
    let el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      parent.appendChild(el);
    }
    if (state.css && el.textContent !== state.css) el.textContent = state.css;
  }

  function isElementVisible(el) {
    if (!el || !el.isConnected) return false;
    if (el.closest('[data-app-shell-active-page="false"], [hidden], [aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 200 || r.height < 180) return false;
    const cs = getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  function findVisibleMainPane() {
    const mains = document.querySelectorAll('#root main, main');
    let best = null;
    let bestArea = 0;
    for (let i = 0; i < mains.length; i++) {
      const m = mains[i];
      if (!isElementVisible(m)) continue;
      const r = m.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        best = m;
      }
    }
    if (best) return best;
    const alts = document.querySelectorAll('[data-app-shell-main-surface], [class*="MainContentSurface"], [role="main"]');
    for (let i = 0; i < alts.length; i++) {
      const a = alts[i];
      if (!isElementVisible(a)) continue;
      const r = a.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) {
        bestArea = area;
        best = a;
      }
    }
    return best;
  }

  function isSettingsRoute() {
    if (state.cfg.rules?.settings) return false;
    try {
      const url = (location.pathname + ' ' + location.hash).toLowerCase();
      if (url.includes('settings')) return true;
      const headings = document.querySelectorAll('#root h1, #root h2, #root [role="heading"]');
      for (let i = 0; i < headings.length; i++) {
        const h = headings[i];
        const txt = (h.textContent || '').trim();
        if (txt !== '设置' && txt.toLowerCase() !== 'settings') continue;
        const r = h.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.left < 420 && r.top < 120) return true;
      }
    } catch (_) {}
    return false;
  }

  function syncVideoPlayback() {
    const v = document.getElementById(VIDEO_ID);
    if (!v || v.tagName !== "VIDEO") return;
    const onSettings = document.documentElement?.getAttribute('data-astra-route') === 'settings';
    const shouldPlay = (
      state.cfg.enabled !== false &&
      isMainWorkspaceWindow() &&
      !document.hidden &&
      !onSettings && !document.getElementById("astra-opening") && !state.cfg.freeze && !state.cfg.batteryFreeze && (!state.cfg.pauseBlur || document.hasFocus()) &&
      Boolean(v.src)
    );
    if (shouldPlay) {
      if (v.paused) v.play().catch(() => {});
    } else {
      if (!v.paused) { try { v.pause(); } catch (_) {} }
    }
  }

  function syncMainColumnGeometry(forceRescan) {
    const root = document.documentElement;
    if (!root || !isMainWorkspaceWindow()) return null;

    if (isSettingsRoute()) {
      if (root.getAttribute('data-astra-route') !== 'settings') {
        root.setAttribute('data-astra-route', 'settings');
      }
      syncVideoPlayback();
      return null;
    } else if (root.hasAttribute('data-astra-route')) {
      root.removeAttribute('data-astra-route');
      forceRescan = true;
    }

    const main = findVisibleMainPane();
    if (!main) return null;
    const mRect = main.getBoundingClientRect();

    // Fast O(1) short-circuit if layout & cached backdrop are unchanged
    const backdropsAlive = state.cachedBackdrops.length > 0 && state.cachedBackdrops.every(el => el && el.isConnected);
    if (!forceRescan && main === state.lastMain && backdropsAlive) {
      const l = Math.round(mRect.left);
      const t = Math.round(mRect.top);
      const w = Math.round(mRect.width);
      if (Math.abs(l - state.lastLeft) <= 2 && Math.abs(t - state.lastTop) <= 2 && Math.abs(w - state.lastWidth) <= 4) {
        syncVideoPlayback();
        return main;
      }
    }

    const newCols = new Set();
    let host = main;
    let cur = main;
    for (let depth = 0; depth < 5 && cur && cur.id !== 'root'; depth++) {
      const r = cur.getBoundingClientRect();
      if (r.width > 180 && r.left >= mRect.left - 8 && r.right <= mRect.right + 8) {
        newCols.add(cur);
        host = cur;
      } else {
        break;
      }
      cur = cur.parentElement;
    }

    document.querySelectorAll('[data-astra-main-col="1"]').forEach(el => {
      if (!newCols.has(el)) el.removeAttribute('data-astra-main-col');
    });
    document.querySelectorAll('[data-astra-main-host="1"]').forEach(el => {
      if (el !== host) el.removeAttribute('data-astra-main-host');
    });
    newCols.forEach(el => {
      if (el.getAttribute('data-astra-main-col') !== '1') el.setAttribute('data-astra-main-col', '1');
    });
    if (host.getAttribute('data-astra-main-host') !== '1') host.setAttribute('data-astra-main-host', '1');

    const hRect = host.getBoundingClientRect();
    const newLeft = Math.round(hRect.left);
    const newTop = Math.round(hRect.top);
    const newWidth = Math.round(hRect.width);
    if (newLeft !== state.lastLeft) root.style.setProperty('--astra-main-left', newLeft + 'px');
    if (newTop !== state.lastTop) root.style.setProperty('--astra-main-top', newTop + 'px');
    state.lastMain = main;
    state.lastLeft = newLeft;
    state.lastTop = newTop;
    state.lastWidth = newWidth;

    // Fast pre-filtered structural discovery of Codex's empty pointer-events:none right-pane backdrop
    try {
      const rootEl = document.getElementById('root');
      const matches = [];
      if (rootEl) {
        const candidates = rootEl.querySelectorAll('div.pointer-events-none, div.absolute');
        for (let i = 0; i < candidates.length && i < 200; i++) {
          const el = candidates[i];
          if (el.childElementCount > 0) continue;
          if (el.id === BG_ID || el.closest('#' + BG_ID)) continue;
          if (el.closest('aside, form, [role="dialog"], [role="menu"], [role="listbox"]')) continue;
          const er = el.getBoundingClientRect();
          if (er.width < hRect.width * 0.90 || er.height < hRect.height * 0.88) continue;
          if (Math.abs(er.left - hRect.left) > 16) continue;
          const cs = getComputedStyle(el);
          if (cs.pointerEvents === 'none' && cs.position === 'absolute') {
            matches.push(el);
          }
        }
      }
      document.querySelectorAll('[data-astra-backdrop="1"]').forEach(el => {
        if (!matches.includes(el)) el.removeAttribute('data-astra-backdrop');
      });
      if (matches.length >= 1 && matches.length <= 2) {
        matches.forEach(el => {
          if (el.getAttribute('data-astra-backdrop') !== '1') el.setAttribute('data-astra-backdrop', '1');
        });
        state.cachedBackdrops = matches;
      } else {
        state.cachedBackdrops = [];
      }
    } catch (_) {}

    syncVideoPlayback();
    return host;
  }

  function ensureRootBg() {
    if (!isMainWorkspaceWindow()) return null;
    const rootEl = document.getElementById('root') || document.body;
    if (!rootEl) return null;
    // Wait until Codex React workspace (<main> or Settings) has hydrated — NEVER mutate #root during splash!
    const onSettings = isSettingsRoute();
    const main = onSettings ? null : findVisibleMainPane();
    if (!onSettings && !main) return null;
    syncMainColumnGeometry(false);

    let wrap = document.getElementById(BG_ID);
    if (wrap && wrap.parentElement !== rootEl) {
      rootEl.prepend(wrap);
    }
    const photo = isPhoto(mediaKey(state.cfg.theme));
    if (wrap && !wrap.querySelector((photo ? 'img#' : 'video#') + VIDEO_ID)) {
      wrap.querySelector('video')?.pause();
      wrap.remove();
      wrap = null;
    }
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = BG_ID;
      wrap.setAttribute('aria-hidden', 'true');
      const v = document.createElement(photo ? 'img' : 'video');
      if (photo) v.alt = '';
      v.id = VIDEO_ID;
      v.autoplay = true;
      v.loop = true;
      v.muted = true;
      v.playsInline = true;
      v.disablePictureInPicture = true;
      v.setAttribute('aria-hidden', 'true');
      v.setAttribute('tabindex', '-1');
      const veil = document.createElement('div');
      veil.id = VEIL_ID;
      veil.setAttribute('aria-hidden', 'true');
      wrap.appendChild(v);
      wrap.appendChild(veil);
      rootEl.prepend(wrap);
    }
    return document.getElementById(VIDEO_ID);
  }

  function sampleShellBgColor(root, theme) {
    try {
      const bg = getComputedStyle(root).backgroundColor;
      if (bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)' && !bg.includes('/ 0)')) {
        return bg;
      }
    } catch (_) {}
    return theme === 'night' ? '#131820' : '#ffffff';
  }

  let started = false, openingDone = false, endedKey = '';
  function openingKey(){
    const c=state.cfg;
    return c.managerMedia && c.opening && c.introAsset && !openingDone && !rejected.has(c.introAsset) ? c.introAsset : '';
  }
  function showIntro(){
    const k=openingKey();
    if(!k||!state.blobCache[k]||!isMainWorkspaceWindow()||document.hidden||isSettingsRoute())return;
    const wrap=document.getElementById(BG_ID);if(!wrap)return;
    openingDone=true;
    const clip=document.createElement('video');
    clip.id='astra-opening';clip.muted=true;clip.playsInline=true;
    clip.style.cssText='position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none';
    const finish=()=>{clip.pause();clip.remove();syncVideoPlayback()};
    clip.onended=clip.onerror=finish;clip.src=state.blobCache[k];wrap.appendChild(clip);
    clip.play().catch(finish);
  }
  const groups = {
    sidebar:'#astra-main-bg::after',main:'#astra-main-veil',
    user:'[data-astra-main-host="1"] [class*="bg-user-message"]',
    assistant:'main :is([data-message-author-role="assistant"],[data-message-role="assistant"],[data-testid="assistant-message"],[class*="markdown-body"],.markdown)',
    code:'main pre',input:'main :is([data-testid="composer"],.composer-wrapper,form:has([contenteditable="true"]))',
    tools:'main [role="toolbar"]',header:':is([data-app-shell-titlebar],.app-shell-titlebar,[data-app-shell-header],#root header)',
    card:'main :is([data-testid*="task-card"],[data-tool-call],details,[data-testid*="tool-call"])',
    menu:':is([role="listbox"],[role="menu"])',dialog:'[role="dialog"]',
    editor:'main :is(.monaco-editor,.cm-editor,[data-testid="editor"])'
  };
  function applyStudio(cfg,theme,v){
    const bounded=(x,min,max,def)=>Number.isFinite(x)?Math.min(max,Math.max(min,x)):def;
    const night=theme==='night';
    const root=document.documentElement;
    const rules=[];
    const scope='html[data-astra-glass="active"][data-astra-theme]:not([data-astra-route="settings"])';
    const full=scope+'[data-astra-full="yes"]';
    const tint=night?'20 22 30':'255 255 255';
    const rgba=(alpha,custom)=>/^#[a-f0-9]{6}$/i.test(custom)?'rgb(from '+custom+' r g b / '+alpha+')':'rgb('+tint+' / '+alpha+')';
    const sheet=(sel,r,alpha,fade)=>{
      const a=bounded(r?.alpha,0,1,alpha);
      const color=rgba(a,r?.tint);
      const gradient=fade>0?'linear-gradient(0deg,'+rgba(fade,r?.tint)+' 0px,'+rgba(fade*.39,r?.tint)+' 78px,'+rgba(0,r?.tint)+' '+(night?220:168)+'px),':'';
      rules.push(sel+'{background:'+gradient+color+'!important;}');
    };
    for(const [key,sel] of Object.entries(groups)){
      const r=cfg.regions?.[key==='sidebar'&&cfg.syncSide?'main':key];
      const side=key==='sidebar';
      const target=(side?full:scope)+' '+sel;
      const isBase=side||key==='main';
      if(isBase){
        const follow=side&&!cfg.syncSide;
        sheet(target,r,follow?cfg.sidebarAlpha:cfg.surfaceAlpha,follow?(cfg.sideBottom??0):(cfg.mainBottom??(night?.82:.78)));
      }
      if(!r)continue;
      const bg=isBase?'':'background:'+rgba(bounded(r.alpha,0,1,.2),r.tint)+'!important;';
      rules.push(target+'{'+bg+'backdrop-filter:blur('+bounded(r.blur,0,24,0)+'px) saturate('+bounded(r.sat,0,2,1)+') brightness('+bounded(r.brightness,.4,1.6,1)+') contrast('+bounded(r.contrast,.4,1.6,1)+')!important;border-radius:'+bounded(r.radius,0,30,0)+'px!important;box-shadow:inset 0 0 0 1px rgb(128 128 145 / '+bounded(r.border,0,1,0)+'),0 4px 18px rgb(0 0 0 / '+bounded(r.shadow,0,1,0)+')!important;}');
    }
    if(cfg.syncSide){
      rules.push(full+' #astra-main-veil{left:0!important;}'+full+' #astra-main-bg::after{display:none!important;}');
    }else{
      if(cfg.sidebarHover)rules.push(full+':has(:is(.app-shell-left-panel,[data-app-shell-left-panel],[data-app-shell-workspace-row]>aside):hover) #astra-main-bg::after{background-color:'+rgba(cfg.hoverAlpha??.55)+'!important;}');
      const edge=bounded(cfg.divider,0,1,0),width=bounded(cfg.fadeWidth,0,80,0);
      if(edge||width)rules.push(full+' #astra-main-bg::before{content:"";position:absolute;top:0;bottom:0;left:var(--astra-main-left);width:1px;z-index:3;background:rgb(130 132 146 / '+edge+');box-shadow:0 0 '+width+'px '+width/4+'px rgb('+tint+' / .26);}');
    }
    if(cfg.rules?.compact)rules.push('@media(max-width:1050px){'+scope+' #astra-bg-video{object-position:center!important;}}');
    let style=document.getElementById('astra-studio-regions');
    if(!style){style=document.createElement('style');style.id='astra-studio-regions';(document.head||root).appendChild(style);}
    const css=rules.join(' ');
    if(style.textContent!==css)style.textContent=css;
    if(!v)return;
    if(v.tagName==='VIDEO'){
      v.playbackRate=bounded(cfg.speed,.25,2,1);
      v.ontimeupdate=null;
      v.loop=!cfg.advance;
      v.onended=()=>{if(state.cfg.advance){endedKey=mediaKey(state.cfg.theme);v.currentTime=0;syncVideoPlayback()}};
    }
    v.style.removeProperty('object-fit');v.style.removeProperty('object-position');v.style.removeProperty('filter');
    if(['cover','contain','fill'].includes(cfg.fit))v.style.setProperty('object-fit',cfg.fit,'important');
    if(cfg.focalX!=null||cfg.focalY!=null)v.style.setProperty('object-position',bounded(cfg.focalX,0,100,night?60:8)+'% '+bounded(cfg.focalY,0,100,50)+'%','important');
    if(cfg.saturation!=null||cfg.nightBrightness!=null){
      const b=night?bounded(cfg.nightBrightness,.4,1.6,.88):bounded(cfg.dayBrightness,.4,1.6,.94);
      v.style.setProperty('filter','blur('+bounded(cfg.glassBlurPx,0,16,0)+'px) brightness('+b+') contrast(.94) saturate('+(bounded(cfg.saturation,0,2,1)*(night?.82:.9))+')','important');
    }
  }
  function applyDomState() {
    const root = document.documentElement;
    if (!root) return;
    if (!isMainWorkspaceWindow()) {
      const existing = document.getElementById(BG_ID);
      if (existing) existing.remove();
      return;
    }

    const cfg = state.cfg || {};
    const theme = (cfg.theme === 'night') ? 'night' : 'day';
    const dayFeather = String(cfg.dayFeatherStyle || 'whisper');
    const blurPx = Math.max(0, Number(cfg.glassBlurPx ?? 0));
    root.style.setProperty('--astra-veil-alpha', String(cfg.surfaceAlpha ?? 0.04));
    root.style.setProperty('--astra-day-brightness', String(cfg.dayBrightness ?? 1.02));
    root.style.setProperty('--astra-video-blur', blurPx + 'px');
    root.style.setProperty('--astra-video-opacity', String(cfg.videoOpacity ?? 1));

    if(!cfg.enabled||!cfg.opening){
      const intro=document.getElementById('astra-opening');if(intro){intro.pause();intro.remove()}
    }
    if (cfg.enabled === false) {
      root.setAttribute('data-astra-glass', 'paused');
      root.removeAttribute('data-astra-theme');
      root.removeAttribute('data-astra-day-feather');
      syncNativeColorScheme(root, 'restore');
      syncVideoPlayback();
      return;
    }

    root.setAttribute('data-astra-glass', 'active');
    root.setAttribute('data-astra-theme', theme);
    root.setAttribute('data-astra-day-feather', dayFeather);
    syncNativeColorScheme(root, theme);
    root.style.setProperty('--astra-shell-bg', sampleShellBgColor(root, theme));
    ensureStyle();
    root.setAttribute('data-astra-full', cfg.fullWindow === false ? 'no' : 'yes');
    root.style.setProperty('--astra-sidebar-alpha', String(Math.min(1, Math.max(0, cfg.sidebarAlpha ?? 0.48))));
    const v = ensureRootBg();
    applyStudio(cfg,theme,v);
    showIntro();
    const key = mediaKey(theme);
    const url = state.blobCache[key];
    if (v && url) {
      if (v.src !== url) {
        v.onerror = () => {
          if (!key.includes('.') || v.src !== url || state.blobCache[key] !== url) return;
          rejected.add(key);
          console.warn('Astra: media decode failed. Restoring bundled wallpaper.');
          applyDomState();
        };
        if(cfg.intro&&!started){
          const intro=()=>{if(started||!v.isConnected)return;started=true;
            v.parentElement.animate([{opacity:0,transform:'scale(1.035)'},{opacity:1,transform:'scale(1)'}],{duration:Math.max(.2,Math.min(12,Number(cfg.introSeconds)||1.2))*1000,easing:'ease-out'});
          };
          v.addEventListener(isPhoto(key)?'load':'loadeddata',intro,{once:true});
        }else started=true;
        v.src = url;
        if (!isPhoto(key)) v.load();
      }
      state.activeTheme = theme;
    }
    syncVideoPlayback();
  }

  window.__astraSetCss = function(cssText) {
    state.css = cssText || '';
    ensureStyle();
    applyDomState();
  };

  window.__astraApplyConfig = function(cfg) {
    if (cfg && typeof cfg === 'object') {
      state.baseSettings={...(state.baseSettings||state.cfg),...cfg};
      cfg=state.baseSettings;
      const slot=cfg.theme||state.cfg.theme, key=cfg[slot+'Asset']||slot;
      state.cfg={...cfg,...cfg.looks?.[slot],...cfg.looks?.['wall_'+key]};
      if(!state.cfg.theme)state.cfg.theme=slot;
      for (const key of Object.keys(state.blobCache)) {
        if (key.includes('.') && ![state.cfg.dayAsset,state.cfg.nightAsset,state.cfg.introAsset].includes(key)) {
          URL.revokeObjectURL(state.blobCache[key]);
          delete state.blobCache[key];
          if (state.media) delete state.media[key];
          rejected.delete(key);
        }
      }
    }
    applyDomState();
    return {
      installed: true,
      version: VER,
      isMainWindow: isMainWorkspaceWindow(),
      hasThemeBlob: Boolean(state.blobCache[mediaKey(state.cfg.theme)]),
      activeTheme: state.activeTheme,
      desiredTheme: state.cfg.theme,
      enabled: state.cfg.enabled !== false
    };
  };

  // Keep the original compressed bytes even when a window is temporarily small.
  window.__astraBeginVideo = function(themeId, count) {
    state.chunks[themeId] = { parts: [], count };
  };
  window.__astraPushVideoChunk = function(themeId, b64) {
    const raw = atob(b64);
    const bytes = new Uint8Array(raw.length);
    for (let i=0; i<raw.length; i++) bytes[i] = raw.charCodeAt(i);
    state.chunks[themeId]?.parts.push(bytes);
  };
  window.__astraCommitVideo = function(themeId) {
    const batch = state.chunks[themeId];
    if (!batch || !batch.parts.length || (batch.count && batch.parts.length !== batch.count)) return false;
    if (themeId.includes('.') && ![state.cfg.dayAsset,state.cfg.nightAsset,state.cfg.introAsset].includes(themeId)) {
      delete state.chunks[themeId]; return false;
    }
    const parts = batch.parts;
    delete state.chunks[themeId];
    const prev = state.blobCache[themeId];
    const blob = new Blob(parts, { type: mimeOf(themeId) });
    const url = URL.createObjectURL(blob);
    state.media = state.media || Object.create(null);
    state.media[themeId] = blob;
    state.blobCache[themeId] = url;
    if (prev && prev !== url) { try { URL.revokeObjectURL(prev); } catch (_) {} }
    applyDomState();
    return true;
  };

  window.__astraGetStatus = function() {
    const v = document.getElementById(VIDEO_ID);
    const cs = getComputedStyle(document.documentElement);
    return {
      installed: true,
      version: VER,
      isMainWindow: isMainWorkspaceWindow(),
      winSize: window.innerWidth + 'x' + window.innerHeight,
      attr: document.documentElement?.getAttribute('data-astra-glass') || '',
      themeAttr: document.documentElement?.getAttribute('data-astra-theme') || '',
      routeAttr: document.documentElement?.getAttribute('data-astra-route') || '',
      dataTheme: document.documentElement?.getAttribute('data-theme') || '',
      mainLeft: cs.getPropertyValue('--astra-main-left').trim(),
      activeTheme: state.activeTheme,
      backdropCount: document.querySelectorAll('[data-astra-backdrop="1"]').length,
      videoReady: Boolean(v && v.readyState >= 2 && v.videoWidth > 0),
      videoPaused: Boolean(!v || v.paused),
      videoSize: v ? (v.videoWidth + 'x' + v.videoHeight) : 'none'
    };
  };

  // The host asks each visible workspace what it actually needs.
  window.__astraNeedVideo = function() {
    if (!state.cfg.enabled || document.hidden || !isMainWorkspaceWindow() ||
        isSettingsRoute() || !findVisibleMainPane()) return '';
    const theme = state.cfg.theme === 'night' ? 'night' : 'day';
    const key = mediaKey(theme);
    if(endedKey){const k=endedKey;endedKey='';if(k===key&&state.cfg.advance)return 'ended:'+k;}
    const intro=openingKey();
    if(intro&&!state.blobCache[intro])return intro;
    if(intro)showIntro();
    return state.blobCache[key] ? '' : key;
  };

  let watched, lastTime, lastProgress = 0, retryAt = 0, failures = 0;
  function checkPlayback() {
    const video = document.getElementById(VIDEO_ID);
    const key = mediaKey(state.cfg.theme);
    const url = state.blobCache[key];
    if (!video || !url || video.src !== url) {
      if (!video || url) applyDomState();
      return;
    }
    if (document.getElementById('astra-opening') || isPhoto(key) || state.cfg.freeze || state.cfg.batteryFreeze || (state.cfg.pauseBlur && !document.hasFocus())) { watched=null; return; }
    if (document.hidden || isSettingsRoute() || !isMainWorkspaceWindow()) {
      watched = null;
      return;
    }
    const now = performance.now();
    if (watched !== video || lastTime !== video.currentTime) {
      watched = video;
      lastTime = video.currentTime;
      lastProgress = now;
      if (lastTime > 0 && !video.error) { failures = 0; retryAt = 0; }
    }
    if (now < retryAt || (!video.error && now - lastProgress < 9000)) return;
    retryAt = now + Math.min(60000, 10000 * 2 ** Math.min(failures++, 3));
    lastProgress = now;
    if (failures >= 2 && state.media?.[key]) {
      const fresh = URL.createObjectURL(state.media[key]);
      state.blobCache[key] = fresh;
      video.src = fresh;
      URL.revokeObjectURL(url);
    }
    video.load();
    syncVideoPlayback();
  }

  let repairTimer = null;
  let syncTimer = null;
  function scheduleRepair() {
    if (repairTimer) return;
    repairTimer = setTimeout(() => {
      repairTimer = null;
      if (state.cfg.enabled !== false) applyDomState();
    }, 140);
  }
  function scheduleSync(forceRescan) {
    if (syncTimer) return;
    syncTimer = setTimeout(() => {
      syncTimer = null;
      if (state.cfg.enabled !== false) syncMainColumnGeometry(Boolean(forceRescan));
    }, 180);
  }

  let themeObs = null;
  let domObs = null;
  let heartbeat = null;

  function onVisChange() {
    if (state.cfg.enabled !== false) {
      watched = null;
      if (!document.hidden) scheduleRepair();
      const intro=document.getElementById('astra-opening');
      if(intro){if(document.hidden)intro.pause();else intro.play().catch(()=>intro.remove())}
      syncVideoPlayback();
    }
  }
  function onResize() {
    if (state.cfg.enabled !== false) {
      if (isMainWorkspaceWindow() && !document.getElementById(VIDEO_ID)) scheduleRepair();
      scheduleSync(true);
    }
  }

  window.__astraStopPrev = function() {
    try { if (themeObs) themeObs.disconnect(); } catch (_) {}
    try { if (domObs) domObs.disconnect(); } catch (_) {}
    try { if (heartbeat) clearInterval(heartbeat); } catch (_) {}
    try { if (repairTimer) clearTimeout(repairTimer); } catch (_) {}
    try { if (syncTimer) clearTimeout(syncTimer); } catch (_) {}
    try { document.removeEventListener('visibilitychange', onVisChange); } catch (_) {}
    for (const event of ['focus','blur']) window.removeEventListener(event,syncVideoPlayback);
    try { window.removeEventListener('resize', onResize); } catch (_) {}
  };

  function startWatchers() {
    if (window.__astraBootstrapVersion !== VER) return;
    applyDomState();
    // Keep resize and visibility listeners even when starting minimized.

    // Observer 1: Root html theme-drift ONLY (NO subtree -> ~0 CPU!)
    themeObs = new MutationObserver(() => {
      if (state.cfg.enabled === false) return;
      const root = document.documentElement;
      const wantDark = (state.cfg.theme === 'night');
      if (root && (
        root.getAttribute('data-theme') !== (wantDark ? 'dark' : 'light') ||
        root.classList.contains('electron-dark') !== wantDark
      )) {
        scheduleRepair();
      }
    });
    if (document.documentElement) {
      themeObs.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['class', 'data-theme']
      });
    }

    // Observer 2: #root childList ONLY (NO attributes!), debounced 180ms macrotask
    const rootEl = document.getElementById('root');
    if (rootEl) {
      domObs = new MutationObserver(() => {
        if (state.cfg.enabled === false) return;
        const wrap = document.getElementById(BG_ID);
        if (!document.getElementById(STYLE_ID) || !wrap || wrap.parentElement !== rootEl) {
          scheduleRepair();
        } else {
          scheduleSync(false);
        }
      });
      domObs.observe(rootEl, { childList: true, subtree: true });
    }

    // Lightweight 1.5s self-heal heartbeat
    heartbeat = setInterval(() => {
      if (state.cfg.enabled === false || document.hidden || !isMainWorkspaceWindow()) return;
      const rEl = document.getElementById('root');
      const wrap = document.getElementById(BG_ID);
      if (!document.getElementById(STYLE_ID) || (rEl && (!wrap || wrap.parentElement !== rEl))) {
        applyDomState();
      } else {
        syncMainColumnGeometry(false);
        checkPlayback();
      }
    }, 1500);

    document.addEventListener('visibilitychange', onVisChange);
    for (const event of ['focus','blur']) window.addEventListener(event,syncVideoPlayback);
    window.addEventListener('resize', onResize);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startWatchers, { once: true });
  } else {
    startWatchers();
  }
})();

