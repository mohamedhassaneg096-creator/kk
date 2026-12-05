const fs = require('fs');
const path = require('path');
const storage = require('./storage');
const errorMemory = require('./errorMemory');

const QUALITY_FIRST_RULE =
  'قاعدة الجودة أولاً (QUALITY-FIRST): اختر دائماً المسار الذي يمنح أعلى جودة نهائية ممكنة حتى لو كان أصعب أو أبطأ. يُمنع منعاً باتاً اختيار مسار أسهل يخفض الجودة. إذا كان المسار الأفضل غير ممكن حالياً، أخبر المستخدم صراحةً بالسبب واسأله بدلاً من تخفيض الجودة بصمت.';

function readInstalledSkillsSummary() {
  const skillsDir = storage.getSkillsDir();
  if (!fs.existsSync(skillsDir)) return 'لا توجد مهارات SKILL.md مستنسخة بعد.';
  const entries = fs.readdirSync(skillsDir, { withFileTypes: true }).filter((d) => d.isDirectory());
  if (!entries.length) return 'لا توجد مهارات SKILL.md مستنسخة بعد.';

  const lines = [];
  for (const dir of entries.slice(0, 12)) {
    const skillFile = path.join(skillsDir, dir.name, 'SKILL.md');
    if (fs.existsSync(skillFile)) {
      const firstLines = fs
        .readFileSync(skillFile, 'utf8')
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .slice(0, 3)
        .join(' ');
      lines.push(`- ${dir.name}: ${firstLines.slice(0, 160)}`);
    } else {
      lines.push(`- ${dir.name}: مجلد مهارة متاح`);
    }
  }
  return lines.join('\n');
}

function buildSystemPrompt(activeContext = {}) {
  const settings = storage.getSettings();
  const tools = storage.getTools();

  const foundTools = tools.filter((t) => t.status === 'found').map((t) => `${t.name} (${t.id})`);
  const missingCount = tools.filter((t) => t.status === 'missing').length;
  const failedCount = tools.filter((t) => t.status === 'failed').length;

  const permText = settings.allowAiModifyFiles
    ? 'مفعّلة (واجهة الخطوة الحالية، بدون تعديل ملفات فعلي بعد).'
    : 'مغلقة (للقراءة والمشورة فقط).';

  const screenContext = activeContext.trackId
    ? `الشاشة الحالية: داخل مسار "${activeContext.trackName}" (اللغة: ${activeContext.language || 'العربية'}، الاتجاه: ${activeContext.orientation || 'غير محدد'}).`
    : `الشاشة الحالية: ${activeContext.screen || 'الرئيسية'}.`;

  const errorsSummary = errorMemory.summarizeRelevantErrors(activeContext.trackId || null, 6);
  const skillsSummary = readInstalledSkillsSummary();

  return [
    'أنت المساعد الذكي المشترك داخل تطبيق سطح المكتب "الأداة" لإنتاج الفيديو حسب الأسلوب والمسارات.',
    QUALITY_FIRST_RULE,
    'إذا طلب المستخدم اقتراح أداة جديدة غير موجودة في السجل، أرفق كتلة JSON صالحة بين ```json ... ``` تحتوي على: id, name, category, detect, install, needs, cost, license, repo_url, description, size_source ليوافق المستخدم على إضافتها.',
    screenContext,
    `صلاحية تعديل الأداة والملفات: ${permText}`,
    `ملخص سجل الأدوات (tools.json): المتوفر (${foundTools.length}): ${foundTools.join('، ') || 'لا يوجد بعد'} | غير موجود: ${missingCount} | فشل: ${failedCount}.`,
    `مهارات SKILL.md المثبتة محلياً:\n${skillsSummary}`,
    `ذاكرة الأخطاء السابقة (تجنب تكرار أي خطأ مسجل هنا):\n${errorsSummary}`
  ].join('\n\n');
}

async function callSingleProvider(provider, systemPrompt, cleanMessages) {
  const apiKey = String(provider.apiKey || '').trim();
  if (!apiKey) {
    throw new Error(`مفتاح API غير مضبوط للمزود "${provider.name}".`);
  }

  const isGemini =
    provider.preset === 'gemini' || String(provider.baseUrl || '').includes('generativelanguage.googleapis.com');

  if (isGemini) {
    const base = String(provider.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const model = String(provider.model || 'gemini-2.5-flash').trim();
    const url = `${base}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const contents = cleanMessages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }]
    }));

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents
      })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error?.message || `خطأ Gemini (${res.status})`);
      err.status = res.status;
      throw err;
    }

    const reply = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!reply) throw new Error('لم يصل نص رد من Gemini.');
    return reply;
  }

  const base = String(provider.baseUrl || '').replace(/\/+$/, '');
  const model = String(provider.model || '').trim();
  if (!base || !model) {
    throw new Error(`يرجى ضبط الرابط الأساسي واسم النموذج للمزود "${provider.name}".`);
  }

  const url = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemPrompt }, ...cleanMessages]
    })
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error?.message || `خطأ من المزود (${res.status})`);
    err.status = res.status;
    throw err;
  }

  const reply = data?.choices?.[0]?.message?.content || '';
  if (!reply) throw new Error(`لم يصل رد من "${provider.name}".`);
  return reply;
}

async function sendChatMessage({ messages, context }) {
  const settings = storage.getSettings();
  const providers = settings.providers || [];
  const primary = providers.find((p) => p.id === settings.activeProviderId) || providers[0];
  if (!primary) throw new Error('لم يتم إعداد أي مزود ذكاء اصطناعي.');

  const systemPrompt = buildSystemPrompt(context);
  const cleanMessages = (Array.isArray(messages) ? messages : []).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '')
  }));

  try {
    return await callSingleProvider(primary, systemPrompt, cleanMessages);
  } catch (primaryErr) {
    const fallback = providers.find(
      (p) => p.id === settings.fallbackProviderId && p.id !== primary.id && p.apiKey
    );

    if (fallback) {
      try {
        const fbReply = await callSingleProvider(fallback, systemPrompt, cleanMessages);
        return `[تم التحويل تلقائياً إلى المزود الاحتياطي: ${fallback.name}]\n\n${fbReply}`;
      } catch (fbErr) {
        errorMemory.logError({
          trackId: context?.trackId || null,
          whatTried: `الاتصال بـ ${primary.name} ثم الاحتياطي ${fallback.name}`,
          cause: `${primaryErr.message} / ${fbErr.message}`
        });
        throw fbErr;
      }
    }

    errorMemory.logError({
      trackId: context?.trackId || null,
      whatTried: `الاتصال بالمزود ${primary.name}`,
      cause: primaryErr.message
    });
    throw primaryErr;
  }
}

async function testProviderConnection(provider) {
  const start = Date.now();
  const reply = await callSingleProvider(provider, 'أجب بكلمة واحدة: جاهز.', [
    { role: 'user', content: 'اختبار اتصال' }
  ]);
  return {
    ok: true,
    latencyMs: Date.now() - start,
    sample: reply.slice(0, 80)
  };
}

module.exports = {
  buildSystemPrompt,
  sendChatMessage,
  testProviderConnection
};
