const { exec, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const storage = require('./storage');
const errorMemory = require('./errorMemory');

let activeInstallChild = null;

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'غير معروف';
  const units = ['بايت', 'ك.ب', 'م.ب', 'ج.ب'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function getFreeDiskSpaceBytes() {
  try {
    const stat = fs.statfsSync(storage.getDataDir());
    return Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return null;
  }
}

function runDetectCommand(tool) {
  return new Promise((resolve) => {
    const trimmed = String(tool.detect || '').trim();
    if (!trimmed) {
      resolve({ status: 'failed', output: 'أمر الفحص غير محدد.' });
      return;
    }

    // Skill-pack detection inside <appdata>/skills/<id>
    if (trimmed.startsWith('skill:')) {
      const skillId = trimmed.slice('skill:'.length).trim() || tool.id;
      const skillDir = path.join(storage.getSkillsDir(), skillId);
      const skillMd = path.join(skillDir, 'SKILL.md');
      if (fs.existsSync(skillMd)) {
        resolve({ status: 'found', output: `SKILL.md موجود في ${skillDir}` });
      } else if (fs.existsSync(skillDir)) {
        resolve({ status: 'found', output: `مجلد المهارة موجود في ${skillDir}` });
      } else {
        resolve({ status: 'missing', output: `غير مستنسخ في ${skillDir}` });
      }
      return;
    }

    const looksLikePath =
      !trimmed.includes(' ') &&
      (trimmed.includes('\\') || trimmed.includes('/') || trimmed.endsWith('.exe'));
    if (looksLikePath) {
      const exists = fs.existsSync(trimmed);
      resolve({
        status: exists ? 'found' : 'missing',
        output: exists ? `تم العثور على الملف: ${trimmed}` : `الملف غير موجود: ${trimmed}`
      });
      return;
    }

    exec(trimmed, { timeout: 10000, windowsHide: true }, (error, stdout, stderr) => {
      const combined = [stdout, stderr].filter(Boolean).join('\n').trim();
      if (!error) {
        const firstLine = combined.split(/\r?\n/)[0] || 'متوفر';
        resolve({ status: 'found', output: firstLine });
        return;
      }

      const lower = `${error.message || ''} ${combined}`.toLowerCase();
      const isMissing =
        error.code === 127 ||
        error.code === 9009 ||
        error.code === 'ENOENT' ||
        lower.includes('not recognized') ||
        lower.includes('not found') ||
        lower.includes('no module named') ||
        lower.includes('cannot find') ||
        lower.includes('غير معترف به');

      if (isMissing) {
        resolve({ status: 'missing', output: combined || error.message });
      } else if (error.code === 1 && (lower.includes('empty') || lower.includes('not installed'))) {
        resolve({ status: 'missing', output: combined || error.message });
      } else {
        resolve({ status: 'failed', output: combined || error.message });
      }
    });
  });
}

async function fetchNpmSize(pkgName) {
  const res = await fetch(`https://registry.npmjs.org/${encodeURIComponent(pkgName)}/latest`, {
    signal: AbortSignal.timeout(5000)
  });
  if (!res.ok) return null;
  const data = await res.json();
  const size = data?.dist?.unpackedSize;
  return Number.isFinite(size) && size > 0 ? size : null;
}

async function fetchGithubSize(repoUrl) {
  const match = String(repoUrl || '').match(/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (!match) return null;
  const owner = match[1];
  const repo = match[2].replace(/\.git$/i, '');

  // Check latest release asset size first
  try {
    const relRes = await fetch(`https://api.github.com/repos/${owner}/${repo}/releases/latest`, {
      headers: { 'User-Agent': 'The-Tool-App' },
      signal: AbortSignal.timeout(5000)
    });
    if (relRes.ok) {
      const rel = await relRes.json();
      const assets = Array.isArray(rel.assets) ? rel.assets : [];
      const totalAssets = assets.reduce((sum, a) => sum + (Number(a.size) || 0), 0);
      if (totalAssets > 0) return totalAssets;
    }
  } catch {
    // fallback to repo metadata
  }

  const repoRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
    headers: { 'User-Agent': 'The-Tool-App' },
    signal: AbortSignal.timeout(5000)
  });
  if (!repoRes.ok) return null;
  const info = await repoRes.json();
  if (Number.isFinite(info.size) && info.size > 0) {
    return info.size * 1024; // GitHub reports size in KB
  }
  return null;
}

async function fetchHttpContentLength(url) {
  if (!url || !url.startsWith('http')) return null;
  const res = await fetch(url, {
    method: 'HEAD',
    signal: AbortSignal.timeout(5000)
  });
  const len = Number(res.headers.get('content-length'));
  return Number.isFinite(len) && len > 0 ? len : null;
}

function buildInstallCommand(tool) {
  if (!tool.install) return null;
  if (tool.category === 'skill-pack' && tool.install.startsWith('git clone ')) {
    const targetDir = path.join(storage.getSkillsDir(), tool.id);
    return `${tool.install} "${targetDir}"`;
  }
  return tool.install;
}

async function prepareInstallConfirmation(toolId) {
  const tools = storage.getTools();
  const tool = tools.find((t) => t.id === toolId);
  if (!tool) throw new Error('الأداة غير موجودة.');
  if (!tool.install) throw new Error('لا يوجد أمر تثبيت موثق لهذه الأداة.');

  let sizeBytes = null;
  let sizeAccuracy = 'unknown';

  try {
    if (tool.size_source === 'npm' && tool.npm_package) {
      sizeBytes = await fetchNpmSize(tool.npm_package);
      if (sizeBytes) sizeAccuracy = 'confirmed';
    } else if (tool.size_source === 'github' && tool.repo_url) {
      sizeBytes = await fetchGithubSize(tool.repo_url);
      if (sizeBytes) sizeAccuracy = 'confirmed';
    } else if (tool.size_source === 'http' && tool.repo_url) {
      sizeBytes = await fetchHttpContentLength(tool.repo_url);
      if (sizeBytes) sizeAccuracy = 'confirmed';
    }
  } catch {
    sizeBytes = null;
  }

  if (!sizeBytes && Number.isFinite(tool.estimated_size_bytes) && tool.estimated_size_bytes > 0) {
    sizeBytes = tool.estimated_size_bytes;
    sizeAccuracy = 'estimate';
  }

  const freeBytes = getFreeDiskSpaceBytes();
  const missingDependencies = [];
  for (const depId of tool.needs || []) {
    const depTool = tools.find((t) => t.id === depId);
    if (depTool && depTool.status !== 'found') {
      missingDependencies.push(depTool.name);
    } else if (!depTool) {
      missingDependencies.push(depId);
    }
  }

  return {
    toolId: tool.id,
    name: tool.name,
    command: buildInstallCommand(tool),
    sizeText: sizeBytes ? formatBytes(sizeBytes) : 'غير معروف',
    sizeAccuracy,
    freeDiskText: freeBytes ? formatBytes(freeBytes) : 'غير متاح',
    extraDependencies: missingDependencies
  };
}

async function scanAllTools() {
  const tools = storage.getTools();
  const updated = [];
  for (const tool of tools) {
    const result = await runDetectCommand(tool);
    updated.push({
      ...tool,
      status: result.status,
      output: result.output,
      lastCheckedAt: new Date().toISOString()
    });
  }
  storage.saveTools(updated);
  return updated;
}

async function installTool(toolId, onLog) {
  const tools = storage.getTools();
  const target = tools.find((t) => t.id === toolId);
  if (!target) {
    return { ok: false, error: 'الأداة غير موجودة في السجل.' };
  }
  if (!target.install) {
    return { ok: false, error: 'لا يوجد أمر تثبيت موثق — افتح صفحة المستودع للتحقق.' };
  }

  const preCheck = await runDetectCommand(target);
  if (preCheck.status === 'found') {
    const updatedTools = tools.map((t) =>
      t.id === toolId
        ? { ...t, status: 'found', output: preCheck.output, lastCheckedAt: new Date().toISOString() }
        : t
    );
    storage.saveTools(updatedTools);
    onLog(`[تنبيه] الأداة ${target.name} موجودة بالفعل على الجهاز — لن يتم إعادة تثبيتها.\n`);
    return { ok: true, skipped: true, tools: updatedTools };
  }

  if (target.category === 'skill-pack') {
    fs.mkdirSync(storage.getSkillsDir(), { recursive: true });
  }

  const command = buildInstallCommand(target);
  onLog(`> تنفيذ: ${command}\n`);

  let logTail = '';
  let wasCancelled = false;

  const exitCode = await new Promise((resolve) => {
    const child = spawn(command, {
      shell: true,
      windowsHide: true
    });
    activeInstallChild = { child, cancel: () => { wasCancelled = true; child.kill(); } };

    const handleChunk = (chunk) => {
      const text = chunk.toString('utf8');
      logTail = (logTail + text).slice(-1200);
      onLog(text);
    };

    child.stdout.on('data', handleChunk);
    child.stderr.on('data', handleChunk);
    child.on('error', (err) => {
      logTail += `\n${err.message}`;
      onLog(`\n[خطأ تشغيل]: ${err.message}\n`);
      resolve(1);
    });
    child.on('close', (code) => {
      activeInstallChild = null;
      resolve(code ?? 1);
    });
  });

  const postCheck = await runDetectCommand(target);
  const nextStatus = postCheck.status === 'found' ? 'found' : wasCancelled ? 'missing' : exitCode === 0 ? 'missing' : 'failed';

  if (nextStatus !== 'found' && !wasCancelled) {
    errorMemory.logError({
      toolId: target.id,
      whatTried: `تثبيت ${target.name} بالأمر: ${command}`,
      cause: logTail.trim().split(/\r?\n/).slice(-3).join(' | ') || `خرج برمز ${exitCode}`
    });
  }

  const latestTools = storage.getTools().map((t) =>
    t.id === toolId
      ? {
          ...t,
          status: nextStatus,
          output: wasCancelled
            ? 'تم إلغاء التنزيل بواسطة المستخدم'
            : postCheck.output || `انتهى برمز خروج ${exitCode}`,
          lastCheckedAt: new Date().toISOString()
        }
      : t
  );
  storage.saveTools(latestTools);

  onLog(
    wasCancelled
      ? '\n> تم إلغاء التثبيت.\n'
      : `\n> انتهت العملية. الحالة: ${nextStatus === 'found' ? 'موجود' : nextStatus === 'failed' ? 'فشل' : 'غير مكتمل'}\n`
  );

  return { ok: nextStatus === 'found', cancelled: wasCancelled, tools: latestTools };
}

function cancelActiveInstall() {
  if (activeInstallChild) {
    activeInstallChild.cancel();
    return true;
  }
  return false;
}

module.exports = {
  scanAllTools,
  prepareInstallConfirmation,
  installTool,
  cancelActiveInstall
};
