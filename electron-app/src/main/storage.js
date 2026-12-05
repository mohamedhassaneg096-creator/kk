const fs = require('fs');
const path = require('path');
const { app, safeStorage } = require('electron');

function encryptKey(plain) {
  const raw = String(plain || '');
  if (!raw) return '';
  try {
    if (safeStorage && safeStorage.isEncryptionAvailable()) {
      return `enc:${safeStorage.encryptString(raw).toString('base64')}`;
    }
  } catch (err) {
    console.warn('safeStorage encrypt fallback:', err.message);
  }
  return `plain:${raw}`;
}

function decryptKey(stored) {
  const raw = String(stored || '');
  if (!raw) return '';
  if (raw.startsWith('enc:')) {
    try {
      if (safeStorage && safeStorage.isEncryptionAvailable()) {
        const buf = Buffer.from(raw.slice(4), 'base64');
        return safeStorage.decryptString(buf);
      }
    } catch (err) {
      console.warn('safeStorage decrypt error:', err.message);
      return '';
    }
  }
  if (raw.startsWith('plain:')) return raw.slice(6);
  return raw;
}

const DEFAULT_PROVIDERS = [
  {
    id: 'prov-gemini',
    preset: 'gemini',
    name: 'Google AI Studio (Gemini)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: '',
    model: 'gemini-2.5-flash'
  },
  {
    id: 'prov-nvidia',
    preset: 'nvidia',
    name: 'NVIDIA NIM (build.nvidia.com)',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    apiKey: '',
    model: 'meta/llama-3.3-70b-instruct'
  }
];

const DEFAULT_SETTINGS = {
  providers: DEFAULT_PROVIDERS,
  activeProviderId: 'prov-gemini',
  fallbackProviderId: '',
  ttsProvider: 'gemini',
  ttsModel: 'gemini-2.5-flash-preview-tts',
  defaultLanguage: 'ar',
  allowAiModifyFiles: false,
  backgroundMode: false,
  resourceLimits: {
    ramPercent: 65,
    cpuPercent: 75,
    gpuPercent: 80
  },
  chatBubblePos: {
    x: 28,
    y: 28
  }
};

const DEFAULT_TRACKS = [
  {
    id: 'track-doc-tech',
    name: 'وثائقي تقني تحليلي',
    coverImage: '',
    videos: [],
    language: 'العربية',
    orientation: 'أفقي (16:9)',
    tools: ['ffmpeg', 'whisper', 'gsap-skills', 'piper'],
    styleDescription:
      'إيقاع هادئ مع لقطات تحليلية، إضاءة سينمائية باردة بدرجات الأزرق الكوبالتي والرمادي الداكن (#0f172a و #1d4ed8) مع عناوين واضحة.',
    topicDirection: 'تبسيط المفاهيم الهندسية والتقنية والذكاء الاصطناعي في حلقات من 6 دقائق.',
    createdAt: '2026-01-10T10:00:00.000Z'
  },
  {
    id: 'track-shorts-fast',
    name: 'مقاطع قصيرة سريعة',
    coverImage: '',
    videos: [],
    language: 'العربية',
    orientation: 'عمودي (9:16)',
    tools: ['ffmpeg', 'edge-tts', 'hyperframes'],
    styleDescription:
      'افتتاحية خاطفة في أول ثانيتين، تباين عالٍ باللون الأبيض والأزرق الملكي (#ffffff و #2563eb) مع نصوص كبيرة متزامنة مع الصوت.',
    topicDirection: 'حقائق مركزة ونصائح يومية سريعة في أقل من 55 ثانية.',
    createdAt: '2026-01-12T14:30:00.000Z'
  }
];

function getDataDir() {
  return app.getPath('userData');
}

function getSkillsDir() {
  return path.join(getDataDir(), 'skills');
}

function getTrackDir(trackId) {
  return path.join(getDataDir(), 'tracks', String(trackId));
}

function getFilePath(filename) {
  return path.join(getDataDir(), filename);
}

function readJsonSafe(filePath, fallback) {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    console.error(`Failed to read ${filePath}:`, err);
    return fallback;
  }
}

function writeJsonSafe(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function getSeedTools() {
  const seedPath = path.join(__dirname, '..', '..', 'data', 'tools.seed.json');
  const seed = readJsonSafe(seedPath, []);
  return seed.map((item) => ({
    ...item,
    enabled: item.disabledByDefault ? false : item.enabled !== false,
    status: 'unknown',
    output: '',
    lastCheckedAt: null
  }));
}

function ensureInitialized() {
  fs.mkdirSync(getSkillsDir(), { recursive: true });

  const tracksPath = getFilePath('tracks.json');
  const settingsPath = getFilePath('settings.json');
  const toolsPath = getFilePath('tools.json');

  if (!fs.existsSync(tracksPath)) {
    writeJsonSafe(tracksPath, DEFAULT_TRACKS);
  }
  if (!fs.existsSync(settingsPath)) {
    writeJsonSafe(settingsPath, DEFAULT_SETTINGS);
  }

  const existingTools = readJsonSafe(toolsPath, []);
  const seed = getSeedTools();
  if (!fs.existsSync(toolsPath) || existingTools.length === 0) {
    writeJsonSafe(toolsPath, seed);
  } else {
    const map = new Map(existingTools.map((t) => [t.id, t]));
    let changed = false;
    for (const s of seed) {
      if (!map.has(s.id)) {
        map.set(s.id, s);
        changed = true;
      } else {
        // Keep user scan status while ensuring new metadata fields exist
        const prev = map.get(s.id);
        map.set(s.id, { ...s, ...prev, category: prev.category || s.category, repo_url: prev.repo_url ?? s.repo_url });
      }
    }
    if (changed) {
      writeJsonSafe(toolsPath, Array.from(map.values()));
    }
  }
}

function resolveTrackCover(track) {
  if (track.customCoverImage) return track.customCoverImage;
  const videos = Array.isArray(track.videos) ? track.videos : [];
  if (videos.length > 0 && videos[0].thumbnailDataUrl) {
    return videos[0].thumbnailDataUrl;
  }
  return track.coverImage || '';
}

function getTracks() {
  ensureInitialized();
  const list = readJsonSafe(getFilePath('tracks.json'), []);
  return list.map((t) => ({
    ...t,
    videos: Array.isArray(t.videos) ? t.videos : [],
    coverImage: resolveTrackCover(t)
  }));
}

function saveTracks(tracks) {
  writeJsonSafe(getFilePath('tracks.json'), tracks);
  return getTracks();
}

function createTrack(trackInput) {
  const tracks = readJsonSafe(getFilePath('tracks.json'), []);
  const newTrack = {
    id: `track-${Date.now()}`,
    name: String(trackInput.name || '').trim() || 'مسار جديد',
    customCoverImage: trackInput.coverImage || '',
    coverImage: trackInput.coverImage || '',
    videos: [],
    language: String(trackInput.language || 'العربية').trim() || 'العربية',
    orientation: trackInput.orientation || 'أفقي (16:9)',
    tools:
      Array.isArray(trackInput.tools) && trackInput.tools.length > 0
        ? trackInput.tools
        : ['ffmpeg', 'hyperframes'],
    styleDescription: String(trackInput.styleDescription || '').trim(),
    topicDirection: String(trackInput.topicDirection || '').trim(),
    voiceConfig: trackInput.voiceConfig || {
      source: 'local',
      localTool: 'piper',
      preprocess: false,
      externalAudioName: ''
    },
    createdAt: new Date().toISOString()
  };
  tracks.unshift(newTrack);
  writeJsonSafe(getFilePath('tracks.json'), tracks);
  return { ...newTrack, coverImage: resolveTrackCover(newTrack) };
}

function updateTrack(trackId, patch) {
  const tracks = readJsonSafe(getFilePath('tracks.json'), []);
  const idx = tracks.findIndex((t) => t.id === trackId);
  if (idx === -1) return null;
  const updated = { ...tracks[idx], ...patch };
  updated.coverImage = resolveTrackCover(updated);
  tracks[idx] = updated;
  writeJsonSafe(getFilePath('tracks.json'), tracks);
  return updated;
}

function addSampleOrRenderedVideo(trackId, videoInput) {
  const tracks = readJsonSafe(getFilePath('tracks.json'), []);
  const idx = tracks.findIndex((t) => t.id === trackId);
  if (idx === -1) return null;

  const trackDir = path.join(getTrackDir(trackId), 'videos');
  fs.mkdirSync(trackDir, { recursive: true });
  const videoId = `vid-${Date.now()}`;
  const metaFile = path.join(trackDir, `${videoId}.json`);
  const videoRecord = {
    id: videoId,
    title: String(videoInput.title || 'فيديو المسار #1').trim(),
    duration: String(videoInput.duration || '01:24'),
    filePath: metaFile,
    thumbnailDataUrl: String(videoInput.thumbnailDataUrl || ''),
    createdAt: new Date().toISOString()
  };
  fs.writeFileSync(metaFile, JSON.stringify(videoRecord, null, 2), 'utf8');

  const videos = Array.isArray(tracks[idx].videos) ? tracks[idx].videos : [];
  videos.push(videoRecord);
  tracks[idx].videos = videos;
  tracks[idx].coverImage = resolveTrackCover(tracks[idx]);
  writeJsonSafe(getFilePath('tracks.json'), tracks);
  return { ...tracks[idx], coverImage: resolveTrackCover(tracks[idx]) };
}

function deleteTrackVideo(trackId, videoId) {
  const tracks = readJsonSafe(getFilePath('tracks.json'), []);
  const idx = tracks.findIndex((t) => t.id === trackId);
  if (idx === -1) return null;

  const videos = Array.isArray(tracks[idx].videos) ? tracks[idx].videos : [];
  const target = videos.find((v) => v.id === videoId);
  if (target && target.filePath && fs.existsSync(target.filePath)) {
    try {
      fs.unlinkSync(target.filePath);
    } catch (err) {
      console.warn('Could not delete video file:', err.message);
    }
  }

  tracks[idx].videos = videos.filter((v) => v.id !== videoId);
  tracks[idx].coverImage = resolveTrackCover(tracks[idx]);
  writeJsonSafe(getFilePath('tracks.json'), tracks);
  return { ...tracks[idx], coverImage: resolveTrackCover(tracks[idx]) };
}

function getSettings() {
  ensureInitialized();
  const saved = readJsonSafe(getFilePath('settings.json'), {});
  const rawProviders =
    Array.isArray(saved.providers) && saved.providers.length > 0 ? saved.providers : DEFAULT_PROVIDERS;

  const providers = rawProviders.map((p) => ({
    ...p,
    apiKey: decryptKey(p.apiKey)
  }));

  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    providers,
    safeStorageAvailable: Boolean(safeStorage && safeStorage.isEncryptionAvailable()),
    resourceLimits: {
      ...DEFAULT_SETTINGS.resourceLimits,
      ...(saved.resourceLimits || {})
    },
    chatBubblePos: {
      ...DEFAULT_SETTINGS.chatBubblePos,
      ...(saved.chatBubblePos || {})
    }
  };
}

function saveSettings(partial) {
  const current = getSettings();
  const next = {
    ...current,
    ...partial,
    resourceLimits: {
      ...current.resourceLimits,
      ...(partial.resourceLimits || {})
    },
    chatBubblePos: {
      ...current.chatBubblePos,
      ...(partial.chatBubblePos || {})
    }
  };

  const providersToStore = (next.providers || []).map((p) => ({
    id: String(p.id || `prov-${Date.now()}`),
    preset: p.preset || 'custom',
    name: String(p.name || 'مزود مخصص').trim(),
    baseUrl: String(p.baseUrl || '').trim(),
    apiKey: encryptKey(p.apiKey),
    model: String(p.model || '').trim()
  }));

  const diskPayload = {
    ...next,
    providers: providersToStore
  };
  delete diskPayload.safeStorageAvailable;
  writeJsonSafe(getFilePath('settings.json'), diskPayload);
  return getSettings();
}

function getTools() {
  ensureInitialized();
  return readJsonSafe(getFilePath('tools.json'), []);
}

function saveTools(tools) {
  writeJsonSafe(getFilePath('tools.json'), tools);
  return tools;
}

function addTool(toolInput) {
  const tools = getTools();
  const id = String(toolInput.id || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-');
  if (!id) throw new Error('معرّف الأداة (id) مطلوب.');
  if (tools.some((t) => t.id === id)) {
    throw new Error(`الأداة "${id}" موجودة بالفعل في السجل.`);
  }

  const newTool = {
    id,
    name: String(toolInput.name || id).trim(),
    category: toolInput.category || 'engine',
    detect: String(toolInput.detect || '').trim(),
    install: toolInput.install ? String(toolInput.install).trim() : null,
    verify: !toolInput.install || Boolean(toolInput.verify),
    needs: Array.isArray(toolInput.needs)
      ? toolInput.needs
      : String(toolInput.needs || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
    cost: String(toolInput.cost || 'مجاني 100%').trim(),
    license: String(toolInput.license || 'MIT').trim(),
    repo_url: String(toolInput.repo_url || '').trim(),
    description: String(toolInput.description || '').trim(),
    size_source: toolInput.size_source || 'unknown',
    disabledByDefault: toolInput.category === 'paid-optional',
    enabled: toolInput.category === 'paid-optional' ? false : true,
    status: 'unknown',
    output: '',
    lastCheckedAt: null
  };

  tools.push(newTool);
  saveTools(tools);
  return newTool;
}

function toggleToolEnabled(toolId, enabled) {
  const tools = getTools().map((t) => (t.id === toolId ? { ...t, enabled: Boolean(enabled) } : t));
  saveTools(tools);
  return tools;
}

module.exports = {
  ensureInitialized,
  getDataDir,
  getSkillsDir,
  getTracks,
  createTrack,
  updateTrack,
  addSampleOrRenderedVideo,
  deleteTrackVideo,
  getSettings,
  saveSettings,
  getTools,
  saveTools,
  addTool,
  toggleToolEnabled
};
