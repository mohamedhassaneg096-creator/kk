const fs = require('fs');
const path = require('path');
const { app } = require('electron');

function getGlobalErrorsPath() {
  return path.join(app.getPath('userData'), 'errors.json');
}

function getTrackErrorsPath(trackId) {
  return path.join(app.getPath('userData'), 'tracks', String(trackId), 'errors.json');
}

function readErrorsFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeErrorsFile(filePath, entries) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(entries, null, 2), 'utf8');
}

function logError({ trackId = null, toolId = null, whatTried, cause, fixThatWorked = '' }) {
  const entry = {
    id: `err-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    trackId: trackId || null,
    toolId: toolId || null,
    whatTried: String(whatTried || '').trim() || 'إجراء غير محدد',
    cause: String(cause || '').trim() || 'سبب غير معروف',
    fixThatWorked: String(fixThatWorked || '').trim()
  };

  // Global errors.json
  const globalPath = getGlobalErrorsPath();
  const globalList = readErrorsFile(globalPath);
  globalList.unshift(entry);
  writeErrorsFile(globalPath, globalList.slice(0, 200));

  // Per-track errors.json
  if (trackId) {
    const trackPath = getTrackErrorsPath(trackId);
    const trackList = readErrorsFile(trackPath);
    trackList.unshift(entry);
    writeErrorsFile(trackPath, trackList.slice(0, 100));
  }

  return entry;
}

function getErrors(trackId = null) {
  if (trackId) {
    return readErrorsFile(getTrackErrorsPath(trackId));
  }
  return readErrorsFile(getGlobalErrorsPath());
}

function summarizeRelevantErrors(trackId = null, maxItems = 6) {
  const globalErrors = readErrorsFile(getGlobalErrorsPath());
  const trackErrors = trackId ? readErrorsFile(getTrackErrorsPath(trackId)) : [];
  const seen = new Set();
  const combined = [];

  for (const e of [...trackErrors, ...globalErrors]) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    combined.push(e);
    if (combined.length >= maxItems) break;
  }

  if (!combined.length) return 'لا توجد أخطاء مسجلة سابقاً.';
  return combined
    .map((e) => {
      const fix = e.fixThatWorked ? ` | الحل الناجح: ${e.fixThatWorked}` : '';
      return `- المحاولة: ${e.whatTried} | السبب: ${e.cause}${fix}`;
    })
    .join('\n');
}

module.exports = {
  logError,
  getErrors,
  summarizeRelevantErrors
};
