/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  MessageSquare,
  Plus,
  RefreshCw,
  Copy,
  Check,
  X,
  ArrowRight,
  ExternalLink,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import SEED_TOOLS from '../electron-app/data/tools.seed.json';
import { PWAInstallButton } from './components/PWAInstallButton';

type ViewName = 'home' | 'track' | 'create' | 'tools' | 'settings';
type ToolStatus = 'found' | 'missing' | 'failed' | 'unknown';
type VoiceSource = 'local' | 'api' | 'external';

interface TrackVideo {
  id: string;
  title: string;
  duration: string;
  thumbnailDataUrl: string;
  createdAt: string;
}

interface Track {
  id: string;
  name: string;
  customCoverImage?: string;
  coverImage: string;
  videos: TrackVideo[];
  language: string;
  orientation: string;
  tools: string[];
  styleDescription: string;
  topicDirection: string;
  voiceConfig?: {
    source: VoiceSource;
    localTool: string;
    preprocess: boolean;
    externalAudioName: string;
  };
}

interface ToolEntry {
  id: string;
  name: string;
  category: string;
  detect: string;
  install: string | null;
  verify?: boolean;
  disabledByDefault?: boolean;
  enabled?: boolean;
  needs: string[];
  cost: string;
  license: string;
  repo_url?: string;
  description: string;
  size_source?: string;
  npm_package?: string;
  estimated_size_bytes?: number;
  status: ToolStatus;
  output: string;
}

interface ProviderConfig {
  id: string;
  preset: 'gemini' | 'nvidia' | 'custom';
  name: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

interface ErrorEntry {
  id: string;
  timestamp: string;
  trackId: string | null;
  whatTried: string;
  cause: string;
  fixThatWorked: string;
}

interface SettingsState {
  providers: ProviderConfig[];
  activeProviderId: string;
  fallbackProviderId: string;
  ttsProvider: 'gemini' | 'custom';
  ttsModel: string;
  defaultLanguage: string;
  allowAiModifyFiles: boolean;
  backgroundMode: boolean;
  ramPercent: number;
  cpuPercent: number;
  gpuPercent: number;
  chatBubblePos: { x: number; y: number };
}

interface ChatMessage {
  role: 'user' | 'assistant' | 'error';
  content: string;
}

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
  { code: 'fa', label: 'الفارسية (فارسی)', short: 'FA' }
];

const LOCAL_VOICE_ENGINES = [
  {
    id: 'piper',
    name: 'Piper TTS (محلي مجاني)',
    langs: ['ar', 'en', 'fr', 'de', 'es', 'it', 'pt', 'ru', 'tr', 'zh']
  },
  {
    id: 'kokoro',
    name: 'Kokoro TTS (محلي مجاني)',
    langs: ['en', 'fr', 'es', 'it', 'pt', 'hi', 'ja', 'zh']
  },
  {
    id: 'edge-tts',
    name: 'Edge TTS (مجاني متعدد اللغات)',
    langs: ['ar', 'en', 'fr', 'de', 'es', 'it', 'pt', 'tr', 'ru', 'hi', 'ja', 'ko', 'zh', 'id', 'ur', 'fa']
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

const INITIAL_TRACKS: Track[] = [
  {
    id: 'track-doc-tech',
    name: 'مسار الأمانة الوثائقي',
    coverImage: '',
    videos: [],
    language: 'العربية',
    orientation: 'أفقي (16:9)',
    tools: ['ffmpeg', 'whisper', 'gsap-skills', 'piper'],
    styleDescription:
      'إيقاع هادئ مع لقطات تحليلية، إضاءة باردة بدرجات الأزرق الكوبالتي (#1d4ed8) والرمادي الداكن (#0f172a) وعناوين واضحة.',
    topicDirection: 'تبسيط المفاهيم الهندسية والتقنية في حلقات مركزة.',
    voiceConfig: { source: 'local', localTool: 'piper', preprocess: false, externalAudioName: '' }
  },
  {
    id: 'track-shorts-en',
    name: 'مسار الشروحات السريعة',
    coverImage: '',
    videos: [],
    language: 'الإنجليزية (English)',
    orientation: 'عمودي (9:16)',
    tools: ['ffmpeg', 'kokoro', 'hyperframes'],
    styleDescription: 'افتتاحية خاطفة في أول ثانيتين بخلفية نظيفة وتايبوجرافي حركي.',
    topicDirection: 'نصائح برمجية يومية أقل من دقيقة.',
    voiceConfig: { source: 'local', localTool: 'kokoro', preprocess: false, externalAudioName: '' }
  }
];

const INITIAL_SETTINGS: SettingsState = {
  providers: [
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
  ],
  activeProviderId: 'prov-gemini',
  fallbackProviderId: '',
  ttsProvider: 'gemini',
  ttsModel: 'gemini-2.5-flash-preview-tts',
  defaultLanguage: 'العربية',
  allowAiModifyFiles: false,
  backgroundMode: false,
  ramPercent: 65,
  cpuPercent: 75,
  gpuPercent: 80,
  chatBubblePos: { x: 24, y: 24 }
};

function buildInitialTools(): ToolEntry[] {
  const prefound = new Set(['node', 'git', 'ffmpeg', 'gsap-skills']);
  return (SEED_TOOLS as Omit<ToolEntry, 'status' | 'output' | 'enabled'>[]).map((t) => ({
    ...t,
    enabled: t.disabledByDefault ? false : true,
    status: prefound.has(t.id) ? 'found' : 'missing',
    output: prefound.has(t.id) ? 'متوفر (معاينة)' : 'غير مثبت في بيئة المعاينة'
  }));
}

function loadSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function resolveLangCode(langString: string): string {
  const lower = String(langString || '').trim().toLowerCase();
  const match = LANGUAGES.find(
    (l) => l.code === lower || l.label.toLowerCase() === lower || lower.includes(l.label.split(' ')[0].toLowerCase())
  );
  return match ? match.code : 'custom';
}

function resolveLangShort(langString: string): string {
  const code = resolveLangCode(langString);
  return LANGUAGES.find((l) => l.code === code)?.short || langString || 'AR';
}

function makeSampleFrameDataUrl(title: string, isPortrait: boolean): string {
  const w = isPortrait ? 360 : 640;
  const h = isPortrait ? 640 : 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0f172a"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>
    <path d="M40 ${h / 2} Q ${w / 4} ${h / 2 - 40}, ${w / 2} ${h / 2} T ${w - 40} ${h / 2}" stroke="#60a5fa" stroke-width="4" fill="none"/>
    <text x="50%" y="${h / 2 + 6}" fill="#ffffff" font-family="sans-serif" font-size="20" font-weight="bold" text-anchor="middle">${title.replace(/[<>&"]/g, '')}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function App() {
  const [view, setView] = useState<ViewName>('home');
  const [tracks, setTracks] = useState<Track[]>(() => loadSaved('the_tool_v2_tracks', INITIAL_TRACKS));
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [tools, setTools] = useState<ToolEntry[]>(() => loadSaved('the_tool_v2_tools', buildInitialTools()));
  const [settings, setSettings] = useState<SettingsState>(() =>
    loadSaved('the_tool_v2_settings', INITIAL_SETTINGS)
  );
  const [errors, setErrors] = useState<ErrorEntry[]>(() => loadSaved('the_tool_v2_errors', []));
  const [toast, setToast] = useState<string | null>(null);

  // Create track state
  const [newName, setNewName] = useState('');
  const [createLangSearch, setCreateLangSearch] = useState('');
  const [newLanguage, setNewLanguage] = useState('العربية');
  const [newOrientation, setNewOrientation] = useState('أفقي (16:9)');
  const [newCover, setNewCover] = useState('');
  const [newStyle, setNewStyle] = useState('');
  const [newTools, setNewTools] = useState<string[]>(['ffmpeg', 'hyperframes', 'piper']);
  const [newTopic, setNewTopic] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Track language search & error report modal
  const [trackLangSearch, setTrackLangSearch] = useState('');
  const [reportErrorOpen, setReportErrorOpen] = useState(false);
  const [errTried, setErrTried] = useState('');
  const [errCause, setErrCause] = useState('');
  const [errFix, setErrFix] = useState('');

  // Tools filter, add modal & download confirmation dialog
  const [toolsTrackFilter, setToolsTrackFilter] = useState('all');
  const [toolsCatFilter, setToolsCatFilter] = useState('all');
  const [toolsSearch, setToolsSearch] = useState('');
  const [confirmTool, setConfirmTool] = useState<ToolEntry | null>(null);
  const [confirmSizeLabel, setConfirmSizeLabel] = useState('غير معروف');
  const [addToolOpen, setAddToolOpen] = useState(false);
  const [newToolForm, setNewToolForm] = useState({
    id: '',
    name: '',
    category: 'engine',
    detect: '',
    install: '',
    needs: '',
    cost: 'مجاني 100%',
    license: 'MIT',
    repo_url: '',
    description: '',
    size_source: 'github'
  });
  const [installingId, setInstallingId] = useState<string | null>(null);
  const [installLog, setInstallLog] = useState('جاهز لفحص أو تنزيل الأدوات الناقصة...\n');

  // Floating chat bubble
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      content: 'مرحباً! أنا المساعد المشترك. أعمل وفق قاعدة الجودة أولاً، وأطّلع على حالة tools.json وذاكرة الأخطاء.'
    }
  ]);
  const dragState = useRef({ dragging: false, moved: false, offsetX: 0, offsetY: 0 });

  useEffect(() => {
    localStorage.setItem('the_tool_v2_tracks', JSON.stringify(tracks));
  }, [tracks]);

  useEffect(() => {
    localStorage.setItem('the_tool_v2_tools', JSON.stringify(tools));
  }, [tools]);

  useEffect(() => {
    localStorage.setItem('the_tool_v2_settings', JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem('the_tool_v2_errors', JSON.stringify(errors));
  }, [errors]);

  const notify = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3000);
  };

  const resolveCover = (t: Track) =>
    t.customCoverImage || (t.videos[0]?.thumbnailDataUrl ?? t.coverImage ?? '');

  const activeTrack = useMemo(
    () => tracks.find((t) => t.id === activeTrackId) || null,
    [tracks, activeTrackId]
  );

  const filteredTools = useMemo(() => {
    let list = [...tools];
    if (toolsTrackFilter !== 'all') {
      const tr = tracks.find((t) => t.id === toolsTrackFilter);
      const setIds = new Set(tr?.tools || []);
      list = list.filter((t) => setIds.has(t.id));
    }
    if (toolsCatFilter !== 'all') {
      list = list.filter((t) => t.category === toolsCatFilter);
    }
    if (toolsSearch.trim()) {
      const q = toolsSearch.trim().toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
      );
    }
    return list;
  }, [tools, tracks, toolsTrackFilter, toolsCatFilter, toolsSearch]);

  const foundCount = useMemo(() => tools.filter((t) => t.status === 'found').length, [tools]);

  const openConfirmDownload = async (tool: ToolEntry) => {
    setConfirmTool(tool);
    setConfirmSizeLabel('جارٍ التحقق من الحجم...');
    if (tool.size_source === 'npm' && tool.npm_package) {
      try {
        const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(tool.npm_package)}/latest`);
        const data = await res.json();
        const bytes = data?.dist?.unpackedSize;
        if (bytes) {
          setConfirmSizeLabel(`${(bytes / (1024 * 1024)).toFixed(1)} م.ب · مؤكد (confirmed)`);
          return;
        }
      } catch {
        // fallback below
      }
    }
    if (tool.estimated_size_bytes) {
      setConfirmSizeLabel(
        `${Math.round(tool.estimated_size_bytes / (1024 * 1024))} م.ب · تقديري (estimate)`
      );
    } else {
      setConfirmSizeLabel('غير معروف (unknown)');
    }
  };

  const startConfirmedDownload = () => {
    if (!confirmTool) return;
    const target = confirmTool;
    setConfirmTool(null);
    setInstallingId(target.id);
    setInstallLog((prev) => `${prev}\n> تنفيذ: ${target.install}\n`);
    window.setTimeout(() => {
      setTools((prev) =>
        prev.map((t) =>
          t.id === target.id ? { ...t, status: 'found', output: 'تم التثبيت (معاينة)' } : t
        )
      );
      setInstallLog((prev) => `${prev}> اكتمل تثبيت ${target.name}.\n`);
      setInstallingId(null);
      notify(`تم تثبيت ${target.name}.`);
    }, 900);
  };

  const handleAddSampleVideo = () => {
    if (!activeTrack) return;
    const count = activeTrack.videos.length + 1;
    const isPortrait = activeTrack.orientation.includes('9:16');
    const vid: TrackVideo = {
      id: `vid-${Date.now()}`,
      title: `${activeTrack.name} — حلقة #${count}`,
      duration: '04:12',
      thumbnailDataUrl: makeSampleFrameDataUrl(`${activeTrack.name} #${count}`, isPortrait),
      createdAt: new Date().toISOString()
    };
    setTracks((prev) =>
      prev.map((t) => (t.id === activeTrack.id ? { ...t, videos: [...t.videos, vid] } : t))
    );
    notify('تم تسجيل الفيديو وتحديث الغلاف التلقائي.');
  };

  const handleDeleteVideo = (videoId: string) => {
    if (!activeTrack) return;
    if (!window.confirm('هل تريد حذف هذا الفيديو وملفاته نهائياً وتحديث غلاف المسار؟')) return;
    setTracks((prev) =>
      prev.map((t) =>
        t.id === activeTrack.id ? { ...t, videos: t.videos.filter((v) => v.id !== videoId) } : t
      )
    );
    notify('تم حذف الفيديو وتحديث الغلاف.');
  };

  const handleCreateTrack = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const created: Track = {
      id: `track-${Date.now()}`,
      name: newName.trim(),
      customCoverImage: newCover,
      coverImage: newCover,
      videos: [],
      language: newLanguage,
      orientation: newOrientation,
      tools: newTools.length ? newTools : ['ffmpeg'],
      styleDescription: newStyle.trim(),
      topicDirection: newTopic.trim(),
      voiceConfig: { source: 'local', localTool: 'piper', preprocess: false, externalAudioName: '' }
    };
    setTracks((prev) => [created, ...prev]);
    setNewName('');
    setNewCover('');
    setNewStyle('');
    setNewTopic('');
    setActiveTrackId(created.id);
    setView('track');
    notify(`تم حفظ المسار "${created.name}".`);
  };

  const handleTestProvider = async (p: ProviderConfig) => {
    if (!p.apiKey.trim()) {
      notify('أدخل مفتاح API أولاً.');
      return;
    }
    try {
      const isGemini = p.preset === 'gemini' || p.baseUrl.includes('googleapis.com');
      const url = isGemini
        ? `${p.baseUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(p.model)}:generateContent?key=${encodeURIComponent(p.apiKey.trim())}`
        : `${p.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: isGemini
          ? { 'Content-Type': 'application/json' }
          : { 'Content-Type': 'application/json', Authorization: `Bearer ${p.apiKey.trim()}` },
        body: JSON.stringify(
          isGemini
            ? { contents: [{ role: 'user', parts: [{ text: 'قل: جاهز' }] }] }
            : { model: p.model, messages: [{ role: 'user', content: 'قل: جاهز' }] }
        )
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      notify(`نجح الاتصال بـ ${p.name}.`);
    } catch (err) {
      notify(`فشل الاختبار: ${err instanceof Error ? err.message : 'خطأ'}`);
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatBusy) return;
    setChatInput('');
    const nextHistory: ChatMessage[] = [...chatMessages, { role: 'user', content: text }];
    setChatMessages(nextHistory);

    const primary = settings.providers.find((p) => p.id === settings.activeProviderId) || settings.providers[0];
    if (!primary?.apiKey.trim()) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'error', content: 'يرجى إدخال مفتاح API في الإعدادات أولاً.' }
      ]);
      return;
    }

    setChatBusy(true);
    try {
      const sysPrompt = `قاعدة الجودة أولاً (QUALITY-FIRST): اختر دائماً المسار الذي يمنح أعلى جودة نهائية ممكنة حتى لو كان أصعب أو أبطأ.\nالأدوات المتوفرة: ${foundCount}/${tools.length}.\nأخطاء مسجلة: ${errors.length}.`;
      const isGemini = primary.preset === 'gemini' || primary.baseUrl.includes('googleapis.com');
      const url = isGemini
        ? `${primary.baseUrl.replace(/\/+$/, '')}/models/${encodeURIComponent(primary.model)}:generateContent?key=${encodeURIComponent(primary.apiKey.trim())}`
        : `${primary.baseUrl.replace(/\/+$/, '')}/chat/completions`;
      const res = await fetch(url, {
        method: 'POST',
        headers: isGemini
          ? { 'Content-Type': 'application/json' }
          : { 'Content-Type': 'application/json', Authorization: `Bearer ${primary.apiKey.trim()}` },
        body: JSON.stringify(
          isGemini
            ? {
                systemInstruction: { parts: [{ text: sysPrompt }] },
                contents: nextHistory
                  .filter((m) => m.role !== 'error')
                  .slice(-8)
                  .map((m) => ({
                    role: m.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: m.content }]
                  }))
              }
            : {
                model: primary.model,
                messages: [
                  { role: 'system', content: sysPrompt },
                  ...nextHistory.filter((m) => m.role !== 'error').slice(-8)
                ]
              }
        )
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error?.message || `HTTP ${res.status}`);
      const reply = isGemini
        ? data?.candidates?.[0]?.content?.parts?.[0]?.text || 'تم.'
        : data?.choices?.[0]?.message?.content || 'تم.';
      setChatMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { role: 'error', content: err instanceof Error ? err.message : 'تعذر الاتصال.' }
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  const filterLangOptions = (q: string) => {
    const query = q.trim().toLowerCase();
    return LANGUAGES.filter((l) => !query || l.label.toLowerCase().includes(query) || l.code.includes(query));
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-[#0f172a] pb-24" dir="rtl">
      {toast && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl bg-[#0f172a] px-5 py-2.5 text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* HOME */}
      {view === 'home' && (
        <>
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#e2e8f0] bg-white px-6 py-3.5">
            <div className="flex items-center gap-2.5">
              <Box className="h-6 w-6 text-[#0f172a]" />
              <span className="text-xl font-extrabold">مسارات</span>
            </div>

            <nav className="flex items-center gap-4 text-sm font-semibold text-[#64748b]">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  setToolsTrackFilter('all');
                  setView('tools');
                }}
                className="cursor-pointer hover:text-[#1d4ed8]"
              >
                الأدوات
              </button>
              <button
                type="button"
                onClick={() => setView('settings')}
                className="cursor-pointer hover:text-[#1d4ed8]"
              >
                الإعدادات
              </button>
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#cbd5e1] bg-[#f1f5f9] text-xs font-bold text-[#0f172a]">
                م
              </span>
            </nav>
          </header>

          <main className="mx-auto max-w-7xl px-6 py-7">
            <div className="mb-6 flex items-center justify-between gap-4">
              <h1 className="text-3xl font-extrabold">مساراتي</h1>
              <button
                type="button"
                onClick={() => setView('create')}
                className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#1d4ed8] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#1e40af]"
              >
                <Plus className="h-4 w-4" />
                <span>مسار جديد</span>
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {tracks.map((track) => {
                const cover = resolveCover(track);
                const durationText = track.videos[0]?.duration || (track.orientation.includes('9:16') ? '9:16' : '16:9');
                return (
                  <article
                    key={track.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#e2e8f0] bg-white shadow-xs transition hover:-translate-y-0.5 hover:border-[#1d4ed8] hover:shadow-md"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTrackId(track.id);
                        setView('track');
                      }}
                      className="relative aspect-video w-full cursor-pointer overflow-hidden bg-[#0f172a] text-right"
                    >
                      {cover ? (
                        <img src={cover} alt={track.name} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_65%_35%,rgba(59,130,246,0.28),transparent_60%),#0f172a]">
                          <svg width="80%" height="46" viewBox="0 0 260 60" fill="none">
                            <path
                              d="M4 30 H34 L42 14 L50 46 L58 8 L66 52 L74 22 L82 38 L92 30 H120 L128 10 L136 50 L144 18 L152 44 L160 28 H194 L202 12 L210 48 L218 22 L226 30 H256"
                              stroke="#93c5fd"
                              strokeWidth="2"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 rounded-md border border-white/20 bg-[#0f172a]/80 px-2 py-0.5 text-xs font-bold text-white">
                        {resolveLangShort(track.language)}
                      </span>
                      <span className="absolute bottom-2 left-2.5 rounded bg-[#0f172a]/80 px-1.5 py-0.5 font-mono text-[11px] text-slate-200">
                        {durationText}
                      </span>
                    </button>

                    <div className="flex flex-1 flex-col gap-2.5 p-4">
                      <h2
                        onClick={() => {
                          setActiveTrackId(track.id);
                          setView('track');
                        }}
                        className="cursor-pointer text-base font-extrabold text-[#0f172a]"
                      >
                        {track.name}
                      </h2>
                      <div className="text-xs text-[#64748b]">
                        {track.language} · {track.orientation}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {track.tools.slice(0, 4).map((tid) => (
                          <span
                            key={tid}
                            className="rounded-md border border-[#e2e8f0] bg-[#f1f5f9] px-2 py-0.5 font-mono text-[11px] text-[#475569]"
                          >
                            {tid}
                          </span>
                        ))}
                      </div>
                      <div className="mt-auto flex items-center justify-between gap-2 border-t border-[#e2e8f0] pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTrackId(track.id);
                            setView('track');
                          }}
                          className="cursor-pointer rounded-lg border border-[#cbd5e1] bg-white px-3 py-1.5 text-xs font-bold hover:bg-[#f1f5f9]"
                        >
                          فتح المسار
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToolsTrackFilter(track.id);
                            setView('tools');
                          }}
                          className="cursor-pointer text-xs font-semibold text-[#64748b] hover:text-[#1d4ed8]"
                        >
                          فحص أدواته
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </main>
        </>
      )}

      {/* TRACK SCREEN */}
      {view === 'track' && activeTrack && (
        <>
          <header className="sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-[#e2e8f0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={() => {
                setActiveTrackId(null);
                setView('home');
              }}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#cbd5e1] bg-white px-4 py-2 text-sm font-bold hover:bg-[#f1f5f9]"
            >
              <ArrowRight className="h-4 w-4" />
              <span>الخروج من المسار</span>
            </button>
            <span className="text-lg font-extrabold">{activeTrack.name}</span>
            <span className="text-xs text-[#64748b]">
              {activeTrack.language} · {activeTrack.orientation}
            </span>
          </header>

          <main className="mx-auto max-w-5xl px-6 py-7 space-y-6">
            <section className="grid grid-cols-1 items-center gap-5 rounded-2xl border border-[#e2e8f0] bg-white p-5 md:grid-cols-[260px_1fr]">
              <div className="aspect-video overflow-hidden rounded-xl border border-[#e2e8f0] bg-[#0f172a]">
                {resolveCover(activeTrack) ? (
                  <img
                    src={resolveCover(activeTrack)}
                    alt={activeTrack.name}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-slate-300">
                    {activeTrack.orientation}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl font-extrabold">{activeTrack.name}</h1>
                <p className="text-sm text-[#475569]">
                  {activeTrack.styleDescription || 'لم يُضف وصف أسلوب بعد.'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {activeTrack.tools.map((tid) => (
                    <span
                      key={tid}
                      className="rounded-md border border-[#e2e8f0] bg-[#f1f5f9] px-2 py-0.5 font-mono text-xs"
                    >
                      {tid}
                    </span>
                  ))}
                </div>
              </div>
            </section>

            {/* Videos & Cover */}
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">فيديوهات المسار والغلاف</h2>
                  <p className="text-xs text-[#64748b]">
                    الغلاف يُؤخذ تلقائياً من أول فيديو، ويمكنك استبداله بصورة أو حذف الفيديو.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="cursor-pointer rounded-xl border border-[#cbd5e1] bg-white px-4 py-2 text-xs font-bold hover:bg-[#f1f5f9]">
                    استبدال الغلاف بصورة
                    <input
                      type="file"
                      accept="image/*"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          setTracks((prev) =>
                            prev.map((t) =>
                              t.id === activeTrack.id
                                ? { ...t, customCoverImage: String(reader.result || '') }
                                : t
                            )
                          );
                          notify('تم تحديث غلاف المسار.');
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleAddSampleVideo}
                    className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e40af]"
                  >
                    + تسجيل فيديو في المسار
                  </button>
                </div>
              </div>

              {activeTrack.videos.length === 0 ? (
                <p className="text-xs text-[#64748b]">لا توجد فيديوهات مسجلة بعد.</p>
              ) : (
                <div className="space-y-2">
                  {activeTrack.videos.map((v, idx) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-[#e2e8f0] bg-[#f1f5f9] p-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={v.thumbnailDataUrl}
                          alt={v.title}
                          className="h-12 w-20 rounded-md object-cover bg-[#0f172a]"
                        />
                        <div>
                          <div className="text-sm font-bold">{v.title}</div>
                          <div className="text-xs text-[#64748b]">
                            المدة: {v.duration} {idx === 0 ? '· (مصدر الغلاف التلقائي)' : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteVideo(v.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#fca5a5] bg-[#fee2e2] px-3 py-1.5 text-xs font-bold text-[#b91c1c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>حذف الفيديو</span>
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Language & 3 Voice Sources */}
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-4">
              <h2 className="text-lg font-bold">اللغة ومصدر الصوت</h2>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <label className="text-xs font-bold">بحث أو كتابة أي لغة</label>
                  <input
                    type="text"
                    value={trackLangSearch}
                    onChange={(e) => setTrackLangSearch(e.target.value)}
                    placeholder="ابحث عن لغة أو اكتب لغة حرة..."
                    className="w-full rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                  />
                  <select
                    value={activeTrack.language}
                    onChange={(e) =>
                      setTracks((prev) =>
                        prev.map((t) =>
                          t.id === activeTrack.id ? { ...t, language: e.target.value } : t
                        )
                      )
                    }
                    className="w-full rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                  >
                    {trackLangSearch.trim() && (
                      <option value={trackLangSearch.trim()}>
                        لغة مخصصة: {trackLangSearch.trim()}
                      </option>
                    )}
                    {filterLangOptions(trackLangSearch).map((l) => (
                      <option key={l.code} value={l.label}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold">مصدر الصوت (متوافق مع اللغة المختارة)</label>
                  {(['local', 'api', 'external'] as VoiceSource[]).map((src) => {
                    const code = resolveLangCode(activeTrack.language);
                    const supportedLocal = LOCAL_VOICE_ENGINES.filter(
                      (eng) => code === 'custom' || eng.langs.includes(code)
                    );
                    const current = activeTrack.voiceConfig?.source || 'local';
                    return (
                      <label
                        key={src}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border p-2.5 text-xs ${
                          current === src
                            ? 'border-[#1d4ed8] bg-[#eff6ff]'
                            : 'border-[#e2e8f0] bg-[#f8fafc]'
                        }`}
                      >
                        <input
                          type="radio"
                          checked={current === src}
                          onChange={() =>
                            setTracks((prev) =>
                              prev.map((t) =>
                                t.id === activeTrack.id
                                  ? {
                                      ...t,
                                      voiceConfig: {
                                        ...(t.voiceConfig || {
                                          localTool: 'piper',
                                          preprocess: false,
                                          externalAudioName: ''
                                        }),
                                        source: src
                                      }
                                    }
                                  : t
                              )
                            )
                          }
                        />
                        <div>
                          <strong>
                            {src === 'local'
                              ? `أدوات محلية (${supportedLocal.map((e) => e.id).join(' / ') || 'لا يوجد لهذه اللغة'})`
                              : src === 'api'
                                ? `صوت عبر API (${settings.ttsProvider} · ${settings.ttsModel})`
                                : 'ملف صوتي خارجي (رفع من جهازك)'}
                          </strong>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs">
                <span>
                  {resolveLangCode(activeTrack.language) === 'ar'
                    ? 'تفعيل التشكيل العربي التلقائي قبل النطق (اختياري — يمكن تخطيه)'
                    : 'معالجة مسبقة اختيارية / وسوم التعبير الإنجليزية (اختياري)'}
                </span>
                <input
                  type="checkbox"
                  checked={Boolean(activeTrack.voiceConfig?.preprocess)}
                  onChange={(e) =>
                    setTracks((prev) =>
                      prev.map((t) =>
                        t.id === activeTrack.id
                          ? {
                              ...t,
                              voiceConfig: {
                                ...(t.voiceConfig || {
                                  source: 'local',
                                  localTool: 'piper',
                                  externalAudioName: ''
                                }),
                                preprocess: e.target.checked
                              }
                            }
                          : t
                      )
                    )
                  }
                  className="h-4 w-4 accent-[#1d4ed8]"
                />
              </label>
            </section>

            {/* Track Error Memory */}
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">ذاكرة أخطاء المسار (errors.json)</h2>
                  <p className="text-xs text-[#64748b]">سجّل أي فيديو فاشل وسببه لتجنب تكرار الخطأ.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setReportErrorOpen(true)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-xs font-bold hover:bg-[#f1f5f9]"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>الإبلاغ عن فشل فيديو</span>
                </button>
              </div>
              {errors.filter((er) => er.trackId === activeTrack.id).length === 0 ? (
                <p className="text-xs text-[#64748b]">لا توجد أخطاء مسجلة لهذا المسار.</p>
              ) : (
                <div className="space-y-2">
                  {errors
                    .filter((er) => er.trackId === activeTrack.id)
                    .map((er) => (
                      <div key={er.id} className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 text-xs">
                        <div>
                          <strong>المحاولة:</strong> {er.whatTried}
                        </div>
                        <div>
                          <strong>السبب:</strong> {er.cause}
                        </div>
                        {er.fixThatWorked && (
                          <div>
                            <strong>الحل:</strong> {er.fixThatWorked}
                          </div>
                        )}
                      </div>
                    ))}
                </div>
              )}
            </section>

            {/* 11 Pipeline Stages */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold">مراحل خط الإنتاج (11 مرحلة)</h2>
              {PIPELINE_STAGES.map((st) => (
                <div
                  key={st.num}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-start gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#cbd5e1] bg-[#eff6ff] font-mono text-sm font-extrabold text-[#1d4ed8]">
                      {String(st.num).padStart(2, '0')}
                    </span>
                    <div>
                      <h3 className="font-bold">{st.title}</h3>
                      <p className="text-xs text-[#64748b]">{st.desc}</p>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => notify(`المرحلة ${st.num}: زر الاعتماد جاهز.`)}
                      className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white"
                    >
                      اعتماد
                    </button>
                    <button
                      type="button"
                      onClick={() => notify(`المرحلة ${st.num}: زر التعديل جاهز.`)}
                      className="cursor-pointer rounded-xl border border-[#cbd5e1] px-4 py-2 text-xs font-bold"
                    >
                      تعديل
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </main>
        </>
      )}

      {/* CREATE TRACK (No separate color-codes field) */}
      {view === 'create' && (
        <>
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#e2e8f0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={() => setView('home')}
              className="cursor-pointer rounded-xl border border-[#cbd5e1] px-4 py-2 text-sm font-bold"
            >
              إلغاء والعودة
            </button>
            <span className="text-lg font-extrabold">إنشاء مسار جديد</span>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(
                  `البرومبت الرئيسي\nالمسار: ${newName}\nالأسلوب والألوان: ${newStyle}\nاتجاه الموضوع: ${newTopic}`
                );
                setCopiedPrompt(true);
                notify('تم نسخ البرومبت الرئيسي.');
                window.setTimeout(() => setCopiedPrompt(false), 1800);
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#e2e8f0] px-3.5 py-2 text-xs font-bold"
            >
              {copiedPrompt ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              <span>نسخ البرومبت الرئيسي</span>
            </button>
          </header>

          <main className="mx-auto max-w-3xl px-6 py-7">
            <form onSubmit={handleCreateTrack} className="space-y-5 rounded-2xl border border-[#e2e8f0] bg-white p-6">
              <div>
                <label className="mb-1.5 block text-sm font-bold">اسم المسار</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold">لغة المسار (بحث أو كتابة حرة)</label>
                  <input
                    type="text"
                    value={createLangSearch}
                    onChange={(e) => setCreateLangSearch(e.target.value)}
                    placeholder="ابحث أو اكتب أي لغة..."
                    className="w-full rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                  />
                  <select
                    value={newLanguage}
                    onChange={(e) => setNewLanguage(e.target.value)}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                  >
                    {createLangSearch.trim() && (
                      <option value={createLangSearch.trim()}>
                        لغة مخصصة: {createLangSearch.trim()}
                      </option>
                    )}
                    {filterLangOptions(createLangSearch).map((l) => (
                      <option key={l.code} value={l.label}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-sm font-bold">الاتجاه</label>
                  <select
                    value={newOrientation}
                    onChange={(e) => setNewOrientation(e.target.value)}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                  >
                    <option value="أفقي (16:9)">أفقي (16:9)</option>
                    <option value="عمودي (9:16)">عمودي (9:16)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold">
                  صورة الغلاف (اختياري — يُؤخذ تلقائياً من أول فيديو)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setNewCover(String(reader.result || ''));
                    reader.readAsDataURL(file);
                  }}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold">وصف الأسلوب والألوان</label>
                <textarea
                  rows={5}
                  value={newStyle}
                  onChange={(e) => setNewStyle(e.target.value)}
                  placeholder="صف الإيقاع، زاوية التصوير، الإضاءة، واذكر الألوان وأكوادها مباشرة هنا..."
                  className="w-full rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold">الأدوات المطلوبة للمسار</label>
                <div className="flex max-h-40 flex-wrap gap-2 overflow-y-auto rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3">
                  {tools
                    .filter((t) => t.enabled !== false)
                    .map((t) => (
                      <label
                        key={t.id}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#e2e8f0] bg-white px-2.5 py-1 text-xs"
                      >
                        <input
                          type="checkbox"
                          checked={newTools.includes(t.id)}
                          onChange={(e) =>
                            setNewTools((prev) =>
                              e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id)
                            )
                          }
                        />
                        <span>{t.name}</span>
                      </label>
                    ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold">اتجاه الموضوع</label>
                <textarea
                  rows={3}
                  value={newTopic}
                  onChange={(e) => setNewTopic(e.target.value)}
                  className="w-full rounded-xl border border-[#cbd5e1] px-4 py-2.5 text-sm"
                />
              </div>

              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#1d4ed8] px-6 py-3 text-base font-bold text-white hover:bg-[#1e40af]"
              >
                حفظ المسار وفتحه
              </button>
            </form>
          </main>
        </>
      )}

      {/* TOOLS & SCAN */}
      {view === 'tools' && (
        <>
          <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-4 border-b border-[#e2e8f0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={() => setView('home')}
              className="cursor-pointer rounded-xl border border-[#cbd5e1] px-4 py-2 text-sm font-bold"
            >
              العودة للرئيسية
            </button>
            <span className="text-lg font-extrabold">الأدوات وفحص الجهاز ({tools.length})</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setAddToolOpen(true)}
                className="cursor-pointer rounded-xl border border-[#cbd5e1] px-4 py-2 text-sm font-bold"
              >
                + إضافة أداة
              </button>
              <button
                type="button"
                onClick={() => notify('تم تحديث فحص الأدوات.')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#1d4ed8] px-4 py-2 text-sm font-bold text-white"
              >
                <RefreshCw className="h-4 w-4" />
                <span>إعادة الفحص</span>
              </button>
            </div>
          </header>

          <main className="mx-auto max-w-6xl px-6 py-7 space-y-5">
            <div className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">تصفية حسب المسار</label>
                  <select
                    value={toolsTrackFilter}
                    onChange={(e) => setToolsTrackFilter(e.target.value)}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm"
                  >
                    <option value="all">جميع الأدوات ({tools.length})</option>
                    {tracks.map((tr) => (
                      <option key={tr.id} value={tr.id}>
                        أدوات مسار: {tr.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">تصفية حسب الفئة</label>
                  <select
                    value={toolsCatFilter}
                    onChange={(e) => setToolsCatFilter(e.target.value)}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm"
                  >
                    <option value="all">جميع الفئات</option>
                    <option value="engine">engine</option>
                    <option value="skill-pack">skill-pack</option>
                    <option value="audio">audio</option>
                    <option value="editing-helper">editing-helper</option>
                    <option value="content-intelligence">content-intelligence</option>
                    <option value="pipeline">pipeline</option>
                    <option value="paid-optional">paid-optional</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <input
                  type="text"
                  value={toolsSearch}
                  onChange={(e) => setToolsSearch(e.target.value)}
                  placeholder="ابحث باسم الأداة..."
                  className="w-full max-w-sm rounded-xl border border-[#cbd5e1] px-3.5 py-2 text-sm"
                />
                <div className="text-xs text-[#64748b]">
                  المعروض: <strong>{filteredTools.length}</strong> · متوفر: <strong>{foundCount}</strong>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              {filteredTools.map((tool) => {
                const isPaidOpt = tool.category === 'paid-optional';
                const isDisabled = isPaidOpt && tool.enabled === false;
                return (
                  <article
                    key={tool.id}
                    className={`flex flex-col justify-between gap-4 rounded-2xl border border-[#e2e8f0] bg-white p-4 sm:flex-row sm:items-start ${
                      isDisabled ? 'opacity-70' : ''
                    }`}
                  >
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold">{tool.name}</span>
                        <span className="font-mono text-xs text-[#64748b]">{tool.category}</span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-xs font-bold ${
                            tool.status === 'found'
                              ? 'border-[#86efac] bg-[#dcfce7] text-[#15803d]'
                              : tool.status === 'missing'
                                ? 'border-[#fde047] bg-[#fef9c3] text-[#854d0e]'
                                : 'border-[#fca5a5] bg-[#fee2e2] text-[#b91c1c]'
                          }`}
                        >
                          {tool.status === 'found' ? 'موجود' : tool.status === 'missing' ? 'غير موجود' : 'فشل'}
                        </span>
                        {tool.verify && (
                          <span className="rounded-md border border-[#cbd5e1] bg-[#eff6ff] px-2 py-0.5 text-xs font-bold text-[#1d4ed8]">
                            تحقق (verify)
                          </span>
                        )}
                        {isDisabled && (
                          <span className="rounded-md border border-[#cbd5e1] bg-[#f1f5f9] px-2 py-0.5 text-xs font-bold text-[#64748b]">
                            معطّل افتراضياً
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#475569]">{tool.description}</p>
                      <div className="text-xs text-[#64748b]">
                        التكلفة: {tool.cost} · الرخصة: {tool.license} · المتطلبات:{' '}
                        {tool.needs.length ? tool.needs.join('، ') : 'لا يوجد'}
                      </div>
                      <div
                        dir="ltr"
                        className="rounded-lg border border-[#e2e8f0] bg-[#f8fafc] px-3 py-1 font-mono text-xs"
                      >
                        detect: {tool.detect}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end gap-2">
                      {tool.status === 'found' ? (
                        <button
                          type="button"
                          disabled
                          className="rounded-xl border border-[#e2e8f0] px-4 py-2 text-xs font-bold text-[#64748b]"
                        >
                          مثبت مسبقاً
                        </button>
                      ) : !tool.install ? (
                        tool.repo_url && (
                          <a
                            href={tool.repo_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-xl border border-[#cbd5e1] px-4 py-2 text-xs font-bold hover:bg-[#f1f5f9]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>فتح صفحة المستودع</span>
                          </a>
                        )
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(installingId) || isDisabled}
                          onClick={() => openConfirmDownload(tool)}
                          className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white hover:bg-[#1e40af] disabled:opacity-50"
                        >
                          {installingId === tool.id ? 'جارٍ التنزيل...' : 'تنزيل'}
                        </button>
                      )}

                      {isPaidOpt && (
                        <label className="flex cursor-pointer items-center gap-1.5 text-xs">
                          <input
                            type="checkbox"
                            checked={Boolean(tool.enabled)}
                            onChange={(e) =>
                              setTools((prev) =>
                                prev.map((t) =>
                                  t.id === tool.id ? { ...t, enabled: e.target.checked } : t
                                )
                              )
                            }
                          />
                          <span>{tool.enabled ? 'مفعّل' : 'تفعيل الأداة'}</span>
                        </label>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>

            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5">
              <h3 className="mb-2 text-sm font-bold">سجل التثبيت المباشر</h3>
              <pre
                dir="ltr"
                className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-xl bg-[#0f172a] p-3 font-mono text-xs text-slate-200"
              >
                {installLog}
              </pre>
            </section>
          </main>
        </>
      )}

      {/* SETTINGS & MULTI-PROVIDERS */}
      {view === 'settings' && (
        <>
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#e2e8f0] bg-white px-6 py-3.5">
            <button
              type="button"
              onClick={() => setView('home')}
              className="cursor-pointer rounded-xl border border-[#cbd5e1] px-4 py-2 text-sm font-bold"
            >
              العودة للرئيسية
            </button>
            <span className="text-lg font-extrabold">الإعدادات والتحديثات</span>
            <button
              type="button"
              onClick={() => notify('تم حفظ الإعدادات والمفاتيح.')}
              className="cursor-pointer rounded-xl bg-[#1d4ed8] px-5 py-2 text-sm font-bold text-white"
            >
              حفظ الإعدادات
            </button>
          </header>

          <main className="mx-auto max-w-3xl px-6 py-7 space-y-5">
            <section className="rounded-2xl border border-[#e2e8f0] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">مزودو الذكاء الاصطناعي المشتركون</h2>
                  <p className="text-xs text-[#64748b]">في Electron تُخزن المفاتيح مشفرة عبر safeStorage.</p>
                </div>
                <div className="flex gap-2">
                  {(['gemini', 'nvidia', 'custom'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setSettings((s) => ({
                          ...s,
                          providers: [
                            ...s.providers,
                            {
                              id: `prov-${Date.now()}`,
                              preset,
                              name:
                                preset === 'gemini'
                                  ? 'Google AI Studio (Gemini)'
                                  : preset === 'nvidia'
                                    ? 'NVIDIA NIM'
                                    : 'مزود OpenAI مخصص',
                              baseUrl:
                                preset === 'gemini'
                                  ? 'https://generativelanguage.googleapis.com/v1beta'
                                  : preset === 'nvidia'
                                    ? 'https://integrate.api.nvidia.com/v1'
                                    : 'https://api.groq.com/openai/v1',
                              apiKey: '',
                              model:
                                preset === 'gemini'
                                  ? 'gemini-2.5-flash'
                                  : preset === 'nvidia'
                                    ? 'meta/llama-3.3-70b-instruct'
                                    : 'llama-3.3-70b-versatile'
                            }
                          ]
                        }))
                      }
                      className="cursor-pointer rounded-lg border border-[#cbd5e1] px-3 py-1.5 text-xs font-bold"
                    >
                      + {preset === 'gemini' ? 'Gemini' : preset === 'nvidia' ? 'NVIDIA' : 'مخصص'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold">المزود النشط</label>
                  <select
                    value={settings.activeProviderId}
                    onChange={(e) => setSettings((s) => ({ ...s, activeProviderId: e.target.value }))}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm"
                  >
                    {settings.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold">المزود الاحتياطي (اختياري)</label>
                  <select
                    value={settings.fallbackProviderId}
                    onChange={(e) => setSettings((s) => ({ ...s, fallbackProviderId: e.target.value }))}
                    className="w-full rounded-xl border border-[#cbd5e1] px-3 py-2 text-sm"
                  >
                    <option value="">بدون</option>
                    {settings.providers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                {settings.providers.map((p) => (
                  <div
                    key={p.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      p.id === settings.activeProviderId
                        ? 'border-[#1d4ed8] bg-[#eff6ff]'
                        : 'border-[#e2e8f0] bg-[#f8fafc]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <strong className="text-sm">{p.name}</strong>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleTestProvider(p)}
                          className="cursor-pointer rounded-lg border border-[#cbd5e1] bg-white px-3 py-1 text-xs font-bold"
                        >
                          اختبار الاتصال
                        </button>
                        {settings.providers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setSettings((s) => ({
                                ...s,
                                providers: s.providers.filter((x) => x.id !== p.id)
                              }))
                            }
                            className="cursor-pointer rounded-lg border border-[#fca5a5] bg-[#fee2e2] px-3 py-1 text-xs font-bold text-[#b91c1c]"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={p.name}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            providers: s.providers.map((x) =>
                              x.id === p.id ? { ...x, name: e.target.value } : x
                            )
                          }))
                        }
                        placeholder="الاسم"
                        className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={p.model}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            providers: s.providers.map((x) =>
                              x.id === p.id ? { ...x, model: e.target.value } : x
                            )
                          }))
                        }
                        placeholder="Model"
                        className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={p.baseUrl}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            providers: s.providers.map((x) =>
                              x.id === p.id ? { ...x, baseUrl: e.target.value } : x
                            )
                          }))
                        }
                        placeholder="Base URL"
                        className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 font-mono text-xs"
                      />
                      <input
                        type="password"
                        dir="ltr"
                        value={p.apiKey}
                        onChange={(e) =>
                          setSettings((s) => ({
                            ...s,
                            providers: s.providers.map((x) =>
                              x.id === p.id ? { ...x, apiKey: e.target.value } : x
                            )
                          }))
                        }
                        placeholder="API Key"
                        className="rounded-lg border border-[#cbd5e1] bg-white px-3 py-2 font-mono text-xs"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </main>
        </>
      )}

      {/* PRE-DOWNLOAD CONFIRMATION DIALOG */}
      {confirmTool && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-2xl space-y-4">
            <h2 className="text-lg font-extrabold">تأكيد تنزيل الأداة</h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between rounded-lg bg-[#f8fafc] p-2.5">
                <span>الأداة</span>
                <strong>{confirmTool.name}</strong>
              </div>
              <div className="flex justify-between rounded-lg bg-[#f8fafc] p-2.5">
                <span>حجم التنزيل</span>
                <strong className="font-mono">{confirmSizeLabel}</strong>
              </div>
              <div className="flex justify-between rounded-lg bg-[#f8fafc] p-2.5">
                <span>الاعتماديات</span>
                <span>{confirmTool.needs.join('، ') || 'لا توجد'}</span>
              </div>
              <div dir="ltr" className="rounded-lg bg-[#0f172a] p-2.5 font-mono text-slate-200">
                {confirmTool.install}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={startConfirmedDownload}
                className="cursor-pointer rounded-xl bg-[#1d4ed8] px-5 py-2.5 text-sm font-bold text-white"
              >
                بدء التنزيل
              </button>
              <button
                type="button"
                onClick={() => setConfirmTool(null)}
                className="cursor-pointer rounded-xl border border-[#cbd5e1] px-5 py-2.5 text-sm font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD TOOL MODAL */}
      {addToolOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setTools((prev) => [
                ...prev,
                {
                  ...newToolForm,
                  install: newToolForm.install.trim() || null,
                  verify: !newToolForm.install.trim(),
                  needs: newToolForm.needs.split(',').map((s) => s.trim()).filter(Boolean),
                  enabled: newToolForm.category !== 'paid-optional',
                  status: 'missing',
                  output: ''
                }
              ]);
              setAddToolOpen(false);
              notify('تمت إضافة الأداة إلى السجل.');
            }}
            className="w-full max-w-xl rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-2xl space-y-3"
          >
            <h2 className="text-lg font-extrabold">إضافة أداة إلى السجل</h2>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <input
                required
                placeholder="id"
                value={newToolForm.id}
                onChange={(e) => setNewToolForm((f) => ({ ...f, id: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 font-mono"
              />
              <input
                required
                placeholder="الاسم"
                value={newToolForm.name}
                onChange={(e) => setNewToolForm((f) => ({ ...f, name: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2"
              />
              <select
                value={newToolForm.category}
                onChange={(e) => setNewToolForm((f) => ({ ...f, category: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2"
              >
                <option value="engine">engine</option>
                <option value="skill-pack">skill-pack</option>
                <option value="audio">audio</option>
                <option value="editing-helper">editing-helper</option>
                <option value="content-intelligence">content-intelligence</option>
                <option value="pipeline">pipeline</option>
                <option value="paid-optional">paid-optional</option>
              </select>
              <input
                required
                placeholder="أمر detect"
                value={newToolForm.detect}
                onChange={(e) => setNewToolForm((f) => ({ ...f, detect: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 font-mono"
              />
              <input
                placeholder="أمر install (اختياري)"
                value={newToolForm.install}
                onChange={(e) => setNewToolForm((f) => ({ ...f, install: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 font-mono"
              />
              <input
                placeholder="repo_url"
                value={newToolForm.repo_url}
                onChange={(e) => setNewToolForm((f) => ({ ...f, repo_url: e.target.value }))}
                className="rounded-lg border border-[#cbd5e1] px-3 py-2 font-mono"
              />
            </div>
            <textarea
              placeholder="الوصف"
              value={newToolForm.description}
              onChange={(e) => setNewToolForm((f) => ({ ...f, description: e.target.value }))}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button type="submit" className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white">
                إضافة
              </button>
              <button type="button" onClick={() => setAddToolOpen(false)} className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* REPORT ERROR MODAL */}
      {reportErrorOpen && activeTrack && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0f172a]/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setErrors((prev) => [
                {
                  id: `err-${Date.now()}`,
                  timestamp: new Date().toISOString(),
                  trackId: activeTrack.id,
                  whatTried: errTried,
                  cause: errCause,
                  fixThatWorked: errFix
                },
                ...prev
              ]);
              setErrTried('');
              setErrCause('');
              setErrFix('');
              setReportErrorOpen(false);
              notify('تم تسجيل الفشل في errors.json.');
            }}
            className="w-full max-w-md rounded-2xl border border-[#cbd5e1] bg-white p-6 shadow-2xl space-y-3"
          >
            <h2 className="text-lg font-extrabold">الإبلاغ عن فشل فيديو</h2>
            <input
              required
              placeholder="ما الذي تم تجربته؟"
              value={errTried}
              onChange={(e) => setErrTried(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <textarea
              required
              placeholder="سبب الفشل"
              value={errCause}
              onChange={(e) => setErrCause(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <input
              placeholder="الحل الناجح (اختياري)"
              value={errFix}
              onChange={(e) => setErrFix(e.target.value)}
              className="w-full rounded-lg border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button type="submit" className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white">
                حفظ
              </button>
              <button type="button" onClick={() => setReportErrorOpen(false)} className="cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold">
                إلغاء
              </button>
            </div>
          </form>
        </div>
      )}

      {/* FLOATING DRAGGABLE CHAT BUBBLE (Royal Cobalt Blue) */}
      <button
        type="button"
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          dragState.current = { dragging: true, moved: false, offsetX: e.clientX - rect.left, offsetY: e.clientY - rect.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragState.current.dragging) return;
          const x = Math.min(Math.max(12, e.clientX - dragState.current.offsetX), window.innerWidth - 72);
          const y = Math.min(Math.max(12, e.clientY - dragState.current.offsetY), window.innerHeight - 72);
          if (Math.abs(x - settings.chatBubblePos.x) > 4 || Math.abs(y - settings.chatBubblePos.y) > 4) {
            dragState.current.moved = true;
          }
          setSettings((s) => ({ ...s, chatBubblePos: { x, y } }));
        }}
        onPointerUp={() => {
          if (!dragState.current.dragging) return;
          const moved = dragState.current.moved;
          dragState.current.dragging = false;
          if (!moved) setChatOpen((o) => !o);
        }}
        style={{ left: `${settings.chatBubblePos.x}px`, top: `${settings.chatBubblePos.y}px` }}
        className="fixed z-50 flex h-14 w-14 cursor-grab touch-none items-center justify-center rounded-full border-2 border-white bg-[#1d4ed8] text-white shadow-2xl"
        aria-label="المساعد المشترك"
      >
        <MessageSquare className="h-6 w-6" />
      </button>

      {chatOpen && (
        <aside className="fixed bottom-24 left-6 z-40 flex h-[500px] w-[390px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-2xl border border-[#cbd5e1] bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-[#e2e8f0] bg-[#f1f5f9] px-4 py-3">
            <div>
              <div className="text-sm font-extrabold">المساعد المشترك</div>
              <div className="text-[11px] text-[#64748b]">المتوفر: {foundCount}/{tools.length} · قاعدة الجودة أولاً</div>
            </div>
            <button type="button" onClick={() => setChatOpen(false)} className="cursor-pointer p-1 text-[#64748b]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <label className="flex cursor-pointer items-center gap-2 border-b border-[#e2e8f0] bg-[#eff6ff] px-4 py-2.5 text-xs">
            <input
              type="checkbox"
              checked={settings.allowAiModifyFiles}
              onChange={(e) => setSettings((s) => ({ ...s, allowAiModifyFiles: e.target.checked }))}
              className="h-4 w-4 accent-[#1d4ed8]"
            />
            <span>السماح للذكاء الاصطناعي بتعديل الأداة والملفات على جهازي</span>
          </label>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {chatMessages.map((m, i) => (
              <div
                key={i}
                className={`max-w-[90%] whitespace-pre-wrap rounded-xl px-3 py-2 text-xs ${
                  m.role === 'user'
                    ? 'mr-auto bg-[#1d4ed8] font-semibold text-white'
                    : m.role === 'error'
                      ? 'border border-[#fca5a5] bg-[#fee2e2] text-[#b91c1c]'
                      : 'ml-auto border border-[#e2e8f0] bg-[#f1f5f9]'
                }`}
              >
                {m.content}
              </div>
            ))}
          </div>
          <form onSubmit={handleSendChat} className="flex gap-2 border-t border-[#e2e8f0] p-2.5">
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="اكتب رسالتك..."
              className="flex-1 rounded-xl border border-[#cbd5e1] px-3 py-2 text-xs"
            />
            <button type="submit" disabled={chatBusy} className="cursor-pointer rounded-xl bg-[#1d4ed8] px-4 py-2 text-xs font-bold text-white">
              إرسال
            </button>
          </form>
        </aside>
      )}
    </div>
  );
}
