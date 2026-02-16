import { Preferences } from '@capacitor/preferences';
import { ConnectionConfig } from '../types/connection';

const STORAGE_KEY = 'brightchain-connections';

export interface IConnectionStore {
  getAll(): Promise<ConnectionConfig[]>;
  getById(id: string): Promise<ConnectionConfig | null>;
  save(config: ConnectionConfig): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface PreferencesLike {
  get(options: { key: string }): Promise<{ value: string | null }>;
  set(options: { key: string; value: string }): Promise<void>;
}

export class ConnectionStore implements IConnectionStore {
  private prefs: PreferencesLike;

  constructor(prefs?: PreferencesLike) {
    this.prefs = prefs ?? Preferences;
  }

  async getAll(): Promise<ConnectionConfig[]> {
    try {
      const { value } = await this.prefs.get({ key: STORAGE_KEY });
      if (value === null) return [];
      const parsed = JSON.parse(value);
      if (!Array.isArray(parsed)) return [];
      return parsed;
    } catch {
      return [];
    }
  }

  async getById(id: string): Promise<ConnectionConfig | null> {
    const all = await this.getAll();
    return all.find((c) => c.id === id) ?? null;
  }

  async save(config: ConnectionConfig): Promise<void> {
    const all = await this.getAll();
    const idx = all.findIndex((c) => c.id === config.id);
    if (idx >= 0) {
      all[idx] = config;
    } else {
      all.push(config);
    }
    await this.prefs.set({ key: STORAGE_KEY, value: JSON.stringify(all) });
  }

  async delete(id: string): Promise<void> {
    const all = await this.getAll();
    const filtered = all.filter((c) => c.id !== id);
    await this.prefs.set({ key: STORAGE_KEY, value: JSON.stringify(filtered) });
  }
}
