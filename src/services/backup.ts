import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import * as Sharing from 'expo-sharing';
import { createBackupEnvelope, readableReportHtml, workoutsCsv } from '../logic/export';
import { backupFileName, backupsToDelete, withBackup } from '../logic/backup';
import { exportData } from '../logic/metrics';
import type { AppData } from '../types';

// Папка бэкапа на телефоне — Android Storage Access Framework; доступ к ней система запоминает.
export const backupSupported = Platform.OS === 'android';

export async function pickBackupDir(): Promise<string | null> {
  try {
    const dir = await Directory.pickDirectoryAsync();
    return dir?.uri ?? null;
  } catch {
    return null; // отмена выбора
  }
}

// Имя файла по URI: у папки SAF путь закодирован в id документа («primary%3ABackup%2Fимя.json»).
const nameOf = (f: File) => decodeURIComponent(f.uri).split(/[/:]/).pop() ?? '';
const filesIn = (dir: Directory) => dir.list().filter((f): f is File => f instanceof File);

// Записывает файл бэкапа в папку и удаляет старые (оставляет 8). Ошибка — исключение, данные не меняются.
export function writeBackup(dirUri: string, data: AppData, now = new Date()): void {
  const dir = new Directory(dirUri);
  if (!dir.exists) throw new Error('missing');
  const name = backupFileName(now);
  filesIn(dir)
    .find((f) => nameOf(f) === name)
    ?.delete();
  const file = dir.createFile(name, 'application/json');
  file.write(exportData(data));
  const old = new Set(backupsToDelete(filesIn(dir).map(nameOf)));
  for (const f of filesIn(dir)) if (old.has(nameOf(f))) f.delete();
}

// Portable backup embeds local food photos as data URIs for device-to-device restore.
async function portableData(data: AppData): Promise<AppData> {
  const photos: Record<string, string> = {};
  for (const [id, uri] of Object.entries(data.food.photos)) {
    if (uri.startsWith('data:')) { photos[id] = uri; continue; }
    const source = new File(uri);
    if (!source.exists) throw new Error(`Не найден файл фотографии: ${id}`);
    const base64 = await source.base64();
    const ext = source.extension.toLowerCase();
    const mime = source.type || (ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png');
    photos[id] = `data:${mime};base64,${base64}`;
  }
  return { ...data, food: { ...data.food, photos } };
}

const stamp = (now: Date) => now.toISOString().replace(/[:.]/g, '-');
async function shareFile(file: File, mimeType: string, dialogTitle: string): Promise<void> {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing unavailable');
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle, UTI: 'public.json' });
}

export async function exportDataFile(data: AppData, now = new Date()): Promise<void> {
  const payload = await portableData(data);
  const envelope = createBackupEnvelope(payload, now);
  const file = new File(Paths.cache, `TOCHKA-Fitness-backup-${stamp(now)}.tochka`);
  if (file.exists) file.delete();
  file.create();
  file.write(JSON.stringify(envelope, null, 2));
  await shareFile(file, 'application/vnd.tochka.backup+json', 'TOCHKA Fitness — полная резервная копия');
}

export async function exportCsvFile(data: AppData, now = new Date()): Promise<void> {
  const file = new File(Paths.cache, `TOCHKA-Fitness-workouts-${stamp(now)}.csv`);
  if (file.exists) file.delete();
  file.create();
  file.write(workoutsCsv(data));
  await shareFile(file, 'text/csv', 'TOCHKA Fitness — таблица тренировок');
}

export async function exportReadableReport(data: AppData, now = new Date()): Promise<void> {
  const file = new File(Paths.cache, `TOCHKA-Fitness-report-${stamp(now)}.html`);
  if (file.exists) file.delete();
  file.create();
  file.write(readableReportHtml(data, now));
  await shareFile(file, 'text/html', 'TOCHKA Fitness — отчёт');
}

export async function readBackupFile(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/json', 'application/vnd.tochka.backup+json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets[0]) return null;
  return new File(res.assets[0].uri).text();
}

// Ошибка хранится кодом; текст — t('backup.dirError') на языке приложения.
export const BACKUP_DIR_ERROR = 'unavailable';

// Бэкап в выбранную папку; результат — в состоянии бэкапа (время или ошибка). Данные не трогаются.
export function runBackup(data: AppData, update: (fn: (d: AppData) => AppData) => void, now = new Date()): boolean {
  const dirUri = data.backup.dirUri;
  if (!backupSupported || !dirUri) return false;
  try {
    writeBackup(dirUri, data, now);
    update((d) => withBackup(d, { lastAt: now.toISOString(), error: undefined }));
    return true;
  } catch {
    update((d) => withBackup(d, { error: BACKUP_DIR_ERROR }));
    return false;
  }
}
