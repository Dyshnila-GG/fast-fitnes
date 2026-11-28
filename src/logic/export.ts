import type { AppData, Session } from '../types';
import { getExercise, getTemplate } from '../data/program';

export const BACKUP_FORMAT = 'tochka-fitness-backup';
export const BACKUP_FORMAT_VERSION = 1;
export type BackupEnvelope = {
  format: typeof BACKUP_FORMAT;
  formatVersion: number;
  app: 'TOCHKA Fitness';
  createdAt: string;
  checksum: string;
  payload: AppData;
};

// CRC-32 detects accidental corruption; it is not a cryptographic signature.
export function checksumText(value: string): string {
  let crc = 0xffffffff;
  for (let i = 0; i < value.length; i++) {
    crc ^= value.charCodeAt(i);
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export function createBackupEnvelope(payload: AppData, createdAt = new Date()): BackupEnvelope {
  return {
    format: BACKUP_FORMAT,
    formatVersion: BACKUP_FORMAT_VERSION,
    app: 'TOCHKA Fitness',
    createdAt: createdAt.toISOString(),
    checksum: checksumText(JSON.stringify(payload)),
    payload,
  };
}

export function unwrapBackupEnvelope(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
  const candidate = raw as Record<string, unknown>;
  if (candidate.format !== BACKUP_FORMAT) return raw;
  if (candidate.formatVersion !== BACKUP_FORMAT_VERSION || !candidate.payload || typeof candidate.payload !== 'object') {
    throw new Error('Неподдерживаемая версия резервной копии TOCHKA.');
  }
  if (typeof candidate.checksum !== 'string' || checksumText(JSON.stringify(candidate.payload)) !== candidate.checksum) {
    throw new Error('Файл повреждён: контрольная сумма не совпадает.');
  }
  return candidate.payload;
}

const csvCell = (value: unknown) => {
  const text = value == null ? '' : String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
};
const csvLine = (values: unknown[]) => values.map(csvCell).join(',');
const dateOf = (s: Session) => s.finishedAt ?? s.startedAt;

export function workoutsCsv(data: AppData): string {
  const rows: unknown[][] = [[
    'session_id','date','workout','exercise_id','exercise','variant','set_type','set_number',
    'planned_weight_lb','actual_weight_lb','planned_reps','actual_reps','planned_seconds','actual_seconds',
    'rir','completed','rest_seconds','stop_reasons','limiting_muscle','exercise_note'
  ]];
  for (const session of [...data.sessions].sort((a,b) => dateOf(a).localeCompare(dateOf(b)))) {
    let templateTitle = session.planSnapshot?.title;
    if (!templateTitle) { try { templateTitle = getTemplate(String(session.templateId)).title; } catch { templateTitle = String(session.templateId); } }
    for (const log of session.exercises) {
      let exerciseTitle = log.exerciseId;
      try { exerciseTitle = getExercise(log.exerciseId).title; } catch {}
      log.sets.forEach((set, index) => rows.push([
        session.id, dateOf(session), templateTitle, log.exerciseId, exerciseTitle, log.variant,
        set.type, index + 1, set.planWeight, set.factWeight, set.planReps, set.factReps,
        set.planSeconds, set.factSeconds, set.rir, set.done, set.actualRestSec,
        (set.stopReasons ?? (set.stopReason ? [set.stopReason] : [])).join('|'),
        set.limitingMuscle, log.comment
      ]));
    }
  }
  return '\uFEFF' + rows.map(csvLine).join('\r\n');
}

const esc = (value: unknown) => String(value ?? '').replace(/[&<>"]/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]!));
const n = (value: number | undefined) => value == null ? '—' : String(value);

export function readableReportHtml(data: AppData, createdAt = new Date()): string {
  const sessions = [...data.sessions].filter(s => s.finishedAt).sort((a,b) => dateOf(b).localeCompare(dateOf(a)));
  const workoutSections = sessions.map(session => {
    let title = session.planSnapshot?.title;
    if (!title) { try { title = getTemplate(String(session.templateId)).title; } catch { title = String(session.templateId); } }
    const exercises = session.exercises.map(log => {
      let name = log.exerciseId;
      try { name = getExercise(log.exerciseId).title; } catch {}
      const sets = log.sets.map((set, i) => '<tr><td>'+(i+1)+'</td><td>'+esc(set.type === 'warmup' ? 'Warm-up' : 'Work')+'</td><td>'+esc(n(set.factWeight))+'</td><td>'+esc(n(set.factReps))+'</td><td>'+esc(n(set.factSeconds))+'</td><td>'+esc(n(set.rir))+'</td><td>'+(set.done ? 'Yes' : 'No')+'</td></tr>').join('');
      return '<h3>'+esc(name)+' <small>('+esc(log.variant)+')</small></h3><table><thead><tr><th>Set</th><th>Type</th><th>Weight</th><th>Reps</th><th>Seconds</th><th>RIR</th><th>Done</th></tr></thead><tbody>'+sets+'</tbody></table>'+(log.comment ? '<p class="note">Note: '+esc(log.comment)+'</p>' : '');
    }).join('');
    return '<section><h2>'+esc(title)+'</h2><p class="muted">'+esc(dateOf(session))+'</p>'+exercises+'</section>';
  }).join('');
  const totalSets = sessions.reduce((sum,s)=>sum+s.exercises.reduce((a,e)=>a+e.sets.length,0),0);
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TOCHKA Fitness report</title><style>body{font:15px/1.5 -apple-system,BlinkMacSystemFont,Segoe UI,sans-serif;color:#202124;max-width:900px;margin:32px auto;padding:0 20px}h1{font-size:30px}h2{border-bottom:2px solid #222;padding-bottom:8px}h3{margin-bottom:6px}section{page-break-inside:avoid;margin:28px 0}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border:1px solid #ddd;padding:7px;text-align:left}th{background:#f3f3f3}.muted,.note{color:#666}.summary{display:flex;gap:24px;flex-wrap:wrap}.summary b{font-size:22px;display:block}@media print{body{margin:0;max-width:none}section{break-inside:avoid}}</style></head><body><h1>TOCHKA Fitness</h1><p class="muted">Training history report · Generated '+esc(createdAt.toISOString())+'</p><div class="summary"><div><b>'+sessions.length+'</b> completed workouts</div><div><b>'+totalSets+'</b> recorded sets</div><div><b>'+data.bodyWeight.length+'</b> body-weight entries</div><div><b>'+data.measurements.length+'</b> measurements</div></div>'+(workoutSections || '<p>No completed workouts recorded.</p>')+'</body></html>';
}
