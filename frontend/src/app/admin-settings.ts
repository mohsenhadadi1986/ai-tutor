import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  AdminSettingsError,
  AdminSettingsService,
  ConnectionTestResult,
  SettingField,
  SettingsSnapshot,
} from './admin-settings.service';

const TEST_LABELS: Record<string, string> = {
  llm: 'Test LLM',
  tts: 'Test TTS',
  stt: 'Test STT',
};

@Component({
  selector: 'app-admin-settings',
  imports: [RouterLink],
  templateUrl: './admin-settings.html',
  styleUrl: './admin-settings.css',
})
export class AdminSettings implements OnInit {
  private readonly api = inject(AdminSettingsService);

  protected readonly token = signal('');
  protected readonly unlocked = signal(false);
  protected readonly loading = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly snapshot = signal<SettingsSnapshot | null>(null);
  protected readonly drafts = signal<Record<string, string>>({});
  protected readonly tests = signal<Record<string, ConnectionTestResult | 'pending' | undefined>>({});

  ngOnInit(): void {
    const stored = this.api.readToken();
    if (stored) {
      this.token.set(stored);
      void this.unlock();
    }
  }

  protected async unlock(event?: Event): Promise<void> {
    event?.preventDefault();
    const token = this.token().trim();
    if (!token) {
      this.error.set('Enter the admin token.');
      return;
    }
    this.loading.set(true);
    this.error.set('');
    try {
      const snapshot = await this.api.get(token);
      this.api.storeToken(token);
      this.applySnapshot(snapshot);
      this.unlocked.set(true);
    } catch (err) {
      this.failAuth(err);
    } finally {
      this.loading.set(false);
    }
  }

  protected lock(): void {
    this.api.clearToken();
    this.unlocked.set(false);
    this.snapshot.set(null);
    this.drafts.set({});
    this.notice.set('');
    this.error.set('');
  }

  protected setDraft(key: string, value: string): void {
    this.drafts.update((current) => ({ ...current, [key]: value }));
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    const snapshot = this.snapshot();
    if (!snapshot) {
      return;
    }
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const { values, clear } = this.payload(snapshot);
      const next = await this.api.save(this.token().trim(), values, clear);
      this.applySnapshot(next);
      this.notice.set('Saved. New values apply to the next lesson or TTS request.');
    } catch (err) {
      this.failAuth(err, true);
    } finally {
      this.saving.set(false);
    }
  }

  protected async clearStored(key: string): Promise<void> {
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const next = await this.api.save(this.token().trim(), {}, [key]);
      this.applySnapshot(next);
      this.notice.set('Cleared the stored value. The environment fallback is in use.');
    } catch (err) {
      this.failAuth(err, true);
    } finally {
      this.saving.set(false);
    }
  }

  protected async testService(service: string): Promise<void> {
    const snapshot = this.snapshot();
    if (!snapshot) {
      return;
    }
    this.tests.update((current) => ({ ...current, [service]: 'pending' }));
    try {
      const { values } = this.payload(snapshot);
      const result = await this.api.test(this.token().trim(), service, values);
      this.tests.update((current) => ({ ...current, [service]: result }));
    } catch (err) {
      const admin = err instanceof AdminSettingsError ? err : undefined;
      this.tests.update((current) => ({
        ...current,
        [service]: { ok: false, service, message: admin?.message ?? 'Test failed.' },
      }));
      if (admin && (admin.status === 401 || admin.status === 429 || admin.status === 503)) {
        this.failAuth(err, true);
      }
    }
  }

  protected testLabel(service: string): string {
    return TEST_LABELS[service] ?? `Test ${service}`;
  }

  protected sourceLabel(source: string): string {
    if (source === 'database') {
      return 'Database';
    }
    if (source === 'environment') {
      return 'Environment';
    }
    return 'Unset';
  }

  protected testResult(service: string): ConnectionTestResult | 'pending' | undefined {
    return this.tests()[service];
  }

  protected fieldId(field: SettingField): string {
    return `setting-${field.key}`;
  }

  private payload(snapshot: SettingsSnapshot): { values: Record<string, string>; clear: string[] } {
    const values: Record<string, string> = {};
    const drafts = this.drafts();
    for (const group of snapshot.groups) {
      for (const field of group.fields) {
        const draft = drafts[field.key] || '';
        if (field.secret) {
          if (draft.trim()) {
            values[field.key] = draft;
          }
        } else {
          values[field.key] = draft;
        }
      }
    }
    return { values, clear: [] };
  }

  private applySnapshot(snapshot: SettingsSnapshot): void {
    this.snapshot.set(snapshot);
    const drafts: Record<string, string> = {};
    for (const group of snapshot.groups) {
      for (const field of group.fields) {
        drafts[field.key] = field.secret ? '' : (field.value ?? '');
      }
    }
    this.drafts.set(drafts);
  }

  private failAuth(err: unknown, keepUnlocked = false): void {
    const admin = err instanceof AdminSettingsError ? err : undefined;
    const message = admin?.message ?? 'Request failed.';
    this.error.set(message);
    if (!admin) {
      return;
    }
    if (admin.status === 401 || admin.status === 503) {
      this.api.clearToken();
      if (!keepUnlocked) {
        this.unlocked.set(false);
      }
    }
    if (admin.status === 401 && keepUnlocked) {
      this.unlocked.set(false);
    }
  }
}
