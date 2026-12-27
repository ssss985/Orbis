(function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const cleanText = (s) => (s || '').replace(/\r?\n\s*/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
  const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ==================== 剑形光标、金色粒子与导航 ==================== */
  const aura = $('#cursorAura');
  const particleLayer = $('#particleLayer');
  let particlesEnabled = true;
  let rafPending = false;
  let lastPointer = { x: -100, y: -100 };
  let lastTrail = 0;

  function updateAura(x, y) {
    lastPointer = { x, y };
    if (!aura || rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => {
      aura.style.left = lastPointer.x + 'px';
      aura.style.top = lastPointer.y + 'px';
      rafPending = false;
    });
  }

  function spawnParticle(x, y, isBurst = true, shard = false) {
    if (!particlesEnabled || !particleLayer || document.body.classList.contains('reduce-motion')) return;
    const p = document.createElement('span');
    p.className = 'gold-particle' + (shard ? ' shard' : '');
    let dx, dy;
    if (isBurst) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 34 + Math.random() * 112;
      dx = Math.cos(angle) * dist;
      dy = Math.sin(angle) * dist - 12;
    } else {
      dx = (Math.random() - 0.5) * 26;
      dy = -18 - Math.random() * 32;
    }
    p.style.setProperty('--x', (x - 3).toFixed(1) + 'px');
    p.style.setProperty('--y', (y - 3).toFixed(1) + 'px');
    p.style.setProperty('--dx', dx.toFixed(1) + 'px');
    p.style.setProperty('--dy', dy.toFixed(1) + 'px');
    p.style.setProperty('--size', (isBurst ? 4 + Math.random() * 6 : 2.5 + Math.random() * 2.5).toFixed(1) + 'px');
    p.style.setProperty('--dur', (isBurst ? 0.55 + Math.random() * 0.55 : 0.6 + Math.random() * 0.35).toFixed(2) + 's');
    particleLayer.appendChild(p);
    setTimeout(() => p.remove(), 1250);
  }

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    document.body.classList.add('mouse-seen');
    updateAura(e.clientX, e.clientY);
    const now = performance.now();
    if (now - lastTrail > 115 && particlesEnabled) {
      lastTrail = now;
      spawnParticle(e.clientX + (Math.random() - 0.5) * 16, e.clientY + (Math.random() - 0.5) * 16, false, false);
    }
  }, { passive: true });

  window.addEventListener('pointerdown', (e) => {
    if (!particlesEnabled || e.pointerType === 'touch') return;
    spawnBurst(e.clientX, e.clientY);
  });

  function spawnBurst(x, y) {
    if (!particleLayer || !particlesEnabled) return;
    document.body.dataset.lastBurst = String(Date.now());
    for (let i = 0; i < 30; i++) spawnParticle(x, y, true, i % 4 === 0);
    const ring = document.createElement('span');
    ring.className = 'gold-ripple';
    ring.style.left = x + 'px';
    ring.style.top = y + 'px';
    particleLayer.appendChild(ring);
    setTimeout(() => ring.remove(), 800);
  }

  const header = $('#siteHeader');
  const mobileBtn = $('#menuToggle');
  const mainNav = $('#mainNav');
  if (mobileBtn && mainNav) {
    mobileBtn.addEventListener('click', () => {
      const open = mainNav.classList.toggle('open');
      mobileBtn.setAttribute('aria-expanded', String(open));
      mobileBtn.textContent = open ? '收起' : '目录';
    });
    $$('.nav-list a', mainNav).forEach((a) => a.addEventListener('click', () => {
      mainNav.classList.remove('open');
      mobileBtn.setAttribute('aria-expanded', 'false');
      mobileBtn.textContent = '目录';
    }));
  }

  window.addEventListener('scroll', () => {
    if (header) header.classList.toggle('scrolled', window.scrollY > 30);
  }, { passive: true });

  const sectionIds = ['world', 'scenes', 'characters', 'totems', 'video'];
  const navLinks = $$('.nav-list a');
  function updateActiveNav() {
    const x = Math.max(20, Math.min(window.innerWidth - 20, Math.round(window.innerWidth / 2)));
    const hit = document.elementFromPoint(x, 175);
    if (hit && hit.closest('.modal.open, .lightbox.open, .settings-drawer.open')) return;
    const sec = hit ? hit.closest('.section-anchor') : null;
    const current = sec ? '#' + sec.id : '';
    navLinks.forEach((link) => link.classList.toggle('active', link.getAttribute('href') === current));
  }
  window.addEventListener('scroll', updateActiveNav, { passive: true });
  window.addEventListener('resize', updateActiveNav, { passive: true });
  updateActiveNav();

  /* ==================== 高清灯箱（缩放与拖拽） ==================== */
  const lightbox = $('#lightbox');
  const lbImg = $('#lightboxImg');
  const lbStage = $('#lightboxStage');
  const lbTitle = $('#lightboxTitle');
  const lbDesc = $('#lightboxDesc');
  const lbTags = $('#lightboxTags');
  const lbBehindWrap = $('#lightboxBehindWrap');
  const lbBehind = $('#lightboxBehind');
  const lbNewTab = $('#lightboxNewTab');
  const zoomReadout = $('#zoomReadout');
  let zoom = 1, panX = 0, panY = 0;
  let dragState = null;

  function applyZoom() {
    if (!lbImg) return;
    lbImg.style.transform = `translate(${panX}px, ${panY}px) scale(${zoom})`;
    if (lbStage) lbStage.classList.toggle('zoomed', zoom > 1.01);
    if (zoomReadout) zoomReadout.textContent = Math.round(zoom * 100) + '%';
  }

  function resetZoom() { zoom = 1; panX = 0; panY = 0; applyZoom(); }

  function changeZoom(delta) {
    zoom = Math.min(4.5, Math.max(0.6, zoom + delta));
    if (zoom <= 1.01) { panX = 0; panY = 0; }
    applyZoom();
  }

  function openLightboxData(data) {
    if (!lightbox || !lbImg) return;
    const fullSrc = data.full || data.src;
    lbImg.src = fullSrc;
    lbImg.dataset.source = data.src || fullSrc;
    lbImg.alt = data.title || '设定图片';
    if (lbTitle) lbTitle.textContent = data.title || '设定图片';
    if (lbDesc) {
      lbDesc.textContent = data.desc || '点击工具栏按钮或“新窗口查看高清原图”放大阅读细节。';
    }
    if (lbTags) {
      const tags = Array.isArray(data.tags) ? data.tags : String(data.tags || '').split('/').map(s => s.trim()).filter(Boolean);
      lbTags.innerHTML = tags.map(t => `<span class="kw-tag">${escapeHtml(t)}</span>`).join('');
    }
    if (lbBehindWrap && lbBehind) {
      if (data.behind) { lbBehindWrap.hidden = false; lbBehind.textContent = data.behind; lbBehindWrap.open = false; }
      else lbBehindWrap.hidden = true;
    }
    if (lbNewTab) lbNewTab.href = new URL(fullSrc, document.baseURI).href;
    resetZoom();
    lightbox.classList.add('open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    if (!lightbox || !lightbox.classList.contains('open')) return;
    lightbox.classList.remove('open');
    lightbox.setAttribute('aria-hidden', 'true');
    if (!$('#charModal')?.classList.contains('open')) document.body.style.overflow = '';
  }

  function infoFromItem(item) {
    const img = $('img', item);
    const span = $('figcaption span, h4', item);
    const small = $('figcaption small', item);
    return {
      src: img ? img.getAttribute('src') : (item.dataset.src || ''),
      full: item.dataset.full || (img && img.dataset.full) || (img ? img.src : item.dataset.src),
      title: item.dataset.title || (span ? span.textContent.trim() : (img ? img.alt : '设定图片')),
      desc: item.dataset.desc || (small ? small.textContent.trim() : ''),
      tags: item.dataset.keywords || '',
      behind: item.dataset.behind || ''
    };
  }

  document.addEventListener('click', (e) => {
    const item = e.target.closest('.lightbox-item');
    if (!item || e.target.closest('button, a.map-legend-link')) return;
    openLightboxData(infoFromItem(item));
  });

  $('#closeLightbox')?.addEventListener('click', closeLightbox);
  lightbox?.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
  $('#zoomIn')?.addEventListener('click', () => changeZoom(0.35));
  $('#zoomOut')?.addEventListener('click', () => changeZoom(-0.35));
  $('#zoomReset')?.addEventListener('click', resetZoom);
  lbStage?.addEventListener('wheel', (e) => {
    if (!lightbox.classList.contains('open')) return;
    e.preventDefault();
    changeZoom(e.deltaY < 0 ? 0.2 : -0.2);
  }, { passive: false });
  lbStage?.addEventListener('pointerdown', (e) => {
    if (zoom <= 1.01) return;
    dragState = { startX: e.clientX, startY: e.clientY, panX, panY };
    lbStage.classList.add('dragging');
    lbStage.setPointerCapture(e.pointerId);
  });
  lbStage?.addEventListener('pointermove', (e) => {
    if (!dragState) return;
    panX = dragState.panX + (e.clientX - dragState.startX);
    panY = dragState.panY + (e.clientY - dragState.startY);
    applyZoom();
  });
  lbStage?.addEventListener('pointerup', () => { dragState = null; lbStage.classList.remove('dragging'); });

  /* ==================== 角色详情与角色声音 ==================== */
  const charModal = $('#charModal');
  const charModalBody = $('#charModalBody');
  const charModalName = $('#charModalName');
  const charModalRole = $('#charModalRole');
  const charModalImg = $('#charModalImg');
  const charImageTabs = $('#charImageTabs');
  const charInfoTabs = $('#charInfoTabs');
  const charInfoBody = $('#charInfoBody');
  const charColors = $('#charColors');
  const charSlogan = $('#charSlogan');
  const charBehind = $('#charBehind');
  const charVoiceWrap = $('#charVoiceWrap');
  const charVoiceBtn = $('#charVoiceBtn');
  const charVoiceNote = $('#charVoiceNote');
  const charAudioLink = $('#charAudioLink');

  let currentImages = [];
  let currentFields = [];
  let currentFullImage = '';
  let voiceAudio = null;
  let voiceSrcCurrent = '';

  function stopVoice() {
    if (voiceAudio) { voiceAudio.pause(); voiceAudio.currentTime = 0; }
    if (charVoiceBtn) charVoiceBtn.textContent = '▶ 播放角色声音';
  }

  function showCharImage(index) {
    const item = currentImages[index];
    if (!item || !charModalImg) return;
    charModalImg.src = item.src;
    charModalImg.alt = item.label;
    currentFullImage = item.full || item.src;
    charModalImg.dataset.full = currentFullImage;
    $$('.tab-btn', charImageTabs).forEach((b, i) => b.classList.toggle('active', i === index));
  }

  function renderField(index) {
    const f = currentFields[index];
    if (!f || !charInfoBody) return;
    charInfoBody.innerHTML = `
      <h4 class="char-info-title">${escapeHtml(f.label)}</h4>
      ${f.img ? `<img class="detail-info-img" src="${escapeHtml(f.img)}" alt="${escapeHtml(f.label)}" data-full="${escapeHtml(f.img)}">` : ''}
      <p class="char-info-text">${escapeHtml(f.text)}</p>`;
    $$('.tab-btn', charInfoTabs).forEach((b, i) => b.classList.toggle('active', i === index));
    const infoImg = $('.detail-info-img', charInfoBody);
    infoImg?.addEventListener('click', (e) => {
      e.stopPropagation();
      openLightboxData({ src: f.img, full: f.img, title: f.label, desc: f.text, tags: [] });
    });
  }

  function openChar(cardOrId) {
    const card = typeof cardOrId === 'string' ? document.getElementById(cardOrId) : cardOrId;
    if (!card) return;
    const tpl = document.querySelector(`template.char-detail-data[data-target="${card.id}"]`);
    if (!tpl || !charModal) return;
    const frag = tpl.content;
    currentImages = $$('.char-image', frag).map(el => ({ label: el.dataset.label || '设定图', src: el.dataset.src, full: el.dataset.full || el.dataset.src }));
    currentFields = $$('.char-field, .char-material, .char-pattern', frag).map(el => ({
      label: el.dataset.label || '设定信息',
      text: cleanText(el.textContent),
      img: el.dataset.img || ''
    }));
    const nameEl = $('figcaption span', card);
    const roleEl = $('figcaption small', card);
    charModalName.textContent = nameEl ? nameEl.textContent.trim() : card.id;
    charModalRole.textContent = roleEl ? roleEl.textContent.trim() : '';

    charImageTabs.innerHTML = currentImages.map((im, i) => `<button type="button" class="tab-btn${i === 0 ? ' active' : ''}" data-i="${i}">${escapeHtml(im.label)}</button>`).join('');
    $$('.tab-btn', charImageTabs).forEach((btn) => btn.addEventListener('click', () => showCharImage(Number(btn.dataset.i))));
    showCharImage(0);

    charInfoTabs.innerHTML = currentFields.map((f, i) => `<button type="button" class="tab-btn${i === 0 ? ' active' : ''}" data-i="${i}">${escapeHtml(f.label)}</button>`).join('');
    $$('.tab-btn', charInfoTabs).forEach((btn) => btn.addEventListener('click', () => renderField(Number(btn.dataset.i))));
    renderField(0);

    const colorNodes = $$('.char-color', frag);
    const colorHtml = colorNodes.map((c) => {
      const label = cleanText(c.textContent) || (c.dataset.color || '');
      const hex = c.dataset.color || (c.style.background || '#8a734c');
      return `<div class="char-color-swatch"><i style="background:${escapeHtml(hex)}"></i>${escapeHtml(label)}</div>`;
    }).join('');
    charColors.innerHTML = colorHtml || '';
    $('#charColorCard').style.display = colorNodes.length ? '' : 'none';

    const sloganEl = $('.char-slogan', frag);
    charSlogan.textContent = sloganEl ? cleanText(sloganEl.textContent) : '';
    charSlogan.hidden = !charSlogan.textContent;

    const behindEl = $('.char-behind-data', frag);
    if (behindEl) { charBehind.textContent = cleanText(behindEl.textContent); $('#charBehindWrap').hidden = false; }
    else $('#charBehindWrap').hidden = true;

    const voiceEl = $('.char-voice', frag);
    stopVoice();
    voiceAudio = null;
    voiceSrcCurrent = voiceEl ? (voiceEl.dataset.src || '') : '';
    if (voiceSrcCurrent) {
      charVoiceWrap.hidden = false;
      charVoiceNote.textContent = '宣传片原声片段 · ' + (voiceEl.dataset.caption || '点击播放角色对应段落原声');
      charAudioLink.href = new URL(voiceSrcCurrent, document.baseURI).href;
    } else charVoiceWrap.hidden = true;

    charModal.classList.add('open');
    charModal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    charModalBody?.scrollTo(0, 0);
  }

  function closeCharModal() {
    if (!charModal || !charModal.classList.contains('open')) return;
    stopVoice();
    charModal.classList.remove('open');
    charModal.setAttribute('aria-hidden', 'true');
    if (!lightbox.classList.contains('open')) document.body.style.overflow = '';
  }

  document.addEventListener('click', (e) => {
    const card = e.target.closest('.char-card');
    if (card) openChar(card);
    const avatar = e.target.closest('.avatar-card[data-target]');
    if (avatar) openChar(avatar.dataset.target);
  });
  $$('.avatar-card[data-target]').forEach((av) => av.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openChar(av.dataset.target); }
  }));
  $('#closeCharModal')?.addEventListener('click', closeCharModal);
  charModal?.addEventListener('click', (e) => { if (e.target === charModal) closeCharModal(); });
  charModalImg?.addEventListener('click', () => {
    if (!charModalImg.src) return;
    openLightboxData({ src: charModalImg.getAttribute('src'), full: currentFullImage || charModalImg.src, title: charModalImg.alt || charModalName.textContent, desc: '在灯箱中可使用放大、缩小按钮或鼠标滚轮查看细节。', tags: ['角色设定', charModalName.textContent] });
  });

  charVoiceBtn?.addEventListener('click', () => {
    if (!voiceSrcCurrent) return;
    if (!voiceAudio || voiceSrcCurrent !== voiceAudio.dataset.relSrc) {
      voiceAudio = new Audio(voiceSrcCurrent);
      voiceAudio.dataset.relSrc = voiceSrcCurrent;
      voiceAudio.preload = 'auto';
      window.__orbisVoiceAudio = voiceAudio;
      voiceAudio.addEventListener('play', updateBgmDucking); voiceAudio.addEventListener('pause', updateBgmDucking); voiceAudio.addEventListener('ended', updateBgmDucking);
      voiceAudio.addEventListener('ended', () => { charVoiceBtn.textContent = '▶ 重播角色声音'; });
      voiceAudio.addEventListener('error', () => {
        charVoiceNote.textContent = '当前播放未完成，可点击右侧“直接打开音频”试听本地文件。';
      });
    }
    if (voiceAudio.paused) {
      voiceAudio.play().then(() => { charVoiceBtn.textContent = '❚❚ 暂停角色声音'; }).catch(() => {
        charVoiceNote.textContent = '请点击“直接打开音频”用浏览器播放器试听，或再次点击播放按钮。';
      });
    } else {
      voiceAudio.pause();
      charVoiceBtn.textContent = '▶ 继续播放声音';
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (lightbox?.classList.contains('open')) closeLightbox();
    else if (charModal?.classList.contains('open')) closeCharModal();
    else $('#uiSettingsPanel')?.classList.remove('open');
  });

  /* ==================== 场景筛选与地图定位 ==================== */
  const filterBtns = $$('.filter-btn');
  const sceneCards = $$('.scene-card');
  filterBtns.forEach((btn) => btn.addEventListener('click', () => {
    filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
    const f = btn.dataset.filter || 'all';
    sceneCards.forEach((c) => c.classList.toggle('is-filtered', f !== 'all' && c.dataset.cat !== f));
  }));

  function scrollToScene(id) {
    const target = document.getElementById(id);
    if (!target) return;
    filterBtns.forEach((b) => b.classList.toggle('active', b.dataset.filter === 'all'));
    sceneCards.forEach((c) => c.classList.remove('is-filtered'));
    target.scrollIntoView({ behavior: document.body.classList.contains('reduce-motion') ? 'auto' : 'smooth', block: 'center' });
    target.classList.add('map-highlight');
    target.style.borderColor = '#f3d995';
    target.style.boxShadow = '0 0 0 3px rgba(243,217,149,.45), 0 20px 45px rgba(0,0,0,.5)';
    setTimeout(() => { target.style.borderColor = ''; target.style.boxShadow = ''; }, 1800);
  }
  $$('.map-pin').forEach((pin) => pin.addEventListener('click', (e) => {
    e.preventDefault();
    scrollToScene((pin.getAttribute('href') || '').replace('#', ''));
  }));
  $$('.map-legend-link').forEach((link) => link.addEventListener('click', (e) => {
    e.preventDefault();
    scrollToScene((link.getAttribute('href') || '').replace('#', ''));
  }));

  /* ==================== 宣传片时间轴 ==================== */
  const promoVideo = $('#promoVideo');
  $$('.timeline-item[data-seek]').forEach((btn) => btn.addEventListener('click', () => {
    if (!promoVideo) return;
    promoVideo.currentTime = Number(btn.dataset.seek) || 0;
    promoVideo.play().catch(() => {});
    promoVideo.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));

  /* ==================== 界面设置 ==================== */
  const SETTINGS_KEY = 'orbis-medieval-ui-v1';
  const DEFAULTS = {
    accent: '#d1ac62',
    brightness: '1',
    deco: true,
    motion: true,
    particles: true,
    bgmEnabled: true,
    bgmVolume: 35,
    logo: 'assets/world/logo.jpg',
    hero: 'assets/world/hero-bg.jpg',
    bannerWorld: 'assets/world/banner.jpg',
    bannerScenes: 'assets/scenes/banner.jpg',
    bannerCharacters: 'assets/characters/banner.jpg',
    bannerTotems: 'assets/patterns/banner.jpg',
    bannerVideo: 'assets/video/banner.jpg'
  };
  let settings = { ...DEFAULTS };
  try { settings = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch (_) {}

  const bannerSelectors = {
    bannerWorld: '#bannerWorld',
    bannerScenes: '#bannerScenes',
    bannerCharacters: '#bannerCharacters',
    bannerVideo: '#bannerVideo'
  };

  function cssUrl(path) { return `url("${String(path).replace(/"/g, '%22')}")`; }

  function applySettings() {
    document.documentElement.style.setProperty('--primary', settings.accent || DEFAULTS.accent);
    document.documentElement.style.setProperty('--hero-filter', `brightness(${settings.brightness || 1})`);
    document.body.classList.toggle('no-deco', !settings.deco);
    document.body.classList.toggle('reduce-motion', !settings.motion);
    particlesEnabled = settings.particles !== false;
    document.body.classList.toggle('no-particles', !particlesEnabled);

    const logoImg = $('.brand-logo');
    if (logoImg && settings.logo) logoImg.src = settings.logo;
    const heroBg = $('#heroBg');
    if (heroBg && settings.hero) heroBg.style.backgroundImage = `linear-gradient(180deg, rgba(13,12,10,.5), rgba(13,12,10,.56) 46%, rgba(23,20,15,.96)), ${cssUrl(settings.hero)}`;
    Object.keys(bannerSelectors).forEach((key) => {
      const el = $(bannerSelectors[key]);
      if (el && settings[key]) el.style.backgroundImage = cssUrl(settings[key]);
    });
    // 图腾横幅独立映射
    const totemBanner = $('#bannerTotems');
    if (totemBanner && settings.bannerTotems) totemBanner.style.backgroundImage = cssUrl(settings.bannerTotems);

    if ($('#colorPrimary')) $('#colorPrimary').value = settings.accent;
    if ($('#rangeBrightness')) $('#rangeBrightness').value = settings.brightness;
    if ($('#toggleDeco')) $('#toggleDeco').checked = settings.deco;
    if ($('#toggleMotion')) $('#toggleMotion').checked = settings.motion;
    if ($('#toggleParticles')) $('#toggleParticles').checked = particlesEnabled;
    applyBgmSettings();
    applyAmbientGold();
  }

  function saveSettings(message) {
    applySettings();
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      if (message) $('#settingsStatus').textContent = message;
    } catch (_) {
      if (message) $('#settingsStatus').textContent = '本次设置已生效；浏览器本地存储空间不足，刷新后图片可能恢复默认。';
    }
  }

  $('#openSettingsBtn')?.addEventListener('click', () => $('#uiSettingsPanel')?.classList.toggle('open'));
  $('#closeSettingsBtn')?.addEventListener('click', () => $('#uiSettingsPanel')?.classList.remove('open'));
  $('#colorPrimary')?.addEventListener('input', (e) => { settings.accent = e.target.value; saveSettings(); });
  $('#rangeBrightness')?.addEventListener('input', (e) => { settings.brightness = e.target.value; saveSettings(); });
  $('#toggleDeco')?.addEventListener('change', (e) => { settings.deco = e.target.checked; saveSettings(); });
  $('#toggleMotion')?.addEventListener('change', (e) => { settings.motion = e.target.checked; saveSettings(); });
  $('#toggleParticles')?.addEventListener('change', (e) => { settings.particles = e.target.checked; saveSettings(); });
  $('#resetSettingsBtn')?.addEventListener('click', () => {
    settings = { ...DEFAULTS };
    try { localStorage.removeItem(SETTINGS_KEY); } catch (_) {}
    applySettings();
    $('#settingsStatus').textContent = '已恢复网站默认视觉与素材设置。';
  });

  function compressUpload(file, isLogo) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const maxW = isLogo ? 256 : 1800;
        const scale = Math.min(1, maxW / img.width);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(isLogo ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('图片读取失败')); };
      img.src = url;
    });
  }

  const fileBindings = [
    ['#fileLogo', 'logo', true],
    ['#fileHero', 'hero', false],
    ['#fileBannerWorld', 'bannerWorld', false],
    ['#fileBannerScenes', 'bannerScenes', false],
    ['#fileBannerCharacters', 'bannerCharacters', false],
    ['#fileBannerTotems', 'bannerTotems', false],
    ['#fileBannerVideo', 'bannerVideo', false]
  ];
  fileBindings.forEach(([sel, key, isLogo]) => {
    $(sel)?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      $('#settingsStatus').textContent = '正在载入本地图片……';
      try { settings[key] = await compressUpload(file, isLogo); saveSettings('已更换并尝试保存到本地设置。'); }
      catch (_) { $('#settingsStatus').textContent = '图片载入失败，请换一张 JPG 或 PNG 图片。'; }
    });
  });


  /* ==================== 非首页羊皮纸背景切换 ==================== */
  const subBackdrop = $('#subpageBackdrop');
  const heroSection = $('.hero');
  function syncSubpageBackdrop() {
    if (!subBackdrop) return;
    const heroH = heroSection ? heroSection.offsetHeight : window.innerHeight;
    const show = window.scrollY >= Math.max(140, heroH - 130);
    subBackdrop.classList.toggle('visible', show);
    document.body.classList.toggle('past-home', show);
  }
  window.addEventListener('scroll', syncSubpageBackdrop, { passive: true });
  window.addEventListener('resize', syncSubpageBackdrop, { passive: true });
  syncSubpageBackdrop();

  /* ==================== 四周少量金色粒子 ==================== */
  const ambientGold = $('#ambientGold');
  let ambientBuilt = false;
  function buildAmbientGold() {
    if (!ambientGold || ambientBuilt) return;
    ambientBuilt = true;
    let seed = 20261227;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    // 左右各 7 颗、上下各 6 颗，共 26 颗少量金粉，只停留在屏幕四周边缘
    const configs = [];
    for (let i = 0; i < 7; i++) configs.push({ side: 'left', pos: 10 + rnd() * 80 + '%' });
    for (let i = 0; i < 7; i++) configs.push({ side: 'right', pos: 10 + rnd() * 80 + '%' });
    for (let i = 0; i < 6; i++) configs.push({ side: 'top', pos: 6 + rnd() * 88 + '%' });
    for (let i = 0; i < 6; i++) configs.push({ side: 'bottom', pos: 6 + rnd() * 88 + '%' });
    configs.forEach((cfg) => {
      const s = document.createElement('span');
      s.className = 'edge-mote';
      const inset = (8 + rnd() * 22).toFixed(1) + 'px';
      if (cfg.side === 'left') { s.style.left = inset; s.style.top = cfg.pos; }
      if (cfg.side === 'right') { s.style.right = inset; s.style.top = cfg.pos; }
      if (cfg.side === 'top') { s.style.top = (80 + rnd() * 22).toFixed(0) + 'px'; s.style.left = cfg.pos; }
      if (cfg.side === 'bottom') { s.style.bottom = inset; s.style.left = cfg.pos; }
      const size = (2.6 + rnd() * 2.8).toFixed(1) + 'px';
      s.style.width = size; s.style.height = size;
      s.style.setProperty('--dur', (7 + rnd() * 7).toFixed(1) + 's');
      s.style.setProperty('--delay', (-rnd() * 10).toFixed(1) + 's');
      s.style.setProperty('--dx', ((rnd() - 0.5) * 22).toFixed(0) + 'px');
      ambientGold.appendChild(s);
    });
  }
  function applyAmbientGold() {
    if (particlesEnabled) buildAmbientGold();
  }

  /* ==================== 背景音乐与音量控制 ==================== */
  var bgmAudio = $('#bgmAudio');
  let bgmPlayRequest = null;
  function setBgmStatus(text) { const el = $('#bgmStatusText'); if (el) el.textContent = text; }
  function updateBgmDucking() {
    if (!bgmAudio) return;
    const base = Math.min(100, Math.max(0, Number(settings.bgmVolume ?? 35))) / 100;
    const voiceObj = window.__orbisVoiceAudio;
    const voicePlaying = !!(voiceObj && !voiceObj.paused && !voiceObj.ended);
    const otherPlaying = voicePlaying || $$('audio, video').some((el) => el !== bgmAudio && !el.paused && !el.ended && !el.muted);
    bgmAudio.volume = Math.min(1, Math.max(0, otherPlaying ? base * 0.25 : base));
  }
  function tryPlayBgm(fromGesture) {
    if (!bgmAudio || settings.bgmEnabled === false) return Promise.resolve(false);
    if (bgmPlayRequest) return bgmPlayRequest;
    bgmPlayRequest = bgmAudio.play().then(() => {
      setBgmStatus('音乐播放中');
      const btn = $('#bgmToggleBtn'); if (btn) btn.textContent = '暂停音乐';
      bgmPlayRequest = null;
      return true;
    }).catch(() => {
      bgmPlayRequest = null;
      setBgmStatus(fromGesture ? '音乐暂不可用' : '点击页面任意处开启');
      return false;
    });
    return bgmPlayRequest;
  }
  function applyBgmSettings() {
    if (!bgmAudio) return;
    const enabled = settings.bgmEnabled !== false;
    const vol = Math.round(Math.min(100, Math.max(0, Number(settings.bgmVolume ?? 35))));
    if ($('#toggleBgm')) $('#toggleBgm').checked = enabled;
    if ($('#rangeBgmVolume')) $('#rangeBgmVolume').value = String(vol);
    if ($('#bgmVolumeValue')) $('#bgmVolumeValue').textContent = vol + '%';
    updateBgmDucking();
    if (enabled) {
      tryPlayBgm(false);
    } else {
      bgmAudio.pause();
      setBgmStatus('背景音乐已关闭');
      if ($('#bgmToggleBtn')) $('#bgmToggleBtn').textContent = '播放音乐';
    }
  }
  function unlockBgmOnGesture() {
    if (settings.bgmEnabled !== false && bgmAudio && bgmAudio.paused) tryPlayBgm(true);
  }
  document.addEventListener('pointerdown', unlockBgmOnGesture, { capture: true, passive: true });
  document.addEventListener('keydown', (e) => { if (!e.repeat) unlockBgmOnGesture(); }, { capture: true });

  $('#toggleBgm')?.addEventListener('change', (e) => {
    settings.bgmEnabled = e.target.checked;
    saveSettings(settings.bgmEnabled ? '背景音乐已开启。' : '背景音乐已关闭。');
  });
  $('#rangeBgmVolume')?.addEventListener('input', (e) => {
    settings.bgmVolume = Number(e.target.value);
    settings.bgmEnabled = settings.bgmVolume > 0 ? settings.bgmEnabled : settings.bgmEnabled;
    saveSettings();
    $('#settingsStatus').textContent = '背景音乐音量：' + Math.round(settings.bgmVolume) + '%';
  });
  $('#bgmToggleBtn')?.addEventListener('click', () => {
    if (!bgmAudio) return;
    if (settings.bgmEnabled !== false && !bgmAudio.paused) {
      settings.bgmEnabled = false;
    } else {
      settings.bgmEnabled = true;
      tryPlayBgm(true);
    }
    saveSettings();
  });
  bgmAudio?.addEventListener('loadedmetadata', () => {
    window.orbisBgmReady = true;
  });
  bgmAudio?.addEventListener('error', () => {
    window.orbisBgmError = true;
    setBgmStatus('音乐文件加载失败');
  });
  document.addEventListener('play', (e) => { if (e.target !== bgmAudio) setTimeout(updateBgmDucking, 0); }, true);
  document.addEventListener('pause', (e) => { if (e.target !== bgmAudio) setTimeout(updateBgmDucking, 0); }, true);
  document.addEventListener('ended', (e) => { if (e.target !== bgmAudio) setTimeout(updateBgmDucking, 0); }, true);

  applySettings();
  syncSubpageBackdrop();
  window.orbisSite = { openCharacter: openChar, version: '2.0-orbis-parchment' };
})();
