// Spec 0141: leitura e gravação de theme e soundAlarm no mesmo arquivo de configuração dos tempos gráficos.
import * as fs from 'node:fs';
import * as path from 'node:path';
import { normalizeAppSettings, validateAppSettings, type AppSettings } from '../shared/app-settings';

export interface LoadedSettings {
  settings: AppSettings;
  issues: string[];
}

export function readAppSettings(filePath: string): LoadedSettings {
  try {
    return normalizeAppSettings(JSON.parse(fs.readFileSync(filePath, 'utf8')));
  } catch (err) {
    return { ...normalizeAppSettings({}), issues: ['arquivo: ' + (err as Error).message] };
  }
}

function indentOf(text: string): string | number {
  const m = text.match(/\n([ \t]+)\S/);
  return m ? m[1] : 2;
}

/**
 * Atualiza somente theme e soundAlarm, mantendo as demais chaves e a indentação.
 * Grava em arquivo temporário e substitui o original. Devolve as configurações gravadas.
 */
export function saveAppSettings(filePath: string, raw: unknown): AppSettings {
  const settings = validateAppSettings(raw);
  if (!settings) throw new Error('Configurações inválidas.');
  const text = fs.readFileSync(filePath, 'utf8');
  const obj = JSON.parse(text) as Record<string, unknown>;
  if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Configuração inválida.');
  obj.theme = settings.theme;
  obj.soundAlarm = settings.soundAlarm;
  const newline = text.endsWith('\n') ? '\n' : '';
  const tmp = path.join(path.dirname(filePath), '.' + path.basename(filePath) + '.' + process.pid + '.tmp');
  try {
    fs.writeFileSync(tmp, JSON.stringify(obj, null, indentOf(text)) + newline, 'utf8');
    fs.renameSync(tmp, filePath);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* temporário pode não existir */ }
    throw err;
  }
  return settings;
}
