const LANGUAGES = [
  { code: 'ar', label: 'العربية', short: 'العربية' },
  { code: 'en', label: 'الإنجليزية (English)', short: 'EN' },
  { code: 'fr', label: 'الفرنسية (Français)', short: 'FR' },
  { code: 'de', label: 'الألمانية (Deutsch)', short: 'DE' },
  { code: 'es', label: 'الإسبانية (Español)', short: 'ES' },
  { code: 'it', label: 'الإيطالية (Italiano)', short: 'IT' },
  { code: 'pt', label: 'البرتغالية (Português)', short: 'PT' },
  { code: 'tr', label: 'التركية (Türkçe)', short: 'TR' },
  { code: 'ru', label: 'الروسية (Русский)', short: 'RU' },
  { code: 'hi', label: 'الهندية (हिन्दी)', short: 'HI' },
  { code: 'ja', label: 'اليابانية (日本語)', short: 'JA' },
  { code: 'ko', label: 'الكورية (한국어)', short: 'KO' },
  { code: 'zh', label: 'الصينية (中文)', short: 'ZH' },
  { code: 'id', label: 'الإندونيسية (Bahasa Indonesia)', short: 'ID' },
  { code: 'ur', label: 'الأردية (اردو)', short: 'UR' },
  { code: 'fa', label: 'الفارسية (فارسی)', short: 'FA' },
  { code: 'nl', label: 'الهولندية (Nederlands)', short: 'NL' },
  { code: 'pl', label: 'البولندية (Polski)', short: 'PL' },
  { code: 'sv', label: 'السويدية (Svenska)', short: 'SV' }
];

const LOCAL_VOICE_ENGINES = [
  {
    id: 'piper',
    name: 'Piper TTS (محلي مجاني)',
    langs: ['ar', 'en', 'fr', 'de', 'es', 'it', 'pt', 'ru', 'tr', 'zh', 'nl', 'pl', 'sv']
  },
  {
    id: 'kokoro',
    name: 'Kokoro TTS (محلي مجاني)',
    langs: ['en', 'fr', 'es', 'it', 'pt', 'hi', 'ja', 'zh']
  },
  {
    id: 'edge-tts',
    name: 'Edge TTS (مجاني متعدد اللغات)',
    langs: ['ar', 'en', 'fr', 'de', 'es', 'it', 'pt', 'tr', 'ru', 'hi', 'ja', 'ko', 'zh', 'id', 'ur', 'fa', 'nl', 'pl', 'sv']
  }
];

const PIPELINE_STAGES = [
  { num: 1, title: 'الأسئلة التوضيحية', desc: 'تحديد زاوية الحلقة والجمهور والأسئلة التي يجب الإجابة عنها.' },
  { num: 2, title: 'العناوين المقترحة', desc: 'توليد واختيار عنوان جذاب متوافق مع أسلوب المسار.' },
  { num: 3, title: 'برومبت الصورة المصغرة', desc: 'صياغة وصف الصورة المصغرة وتباين العناصر البصرية.' },
  { num: 4, title: 'السكربت والتقييم', desc: 'كتابة النص السردي وفحص الإيقاع وجودة الجمل الافتتاحية.' },
  { num: 5, title: 'لوحة القصة والموافقة', desc: 'تقسيم النص إلى مشاهد ولقطات واعتماد التسلسل قبل الإنتاج.' },
  { num: 6, title: 'اللغة والصوت', desc: 'اختيار لغة الإخراج ومصدر الصوت (محلي / API / ملف خارجي).' },
  { num: 7, title: 'الأبعاد (عمودي / أفقي)', desc: 'تأكيد قالب الإخراج 16:9 أو 9:16 وتنسيق النصوص على الشاشة.' },
  { num: 8, title: 'الإنتاج والتجميع', desc: 'توليد المشاهد ودمج الصوت والترجمة عبر FFmpeg و Hyperframes.' },
  { num: 9, title: 'المراجعة النهائية', desc: 'معاينة الفيديو الناتج والتحقق من التزامن البصري والصوتي.' },
  { num: 10, title: 'النشر اليدوي', desc: 'تجهيز ملف الفيديو والوصف والوسوم للنشر اليدوي الآمن.' },
  { num: 11, title: 'التقييم وذاكرة الإخفاقات', desc: 'تسجيل الملاحظات وما نجح أو فشل في errors.json لتحسين الحلقات القادمة.' }
];

const state = {
  currentView: 'home',
  tracks: [],
  activeTrackId: null,
  settings: null,
  tools: [],
  trackErrors: [],
  createCoverDataUrl: '',
  createSelectedTools: ['ffmpeg', 'hyperframes', 'piper'],
  chatHistory: [],
  isScanning: false,
  installingId: null,
  pendingConfirmToolId: null
};

let toastTimer = null;

function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3200);
}

function escapeHtml(str) {
  return String(str || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function resolveLangCode(langString) {
  const lower = String(langString || '').trim().toLowerCase();
  const match = LANGUAGES.find(
    (l) => l.code === lower || l.label.toLowerCase() === lower || lower.includes(l.label.split(' ')[0].toLowerCase())
  );
  return match ? match.code : 'custom';
}

function resolveLangShortBadge(langString) {
  const code = resolveLangCode(langString);
  const found = LANGUAGES.find((l) => l.code === code);
  return found ? found.short : langString || 'AR';
}

function populateLanguageDropdown(selectEl, searchValue, currentValue) {
  const q = String(searchValue || '').trim().toLowerCase();
  const filtered = LANGUAGES.filter(
    (l) => !q || l.label.toLowerCase().includes(q) || l.code.includes(q)
  );
  let optionsHtml = filtered
    .map((l) => `<option value="${escapeHtml(l.label)}">${escapeHtml(l.label)}</option>`)
    .join('');

  if (q && !filtered.some((l) => l.label.toLowerCase() === q)) {
    optionsHtml = `<option value="${escapeHtml(searchValue.trim())}">لغة مخصصة: ${escapeHtml(searchValue.trim())}</option>${optionsHtml}`;
  }
  selectEl.innerHTML = optionsHtml || `<option value="${escapeHtml(currentValue || 'العربية')}">${escapeHtml(currentValue || 'العربية')}</option>`;
  if (currentValue && [...selectEl.options].some((o) => o.value === currentValue)) {
    selectEl.value = currentValue;
  }
}

function setView(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.view').forEach((el) => el.classList.remove('active'));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function makeSampleFrameDataUrl(title, isPortrait) {
  const w = isPortrait ? 360 : 640;
  const h = isPortrait ? 640 : 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#0f172a"/>
        <stop offset="100%" stop-color="#1e3a8a"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <path d="M40 ${h / 2} Q ${w / 4} ${h / 2 - 42}, ${w / 2} ${h / 2} T ${w - 40} ${h / 2}" stroke="#60a5fa" stroke-width="4" fill="none" opacity="0.75"/>
    <text x="50%" y="${h / 2 + 6}" fill="#ffffff" font-family="sans-serif" font-size="22" font-weight="bold" text-anchor="middle">${escapeHtml(title)}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function renderHome() {
  const grid = document.getElementById('tracks-grid');
  if (!state.tracks.length) {
    grid.innerHTML = `
      <div class="panel-card">
        <h2 class="section-title">لا توجد مسارات بعد</h2>
        <p class="page-desc">انقر على "+ مسار جديد" لبدء أول مسار إنتاج.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = state.tracks
    .map((track) => {
      const langBadge = resolveLangShortBadge(track.language);
      const firstVideo = (track.videos || [])[0];
      const durationText = firstVideo ? firstVideo.duration : track.orientation.includes('9:16') ? '9:16' : '16:9';
      const coverHtml = track.coverImage
        ? `<img src="${escapeHtml(track.coverImage)}" alt="${escapeHtml(track.name)}" />`
        : `<div class="track-cover-wave">
             <svg width="82%" height="58" viewBox="0 0 260 60" fill="none">
               <path d="M4 30 H34 L42 14 L50 46 L58 8 L66 52 L74 22 L82 38 L92 30 H120 L128 10 L136 50 L144 18 L152 44 L160 28 H194 L202 12 L210 48 L218 22 L226 30 H256" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>
             </svg>
           </div>`;

      const chipsHtml = (track.tools || [])
        .slice(0, 4)
        .map((toolId) => `<span class="tool-chip">${escapeHtml(toolId)}</span>`)
        .join('');

      return `
        <article class="track-card">
          <button type="button" class="track-cover-btn" data-open-track="${escapeHtml(track.id)}">
            <div class="track-cover">
              ${coverHtml}
              <span class="lang-tag-overlay">${escapeHtml(langBadge)}</span>
              <span class="duration-overlay">${escapeHtml(durationText)}</span>
            </div>
          </button>
          <div class="track-card-body">
            <h3 class="track-card-title" data-open-track="${escapeHtml(track.id)}">${escapeHtml(track.name)}</h3>
            <div class="track-card-meta">${escapeHtml(track.language)} · ${escapeHtml(track.orientation)}</div>
            <div class="tool-chips">${chipsHtml}</div>
            <div class="track-card-actions">
              <button type="button" class="btn btn-secondary btn-md" data-open-track="${escapeHtml(track.id)}">فتح المسار</button>
              <button type="button" class="btn btn-ghost" data-scan-track="${escapeHtml(track.id)}">فحص أدواته</button>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-open-track]').forEach((el) => {
    el.addEventListener('click', () => openTrack(el.getAttribute('data-open-track')));
  });
  grid.querySelectorAll('[data-scan-track]').forEach((el) => {
    el.addEventListener('click', () => {
      const tid = el.getAttribute('data-scan-track');
      setView('tools');
      renderToolsFilterDropdowns(tid);
      renderTools();
    });
  });
}

function renderTrackVoiceUI(track) {
  const langSelect = document.getElementById('track-lang-select');
  const langSearch = document.getElementById('track-lang-search');
  populateLanguageDropdown(langSelect, langSearch.value, track.language);

  const langCode = resolveLangCode(track.language);
  const supportedLocal = LOCAL_VOICE_ENGINES.filter(
    (eng) => langCode === 'custom' || eng.langs.includes(langCode)
  );

  const vc = track.voiceConfig || { source: 'local', localTool: 'piper', preprocess: false, externalAudioName: '' };
  const sourcesEl = document.getElementById('voice-source-options');

  sourcesEl.innerHTML = `
    <label class="voice-option-card ${vc.source === 'local' ? 'active' : ''}">
      <input type="radio" name="voice-source" value="local" ${vc.source === 'local' ? 'checked' : ''} />
      <div>
        <strong>1. أدوات محلية مجانية</strong>
        <div class="page-desc">${
          supportedLocal.length
            ? `المتوافق مع اللغة: ${supportedLocal.map((e) => e.name).join(' / ')}`
            : 'لا توجد أداة محلية مصنفة لهذه اللغة — يمكنك استخدام صوت API أو ملف خارجي.'
        }</div>
      </div>
    </label>
    <label class="voice-option-card ${vc.source === 'api' ? 'active' : ''}">
      <input type="radio" name="voice-source" value="api" ${vc.source === 'api' ? 'checked' : ''} />
      <div>
        <strong>2. صوت عبر API (${escapeHtml(state.settings?.ttsProvider || 'gemini')} · ${escapeHtml(state.settings?.ttsModel || 'gemini-2.5-flash-preview-tts')})</strong>
        <div class="page-desc">يستخدم المفتاح المحفوظ في الإعدادات ويدعم جميع اللغات تقريباً.</div>
      </div>
    </label>
    <label class="voice-option-card ${vc.source === 'external' ? 'active' : ''}">
      <input type="radio" name="voice-source" value="external" ${vc.source === 'external' ? 'checked' : ''} />
      <div>
        <strong>3. ملف صوتي خارجي (رفع من جهازك)</strong>
        <div class="page-desc">استخدم تعليقاً صوتياً مسجلاً خارج التطبيق.</div>
      </div>
    </label>
  `;

  const detailsEl = document.getElementById('voice-source-details');
  let extraHtml = '';

  if (vc.source === 'local') {
    extraHtml += `
      <div class="field-group">
        <label class="field-label">محرك النطق المحلي للغة المختارة</label>
        <select id="select-local-voice-tool" class="input">
          ${
            supportedLocal.length
              ? supportedLocal
                  .map(
                    (e) =>
                      `<option value="${e.id}" ${vc.localTool === e.id ? 'selected' : ''}>${escapeHtml(e.name)}</option>`
                  )
                  .join('')
              : '<option value="">لا يوجد محرك محلي متوافق لهذه اللغة</option>'
          }
        </select>
      </div>
    `;
  } else if (vc.source === 'external') {
    extraHtml += `
      <div class="field-group">
        <label class="field-label">رفع ملف صوتي (MP3 / WAV / M4A)</label>
        <input id="input-external-audio" type="file" accept="audio/*" class="input" />
        ${vc.externalAudioName ? `<div class="page-desc">الملف المختار: ${escapeHtml(vc.externalAudioName)}</div>` : ''}
      </div>
    `;
  }

  const preprocessLabel =
    langCode === 'ar'
      ? 'تفعيل التشكيل العربي التلقائي للنص قبل النطق (اختياري)'
      : langCode === 'en'
        ? 'تفعيل وسوم التعبير الإنجليزية [pause] / [emphasis] (اختياري)'
        : 'معالجة مسبقة اختيارية للنص قبل التوليد الصوتي';

  extraHtml += `
    <label class="toggle-row">
      <div>
        <div class="field-label">${preprocessLabel}</div>
        <div class="page-desc">اتركه مغلقاً إذا أردت تخطي المعالجة المسبقة والنطق مباشرة.</div>
      </div>
      <input id="toggle-voice-preprocess" type="checkbox" class="switch-input" ${vc.preprocess ? 'checked' : ''} />
    </label>
  `;
  detailsEl.innerHTML = extraHtml;

  sourcesEl.querySelectorAll('input[name="voice-source"]').forEach((radio) => {
    radio.addEventListener('change', async () => {
      const nextVc = { ...vc, source: radio.value };
      const updated = await window.toolAPI.updateTrack(track.id, { voiceConfig: nextVc });
      state.tracks = await window.toolAPI.getTracks();
      renderTrackVoiceUI(updated);
    });
  });

  const localSel = document.getElementById('select-local-voice-tool');
  if (localSel) {
    localSel.addEventListener('change', async () => {
      const nextVc = { ...vc, localTool: localSel.value };
      await window.toolAPI.updateTrack(track.id, { voiceConfig: nextVc });
      state.tracks = await window.toolAPI.getTracks();
    });
  }

  const extAudio = document.getElementById('input-external-audio');
  if (extAudio) {
    extAudio.addEventListener('change', async () => {
      const file = extAudio.files?.[0];
      if (!file) return;
      const nextVc = { ...vc, externalAudioName: file.name };
      const updated = await window.toolAPI.updateTrack(track.id, { voiceConfig: nextVc });
      state.tracks = await window.toolAPI.getTracks();
      renderTrackVoiceUI(updated);
      showToast(`تم ربط الملف الصوتي: ${file.name}`);
    });
  }

  const prepToggle = document.getElementById('toggle-voice-preprocess');
  if (prepToggle) {
    prepToggle.addEventListener('change', async () => {
      const nextVc = { ...vc, preprocess: prepToggle.checked };
      await window.toolAPI.updateTrack(track.id, { voiceConfig: nextVc });
      state.tracks = await window.toolAPI.getTracks();
    });
  }
}

async function openTrack(trackId) {
  const track = state.tracks.find((t) => t.id === trackId);
  if (!track) return;
  state.activeTrackId = track.id;

  document.getElementById('track-view-name').textContent = track.name;
  document.getElementById('track-view-meta').textContent = `${track.language} · ${track.orientation}`;

  const heroMedia = track.coverImage
    ? `<img src="${escapeHtml(track.coverImage)}" alt="${escapeHtml(track.name)}" />`
    : `<div class="track-cover-wave"><span style="color:#94a3b8;font-size:13px">${escapeHtml(track.orientation)}</span></div>`;

  const toolChips = (track.tools || [])
    .map((id) => `<span class="tool-chip">${escapeHtml(id)}</span>`)
    .join('');

  document.getElementById('track-hero').innerHTML = `
    <div class="track-hero-media">${heroMedia}</div>
    <div class="track-hero-info">
      <h1>${escapeHtml(track.name)}</h1>
      <p>${escapeHtml(track.styleDescription || 'لم يُضف وصف أسلوب بعد.')}</p>
      ${track.topicDirection ? `<p><strong>اتجاه الموضوع:</strong> ${escapeHtml(track.topicDirection)}</p>` : ''}
      <div class="tool-chips">${toolChips}</div>
    </div>
  `;

  // قائمة الفيديوهات داخل المسار + زر حذف الفيديو
  const videosEl = document.getElementById('track-videos-list');
  const videos = track.videos || [];
  if (!videos.length) {
    videosEl.innerHTML = `<p class="page-desc">لا توجد فيديوهات مسجلة في هذا المسار بعد. أول فيديو ستنشئه سيصبح غلاف المسار تلقائياً.</p>`;
  } else {
    videosEl.innerHTML = videos
      .map(
        (v, idx) => `
          <div class="video-row">
            <div class="row-actions">
              <div class="video-thumb-mini">
                ${v.thumbnailDataUrl ? `<img src="${escapeHtml(v.thumbnailDataUrl)}" alt="${escapeHtml(v.title)}" />` : ''}
              </div>
              <div>
                <strong>${escapeHtml(v.title)}</strong>
                <div class="page-desc">المدة: ${escapeHtml(v.duration)} ${idx === 0 ? '· (مصدر الغلاف التلقائي)' : ''}</div>
              </div>
            </div>
            <button type="button" class="btn btn-danger btn-md" data-delete-video="${escapeHtml(v.id)}">حذف الفيديو</button>
          </div>
        `
      )
      .join('');

    videosEl.querySelectorAll('[data-delete-video]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const videoId = btn.getAttribute('data-delete-video');
        if (!window.confirm('هل تريد حذف هذا الفيديو وملفاته من القرص نهائياً وتحديث غلاف المسار؟')) {
          return;
        }
        await window.toolAPI.deleteTrackVideo(track.id, videoId);
        state.tracks = await window.toolAPI.getTracks();
        showToast('تم حذف الفيديو وملفاته وتحديث الغلاف.');
        openTrack(track.id);
      });
    });
  }

  renderTrackVoiceUI(track);

  // ذاكرة أخطاء المسار
  state.trackErrors = await window.toolAPI.getErrors(track.id);
  const errEl = document.getElementById('track-errors-list');
  if (!state.trackErrors.length) {
    errEl.innerHTML = `<p class="page-desc">لا توجد أخطاء مسجلة لهذا المسار.</p>`;
  } else {
    errEl.innerHTML = state.trackErrors
      .map(
        (e) => `
          <div class="error-item">
            <div><strong>المحاولة:</strong> ${escapeHtml(e.whatTried)}</div>
            <div><strong>السبب:</strong> ${escapeHtml(e.cause)}</div>
            ${e.fixThatWorked ? `<div><strong>الحل:</strong> ${escapeHtml(e.fixThatWorked)}</div>` : ''}
          </div>
        `
      )
      .join('');
  }

  // المراحل الـ 11
  const stagesEl = document.getElementById('pipeline-stages');
  stagesEl.innerHTML = PIPELINE_STAGES.map(
    (st) => `
      <div class="stage-card">
        <div class="stage-info">
          <div class="stage-num">${String(st.num).padStart(2, '0')}</div>
          <div>
            <h3 class="stage-title">${escapeHtml(st.title)}</h3>
            <p class="stage-desc">${escapeHtml(st.desc)}</p>
          </div>
        </div>
        <div class="stage-actions">
          <button type="button" class="btn btn-primary btn-md" data-stage-action="approve" data-stage="${st.num}">اعتماد</button>
          <button type="button" class="btn btn-secondary btn-md" data-stage-action="adjust" data-stage="${st.num}">تعديل</button>
        </div>
      </div>
    `
  ).join('');

  stagesEl.querySelectorAll('[data-stage-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const actionLabel = btn.getAttribute('data-stage-action') === 'approve' ? 'اعتماد' : 'تعديل';
      showToast(`المرحلة ${btn.getAttribute('data-stage')}: زر "${actionLabel}" جاهز هيكلياً.`);
    });
  });

  setView('track');
}

function resetCreateForm() {
  document.getElementById('create-track-form').reset();
  state.createCoverDataUrl = '';
  document.getElementById('cover-preview-wrap').innerHTML =
    'إذا تركته فارغاً سيُستخدم إطار أول فيديو في المسار كغلاف تلقائي.';
  populateLanguageDropdown(document.getElementById('input-track-language'), '', 'العربية');

  const checklistEl = document.getElementById('create-tools-checklist');
  checklistEl.innerHTML = state.tools
    .filter((t) => t.enabled !== false)
    .map(
      (t) => `
        <label class="tool-check-item">
          <input type="checkbox" value="${escapeHtml(t.id)}" ${
            state.createSelectedTools.includes(t.id) ? 'checked' : ''
          } />
          <span>${escapeHtml(t.name)}</span>
        </label>
      `
    )
    .join('');
}

function statusArabicLabel(status) {
  if (status === 'found') return 'موجود';
  if (status === 'missing') return 'غير موجود';
  if (status === 'failed') return 'فشل الفحص';
  return 'لم يُفحص';
}

function renderToolsFilterDropdowns(selectedTrackId = 'all') {
  const trackFilter = document.getElementById('filter-tools-track');
  trackFilter.innerHTML =
    `<option value="all">جميع الأدوات (${state.tools.length})</option>` +
    state.tracks
      .map((t) => `<option value="${escapeHtml(t.id)}">أدوات مسار: ${escapeHtml(t.name)}</option>`)
      .join('');
  trackFilter.value = selectedTrackId;
}

function renderTools() {
  const trackId = document.getElementById('filter-tools-track').value || 'all';
  const category = document.getElementById('filter-tools-category').value || 'all';
  const searchQ = document.getElementById('filter-tools-search').value.trim().toLowerCase();

  let filtered = [...state.tools];
  if (trackId !== 'all') {
    const tr = state.tracks.find((t) => t.id === trackId);
    const needed = new Set(tr?.tools || []);
    filtered = filtered.filter((t) => needed.has(t.id));
  }
  if (category !== 'all') {
    filtered = filtered.filter((t) => t.category === category);
  }
  if (searchQ) {
    filtered = filtered.filter(
      (t) =>
        t.name.toLowerCase().includes(searchQ) ||
        t.id.toLowerCase().includes(searchQ) ||
        (t.description || '').toLowerCase().includes(searchQ)
    );
  }

  const foundCount = state.tools.filter((t) => t.status === 'found').length;
  const missingCount = state.tools.filter((t) => t.status === 'missing').length;
  const failedCount = state.tools.filter((t) => t.status === 'failed').length;

  document.getElementById('tools-summary').innerHTML = `
    <span>المعروض: <strong class="mono">${filtered.length}</strong></span>
    <span>·</span>
    <span>موجود: <strong class="mono">${foundCount}</strong></span>
    <span>·</span>
    <span>ناقص: <strong class="mono">${missingCount}</strong></span>
    <span>·</span>
    <span>فشل: <strong class="mono">${failedCount}</strong></span>
  `;

  const rescanBtn = document.getElementById('btn-rescan-tools');
  rescanBtn.disabled = state.isScanning || Boolean(state.installingId);
  rescanBtn.textContent = state.isScanning ? 'جارٍ الفحص...' : 'إعادة الفحص';

  const list = document.getElementById('tools-list');
  list.innerHTML = filtered
    .map((tool) => {
      const isFound = tool.status === 'found';
      const isPaidOptional = tool.category === 'paid-optional';
      const isDisabled = isPaidOptional && tool.enabled === false;
      const needsText = tool.needs && tool.needs.length ? tool.needs.join('، ') : 'لا يوجد';

      let actionHtml = '';
      if (isFound) {
        actionHtml = `<button type="button" class="btn btn-ghost" disabled>مثبت مسبقاً</button>`;
      } else if (!tool.install) {
        actionHtml = tool.repo_url
          ? `<button type="button" class="btn btn-secondary btn-md" data-open-repo="${escapeHtml(tool.repo_url)}">فتح صفحة المستودع</button>`
          : `<span class="tool-verify-tag">يتطلب تحققاً</span>`;
      } else {
        actionHtml = `<button type="button" class="btn btn-primary btn-md" data-prepare-download="${escapeHtml(tool.id)}" ${
          state.installingId || isDisabled ? 'disabled' : ''
        }>تنزيل</button>`;
      }

      return `
        <article class="tool-row ${isDisabled ? 'is-disabled' : ''}">
          <div class="tool-main">
            <div class="tool-head">
              <span class="tool-name">${escapeHtml(tool.name)}</span>
              <span class="tool-cat">${escapeHtml(tool.category)}</span>
              <span class="tool-status ${escapeHtml(tool.status || 'unknown')}">${statusArabicLabel(tool.status)}</span>
              ${tool.verify ? '<span class="tool-verify-tag">تحقق (verify)</span>' : ''}
              ${isDisabled ? '<span class="tool-verify-tag">معطّل افتراضياً</span>' : ''}
            </div>
            <p class="page-desc">${escapeHtml(tool.description)}</p>
            <div class="tool-meta">
              <span>التكلفة: ${escapeHtml(tool.cost)}</span>
              <span>·</span>
              <span>الرخصة: ${escapeHtml(tool.license)}</span>
              <span>·</span>
              <span>المتطلبات: ${escapeHtml(needsText)}</span>
            </div>
            <div class="tool-cmd">detect: ${escapeHtml(tool.detect)}</div>
            ${tool.output ? `<div class="tool-cmd">النتيجة: ${escapeHtml(tool.output)}</div>` : ''}
          </div>
          <div class="tool-actions">
            ${actionHtml}
            ${
              isPaidOptional
                ? `<label class="tool-check-item">
                     <input type="checkbox" data-toggle-tool="${escapeHtml(tool.id)}" ${tool.enabled ? 'checked' : ''} />
                     <span>${tool.enabled ? 'مفعّل' : 'تفعيل الأداة'}</span>
                   </label>`
                : ''
            }
          </div>
        </article>
      `;
    })
    .join('');

  list.querySelectorAll('[data-prepare-download]').forEach((btn) => {
    btn.addEventListener('click', () => openDownloadConfirmDialog(btn.getAttribute('data-prepare-download')));
  });
  list.querySelectorAll('[data-open-repo]').forEach((btn) => {
    btn.addEventListener('click', () => window.toolAPI.openExternalUrl(btn.getAttribute('data-open-repo')));
  });
  list.querySelectorAll('[data-toggle-tool]').forEach((chk) => {
    chk.addEventListener('change', async () => {
      state.tools = await window.toolAPI.toggleToolEnabled(chk.getAttribute('data-toggle-tool'), chk.checked);
      renderTools();
    });
  });

  document.getElementById('chat-tools-hint').textContent = `المتوفر: ${foundCount}/${state.tools.length} · قاعدة الجودة أولاً`;
}

async function openDownloadConfirmDialog(toolId) {
  try {
    showToast('جارٍ قراءة حجم الحزمة ومساحة القرص...');
    const info = await window.toolAPI.prepareInstall(toolId);
    state.pendingConfirmToolId = toolId;

    const accuracyLabel =
      info.sizeAccuracy === 'confirmed'
        ? 'مؤكد (confirmed)'
        : info.sizeAccuracy === 'estimate'
          ? 'تقديري (estimate)'
          : 'غير معروف (unknown)';

    const depsText =
      info.extraDependencies && info.extraDependencies.length
        ? info.extraDependencies.join('، ')
        : 'لا توجد متطلبات ناقصة إضافية';

    document.getElementById('confirm-download-body').innerHTML = `
      <div class="info-line"><span>اسم الأداة</span><strong>${escapeHtml(info.name)}</strong></div>
      <div class="info-line"><span>حجم التنزيل (${accuracyLabel})</span><strong class="mono">${escapeHtml(info.sizeText)}</strong></div>
      <div class="info-line"><span>المساحة المتوفرة على القرص</span><strong class="mono">${escapeHtml(info.freeDiskText)}</strong></div>
      <div class="info-line"><span>الاعتماديات الإضافية</span><span>${escapeHtml(depsText)}</span></div>
      <div class="field-group">
        <span class="field-label">الأمر الذي سيتم تنفيذه:</span>
        <div class="tool-cmd">${escapeHtml(info.command)}</div>
      </div>
    `;

    document.getElementById('modal-confirm-download').hidden = false;
  } catch (err) {
    showToast(err.message || 'تعذر تجهيز نافذة التنزيل.');
  }
}

async function startConfirmedDownload() {
  const toolId = state.pendingConfirmToolId;
  document.getElementById('modal-confirm-download').hidden = true;
  if (!toolId || state.installingId) return;

  state.installingId = toolId;
  document.getElementById('install-progress-wrap').hidden = false;
  document.getElementById('btn-cancel-install').hidden = false;
  renderTools();

  const logEl = document.getElementById('install-log-output');
  logEl.textContent += `\n--- [${toolId}] ---\n`;
  logEl.scrollTop = logEl.scrollHeight;

  try {
    const res = await window.toolAPI.installTool(toolId);
    if (res?.tools) state.tools = res.tools;
    if (res?.cancelled) showToast('تم إلغاء التنزيل.');
    else if (res?.skipped) showToast('الأداة موجودة بالفعل — تم التخطي.');
    else if (res?.ok) showToast('تم التنزيل والتثبيت بنجاح.');
    else showToast('فشل التنزيل — تم تسجيل الخطأ في errors.json.');
  } catch (err) {
    logEl.textContent += `\n[خطأ]: ${err.message}\n`;
  } finally {
    state.installingId = null;
    state.pendingConfirmToolId = null;
    document.getElementById('install-progress-wrap').hidden = true;
    document.getElementById('btn-cancel-install').hidden = true;
    renderTools();
  }
}

async function runToolsScan() {
  if (state.isScanning) return;
  state.isScanning = true;
  renderTools();
  try {
    state.tools = await window.toolAPI.scanTools();
    showToast('اكتمل فحص الجهاز.');
  } catch (err) {
    showToast(`تعذر إكمال الفحص: ${err.message}`);
  } finally {
    state.isScanning = false;
    renderTools();
  }
}

function renderProvidersUI() {
  const providers = state.settings?.providers || [];
  const activeSel = document.getElementById('set-active-provider');
  const fallbackSel = document.getElementById('set-fallback-provider');

  activeSel.innerHTML = providers
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
    .join('');
  activeSel.value = state.settings.activeProviderId || providers[0]?.id || '';

  fallbackSel.innerHTML =
    `<option value="">بدون مزود احتياطي</option>` +
    providers.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`).join('');
  fallbackSel.value = state.settings.fallbackProviderId || '';

  const listEl = document.getElementById('providers-list');
  listEl.innerHTML = providers
    .map(
      (p) => `
      <div class="provider-card ${p.id === activeSel.value ? 'is-active' : ''}" data-prov-id="${escapeHtml(p.id)}">
        <div class="provider-card-head">
          <strong>${escapeHtml(p.name)}</strong>
          <div class="row-actions">
            <button type="button" class="btn btn-secondary btn-md" data-test-prov="${escapeHtml(p.id)}">اختبار الاتصال</button>
            ${
              providers.length > 1
                ? `<button type="button" class="btn btn-danger btn-md" data-remove-prov="${escapeHtml(p.id)}">حذف</button>`
                : ''
            }
          </div>
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">الاسم المعروض</label>
            <input type="text" class="input" data-prov-field="name" value="${escapeHtml(p.name)}" />
          </div>
          <div class="field-group">
            <label class="field-label">اسم النموذج (Model)</label>
            <input type="text" class="input mono" dir="ltr" data-prov-field="model" value="${escapeHtml(p.model)}" />
          </div>
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">الرابط الأساسي (Base URL)</label>
            <input type="text" class="input mono" dir="ltr" data-prov-field="baseUrl" value="${escapeHtml(p.baseUrl)}" />
          </div>
          <div class="field-group">
            <label class="field-label">مفتاح API (محفوظ بـ safeStorage)</label>
            <input type="password" class="input mono" dir="ltr" data-prov-field="apiKey" value="${escapeHtml(p.apiKey)}" placeholder="أدخل المفتاح..." />
          </div>
        </div>
      </div>
    `
    )
    .join('');

  listEl.querySelectorAll('[data-prov-field]').forEach((inp) => {
    inp.addEventListener('input', () => {
      const pid = inp.closest('[data-prov-id]').getAttribute('data-prov-id');
      const field = inp.getAttribute('data-prov-field');
      const target = state.settings.providers.find((x) => x.id === pid);
      if (target) target[field] = inp.value;
    });
  });

  listEl.querySelectorAll('[data-remove-prov]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.getAttribute('data-remove-prov');
      state.settings.providers = state.settings.providers.filter((x) => x.id !== pid);
      if (state.settings.activeProviderId === pid) {
        state.settings.activeProviderId = state.settings.providers[0]?.id || '';
      }
      renderProvidersUI();
    });
  });

  listEl.querySelectorAll('[data-test-prov]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const pid = btn.getAttribute('data-test-prov');
      const prov = state.settings.providers.find((x) => x.id === pid);
      if (!prov) return;
      btn.disabled = true;
      btn.textContent = 'جارٍ الاختبار...';
      try {
        const res = await window.toolAPI.testProvider(prov);
        showToast(`نجح الاتصال بـ ${prov.name} (${res.latencyMs}ms).`);
      } catch (err) {
        showToast(`فشل الاختبار: ${err.message}`);
      } finally {
        btn.disabled = false;
        btn.textContent = 'اختبار الاتصال';
      }
    });
  });
}

function populateSettingsForm() {
  const s = state.settings;
  if (!s) return;
  renderProvidersUI();
  document.getElementById('set-tts-provider').value = s.ttsProvider || 'gemini';
  document.getElementById('set-tts-model').value = s.ttsModel || 'gemini-2.5-flash-preview-tts';
  populateLanguageDropdown(document.getElementById('set-default-lang'), '', s.defaultLanguage || 'ar');
  document.getElementById('set-background-mode').checked = Boolean(s.backgroundMode);
  document.getElementById('app-safestorage').textContent = s.safeStorageAvailable ? 'مفعّل (مشفر)' : 'وضع احتياطي';

  const ram = s.resourceLimits?.ramPercent ?? 65;
  const cpu = s.resourceLimits?.cpuPercent ?? 75;
  const gpu = s.resourceLimits?.gpuPercent ?? 80;
  document.getElementById('set-ram').value = ram;
  document.getElementById('set-cpu').value = cpu;
  document.getElementById('set-gpu').value = gpu;
  document.getElementById('val-ram').textContent = `${ram}%`;
  document.getElementById('val-cpu').textContent = `${cpu}%`;
  document.getElementById('val-gpu').textContent = `${gpu}%`;
  document.getElementById('toggle-ai-modify').checked = Boolean(s.allowAiModifyFiles);
}

async function saveSettingsFromForm() {
  const next = await window.toolAPI.saveSettings({
    providers: state.settings.providers,
    activeProviderId: document.getElementById('set-active-provider').value,
    fallbackProviderId: document.getElementById('set-fallback-provider').value,
    ttsProvider: document.getElementById('set-tts-provider').value,
    ttsModel: document.getElementById('set-tts-model').value.trim(),
    defaultLanguage: resolveLangCode(document.getElementById('set-default-lang').value),
    backgroundMode: document.getElementById('set-background-mode').checked,
    resourceLimits: {
      ramPercent: Number(document.getElementById('set-ram').value),
      cpuPercent: Number(document.getElementById('set-cpu').value),
      gpuPercent: Number(document.getElementById('set-gpu').value)
    }
  });
  state.settings = next;
  renderProvidersUI();
  showToast('تم حفظ الإعدادات والمفاتيح بأمان.');
}

function setupDraggableBubble() {
  const bubble = document.getElementById('chat-bubble');
  const panel = document.getElementById('chat-panel');

  function applyPos(x, y) {
    const maxX = Math.max(12, window.innerWidth - 72);
    const maxY = Math.max(12, window.innerHeight - 72);
    const clampedX = Math.min(Math.max(12, x), maxX);
    const clampedY = Math.min(Math.max(12, y), maxY);
    bubble.style.left = `${clampedX}px`;
    bubble.style.top = `${clampedY}px`;
    return { x: clampedX, y: clampedY };
  }

  const savedPos = state.settings?.chatBubblePos;
  const initX = typeof savedPos?.x === 'number' ? savedPos.x : 24;
  const initY = typeof savedPos?.y === 'number' ? savedPos.y : window.innerHeight - 84;
  applyPos(initX, initY);

  let dragging = false;
  let moved = false;
  let offsetX = 0;
  let offsetY = 0;

  bubble.addEventListener('pointerdown', (e) => {
    dragging = true;
    moved = false;
    const rect = bubble.getBoundingClientRect();
    offsetX = e.clientX - rect.left;
    offsetY = e.clientY - rect.top;
    bubble.setPointerCapture(e.pointerId);
  });

  bubble.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - offsetX;
    const dy = e.clientY - offsetY;
    const rect = bubble.getBoundingClientRect();
    if (Math.abs(dx - rect.left) > 4 || Math.abs(dy - rect.top) > 4) moved = true;
    applyPos(dx, dy);
  });

  bubble.addEventListener('pointerup', async () => {
    if (!dragging) return;
    dragging = false;
    const rect = bubble.getBoundingClientRect();
    const saved = applyPos(rect.left, rect.top);
    state.settings = await window.toolAPI.saveSettings({ chatBubblePos: saved });
    if (!moved) panel.hidden = !panel.hidden;
  });

  window.addEventListener('resize', () => {
    const rect = bubble.getBoundingClientRect();
    applyPos(rect.left, rect.top);
  });
}

function tryExtractProposedTool(text) {
  const match = String(text || '').match(/```json\s*([\s\S]*?)```/i);
  if (!match) return null;
  try {
    const obj = JSON.parse(match[1]);
    if (obj && obj.id && obj.name && obj.detect !== undefined) return obj;
  } catch {
    return null;
  }
  return null;
}

function appendChatMessage(role, text) {
  const box = document.getElementById('chat-messages');
  const div = document.createElement('div');
  div.className = `chat-msg ${role}`;
  div.textContent = text;

  if (role === 'assistant') {
    const proposed = tryExtractProposedTool(text);
    if (proposed) {
      const proposeBox = document.createElement('div');
      proposeBox.className = 'chat-propose-box';
      const approveBtn = document.createElement('button');
      approveBtn.type = 'button';
      approveBtn.className = 'btn btn-primary btn-md';
      approveBtn.textContent = `اعتماد وإضافة "${proposed.name}" إلى tools.json`;
      approveBtn.addEventListener('click', async () => {
        try {
          await window.toolAPI.addTool(proposed);
          state.tools = await window.toolAPI.getTools();
          renderTools();
          approveBtn.disabled = true;
          approveBtn.textContent = 'تمت الإضافة إلى السجل';
          showToast(`تمت إضافة ${proposed.name} إلى tools.json.`);
        } catch (err) {
          showToast(err.message);
        }
      });
      proposeBox.appendChild(approveBtn);
      div.appendChild(proposeBox);
    }
  }

  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function wireEvents() {
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-nav');
      if (target === 'tools') {
        setView('tools');
        renderToolsFilterDropdowns('all');
        renderTools();
        runToolsScan();
      } else if (target === 'settings') {
        populateSettingsForm();
        setView('settings');
      } else {
        state.activeTrackId = null;
        renderHome();
        setView('home');
      }
    });
  });

  document.getElementById('btn-go-create').addEventListener('click', () => {
    resetCreateForm();
    setView('create');
  });

  document.getElementById('btn-exit-track').addEventListener('click', () => {
    state.activeTrackId = null;
    renderHome();
    setView('home');
  });

  // بحث اللغات في شاشة الإنشاء والمسار
  document.getElementById('create-lang-search').addEventListener('input', (e) => {
    populateLanguageDropdown(document.getElementById('input-track-language'), e.target.value);
  });

  document.getElementById('track-lang-search').addEventListener('input', (e) => {
    populateLanguageDropdown(document.getElementById('track-lang-select'), e.target.value);
  });

  document.getElementById('track-lang-select').addEventListener('change', async (e) => {
    if (!state.activeTrackId) return;
    const updated = await window.toolAPI.updateTrack(state.activeTrackId, { language: e.target.value });
    state.tracks = await window.toolAPI.getTracks();
    document.getElementById('track-view-meta').textContent = `${updated.language} · ${updated.orientation}`;
    renderTrackVoiceUI(updated);
  });

  // استبدال غلاف المسار أو تسجيل فيديو تجريبي
  document.getElementById('input-replace-track-cover').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file || !state.activeTrackId) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await window.toolAPI.updateTrack(state.activeTrackId, { customCoverImage: String(reader.result || '') });
      state.tracks = await window.toolAPI.getTracks();
      showToast('تم تحديث غلاف المسار.');
      openTrack(state.activeTrackId);
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('btn-add-sample-video').addEventListener('click', async () => {
    const track = state.tracks.find((t) => t.id === state.activeTrackId);
    if (!track) return;
    const count = (track.videos || []).length + 1;
    const isPortrait = track.orientation.includes('9:16');
    await window.toolAPI.addTrackVideo(track.id, {
      title: `${track.name} — حلقة #${count}`,
      duration: '04:12',
      thumbnailDataUrl: makeSampleFrameDataUrl(`${track.name} #${count}`, isPortrait)
    });
    state.tracks = await window.toolAPI.getTracks();
    showToast('تمت إضافة الفيديو وتحديث الغلاف التلقائي.');
    openTrack(track.id);
  });

  // نافذة الإبلاغ عن فشل فيديو
  document.getElementById('btn-open-report-error').addEventListener('click', () => {
    document.getElementById('modal-report-error').hidden = false;
  });
  document.getElementById('btn-close-report-error').addEventListener('click', () => {
    document.getElementById('modal-report-error').hidden = true;
  });
  document.getElementById('report-error-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.activeTrackId) return;
    await window.toolAPI.logError({
      trackId: state.activeTrackId,
      whatTried: document.getElementById('err-what-tried').value,
      cause: document.getElementById('err-cause').value,
      fixThatWorked: document.getElementById('err-fix').value
    });
    document.getElementById('report-error-form').reset();
    document.getElementById('modal-report-error').hidden = true;
    showToast('تم تسجيل الخطأ في errors.json للمسار.');
    openTrack(state.activeTrackId);
  });

  // إنشاء مسار جديد
  document.getElementById('input-track-cover').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.createCoverDataUrl = String(reader.result || '');
      document.getElementById('cover-preview-wrap').innerHTML =
        `<img src="${escapeHtml(state.createCoverDataUrl)}" alt="معاينة الغلاف" class="cover-preview-img" />`;
    };
    reader.readAsDataURL(file);
  });

  document.getElementById('btn-copy-master-prompt').addEventListener('click', async () => {
    const name = document.getElementById('input-track-name').value.trim() || 'مسار جديد';
    const style = document.getElementById('input-track-style').value.trim() || 'أسلوب بصري متماسك';
    const topic = document.getElementById('input-track-topic').value.trim() || 'موضوع متنوع';
    const promptText = `البرومبت الرئيسي\nالمسار: ${name}\nالأسلوب والألوان: ${style}\nاتجاه الموضوع: ${topic}`;
    try {
      await navigator.clipboard.writeText(promptText);
      showToast('تم نسخ البرومبت الرئيسي.');
    } catch {
      showToast('تعذر النسخ التلقائي.');
    }
  });

  document.getElementById('create-track-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('input-track-name').value.trim();
    if (!name) return;
    const selectedTools = [...document.querySelectorAll('#create-tools-checklist input:checked')].map(
      (c) => c.value
    );

    const newTrack = await window.toolAPI.createTrack({
      name,
      language: document.getElementById('input-track-language').value,
      orientation: document.getElementById('input-track-orientation').value,
      coverImage: state.createCoverDataUrl,
      styleDescription: document.getElementById('input-track-style').value.trim(),
      topicDirection: document.getElementById('input-track-topic').value.trim(),
      tools: selectedTools
    });
    state.tracks = await window.toolAPI.getTracks();
    showToast(`تم حفظ المسار "${newTrack.name}".`);
    openTrack(newTrack.id);
  });

  // أدوات وفحص وتأكيد تنزيل وإضافة أداة
  document.getElementById('filter-tools-track').addEventListener('change', renderTools);
  document.getElementById('filter-tools-category').addEventListener('change', renderTools);
  document.getElementById('filter-tools-search').addEventListener('input', renderTools);
  document.getElementById('btn-rescan-tools').addEventListener('click', runToolsScan);
  document.getElementById('btn-cancel-install').addEventListener('click', () => window.toolAPI.cancelInstall());
  document.getElementById('btn-clear-log').addEventListener('click', () => {
    document.getElementById('install-log-output').textContent = '';
  });

  document.getElementById('btn-confirm-start-download').addEventListener('click', startConfirmedDownload);
  document.getElementById('btn-confirm-cancel-download').addEventListener('click', () => {
    state.pendingConfirmToolId = null;
    document.getElementById('modal-confirm-download').hidden = true;
  });

  document.getElementById('btn-open-add-tool').addEventListener('click', () => {
    document.getElementById('modal-add-tool').hidden = false;
  });
  document.getElementById('btn-close-add-tool').addEventListener('click', () => {
    document.getElementById('modal-add-tool').hidden = true;
  });
  document.getElementById('add-tool-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await window.toolAPI.addTool({
        id: document.getElementById('add-tool-id').value,
        name: document.getElementById('add-tool-name').value,
        category: document.getElementById('add-tool-category').value,
        size_source: document.getElementById('add-tool-size-source').value,
        detect: document.getElementById('add-tool-detect').value,
        install: document.getElementById('add-tool-install').value || null,
        needs: document.getElementById('add-tool-needs').value,
        repo_url: document.getElementById('add-tool-repo').value,
        cost: document.getElementById('add-tool-cost').value,
        license: document.getElementById('add-tool-license').value,
        description: document.getElementById('add-tool-desc').value
      });
      state.tools = await window.toolAPI.getTools();
      document.getElementById('add-tool-form').reset();
      document.getElementById('modal-add-tool').hidden = true;
      renderTools();
      showToast('تمت إضافة الأداة إلى tools.json.');
    } catch (err) {
      showToast(err.message);
    }
  });

  // المزودون والإعدادات
  document.querySelectorAll('[data-add-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const preset = btn.getAttribute('data-add-preset');
      const id = `prov-${Date.now()}`;
      const newProv =
        preset === 'gemini'
          ? {
              id,
              preset: 'gemini',
              name: 'Google AI Studio (Gemini)',
              baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
              apiKey: '',
              model: 'gemini-2.5-flash'
            }
          : preset === 'nvidia'
            ? {
                id,
                preset: 'nvidia',
                name: 'NVIDIA NIM (build.nvidia.com)',
                baseUrl: 'https://integrate.api.nvidia.com/v1',
                apiKey: '',
                model: 'meta/llama-3.3-70b-instruct'
              }
            : {
                id,
                preset: 'custom',
                name: 'مزود مخصص OpenAI-compatible',
                baseUrl: 'https://api.groq.com/openai/v1',
                apiKey: '',
                model: 'llama-3.3-70b-versatile'
              };
      state.settings.providers.push(newProv);
      renderProvidersUI();
    });
  });

  document.getElementById('set-active-provider').addEventListener('change', (e) => {
    state.settings.activeProviderId = e.target.value;
    renderProvidersUI();
  });

  ['ram', 'cpu', 'gpu'].forEach((k) => {
    document.getElementById(`set-${k}`).addEventListener('input', (e) => {
      document.getElementById(`val-${k}`).textContent = `${e.target.value}%`;
    });
  });

  document.getElementById('btn-save-settings').addEventListener('click', saveSettingsFromForm);
  document.getElementById('btn-check-updates').addEventListener('click', () => {
    showToast('التحقق من التحديثات (واجهة أولية): لديك الإصدار v1.0.0.');
  });

  document.getElementById('btn-close-chat').addEventListener('click', () => {
    document.getElementById('chat-panel').hidden = true;
  });

  document.getElementById('toggle-ai-modify').addEventListener('change', async (e) => {
    state.settings = await window.toolAPI.saveSettings({ allowAiModifyFiles: e.target.checked });
    showToast(e.target.checked ? 'تم تفعيل الإذن (واجهة فقط).' : 'تم إيقاف إذن تعديل الملفات.');
  });

  document.getElementById('chat-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('chat-input');
    const text = input.value.trim();
    if (!text) return;

    input.value = '';
    appendChatMessage('user', text);
    state.chatHistory.push({ role: 'user', content: text });

    const sendBtn = document.getElementById('btn-send-chat');
    sendBtn.disabled = true;
    sendBtn.textContent = '...';

    try {
      const activeTrack = state.tracks.find((t) => t.id === state.activeTrackId);
      const reply = await window.toolAPI.sendChat({
        messages: state.chatHistory.slice(-12),
        context: activeTrack
          ? {
              screen: 'track',
              trackId: activeTrack.id,
              trackName: activeTrack.name,
              language: activeTrack.language,
              orientation: activeTrack.orientation
            }
          : { screen: state.currentView }
      });
      state.chatHistory.push({ role: 'assistant', content: reply });
      appendChatMessage('assistant', reply);
    } catch (err) {
      appendChatMessage('error', err.message || 'تعذر الاتصال بمزود المحادثة.');
    } finally {
      sendBtn.disabled = false;
      sendBtn.textContent = 'إرسال';
    }
  });

  window.toolAPI.onInstallLog(({ chunk }) => {
    const logEl = document.getElementById('install-log-output');
    logEl.textContent += chunk;
    logEl.scrollTop = logEl.scrollHeight;
  });
}

async function init() {
  const [info, tracks, settings, tools] = await Promise.all([
    window.toolAPI.getAppInfo(),
    window.toolAPI.getTracks(),
    window.toolAPI.getSettings(),
    window.toolAPI.getTools()
  ]);

  state.tracks = tracks;
  state.settings = settings;
  state.tools = tools;

  document.getElementById('app-version').textContent = `v${info.version}`;
  document.getElementById('app-data-dir').textContent = info.dataDir;

  renderHome();
  renderToolsFilterDropdowns('all');
  renderTools();
  populateSettingsForm();
  setupDraggableBubble();
  wireEvents();
  runToolsScan();
}

init();
