import { defaultData } from '../store/defaults';
import { createBackupEnvelope, unwrapBackupEnvelope, workoutsCsv, readableReportHtml } from './export';

describe('TOCHKA export formats', () => {
  it('creates and validates a versioned backup envelope', () => {
    const data = defaultData();
    const envelope = createBackupEnvelope(data, new Date('2026-11-28T12:00:00.000Z'));
    expect(envelope.format).toBe('tochka-fitness-backup');
    expect(unwrapBackupEnvelope(JSON.parse(JSON.stringify(envelope)))).toEqual(data);
  });

  it('rejects a backup whose payload was changed after export', () => {
    const envelope = createBackupEnvelope(defaultData());
    const corrupted = { ...envelope, payload: { ...envelope.payload, profile: { ...envelope.payload.profile, age: 99 } } };
    expect(() => unwrapBackupEnvelope(corrupted)).toThrow('контрольная сумма');
  });

  it('keeps CSV machine-readable and marks it as UTF-8 with BOM', () => {
    const csv = workoutsCsv(defaultData());
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('session_id,date,workout');
    expect(csv).toContain('planned_weight_lb');
  });

  it('creates a readable HTML report with a print stylesheet', () => {
    const html = readableReportHtml(defaultData(), new Date('2026-11-28T12:00:00.000Z'));
    expect(html).toContain('<!doctype html>');
    expect(html).toContain('TOCHKA Fitness');
    expect(html).toContain('@media print');
  });
});
