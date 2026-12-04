import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export interface SettingField {
  key: string;
  label: string;
  help: string;
  secret: boolean;
  set: boolean;
  source: 'database' | 'environment' | 'unset' | string;
  value: string | null;
  maskedValue: string | null;
  options: string[];
}

export interface SettingGroup {
  id: string;
  label: string;
  help: string;
  tests: string[];
  fields: SettingField[];
}

export interface SettingsSnapshot {
  encryptionReady: boolean;
  encryptionMessage: string;
  groups: SettingGroup[];
}

export interface ConnectionTestResult {
  ok: boolean;
  service: string;
  message: string;
  code?: string | null;
  latencyMs?: number | null;
}

export class AdminSettingsError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'AdminSettingsError';
  }
}

const TOKEN_KEY = 'aitutor.adminToken';

@Injectable({ providedIn: 'root' })
export class AdminSettingsService {
  private readonly http = inject(HttpClient);

  readToken(): string {
    try {
      return sessionStorage.getItem(TOKEN_KEY) ?? '';
    } catch {
      return '';
    }
  }

  storeToken(token: string): void {
    try {
      if (token) {
        sessionStorage.setItem(TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // private mode
    }
  }

  clearToken(): void {
    this.storeToken('');
  }

  get(token: string): Promise<SettingsSnapshot> {
    return this.request('GET', '/api/admin/settings', token);
  }

  save(
    token: string,
    values: Record<string, string>,
    clear: string[],
  ): Promise<SettingsSnapshot> {
    return this.request('PUT', '/api/admin/settings', token, { values, clear });
  }

  test(
    token: string,
    service: string,
    values: Record<string, string>,
  ): Promise<ConnectionTestResult> {
    return this.request('POST', '/api/admin/settings/test', token, { service, values });
  }

  private async request<T>(
    method: 'GET' | 'PUT' | 'POST',
    url: string,
    token: string,
    body?: unknown,
  ): Promise<T> {
    const headers = new HttpHeaders({ 'X-Admin-Token': token });
    try {
      if (method === 'GET') {
        return await firstValueFrom(this.http.get<T>(url, { headers }));
      }
      if (method === 'PUT') {
        return await firstValueFrom(this.http.put<T>(url, body, { headers }));
      }
      return await firstValueFrom(this.http.post<T>(url, body, { headers }));
    } catch (error) {
      throw toAdminError(error);
    }
  }
}

export function toAdminError(error: unknown): AdminSettingsError {
  if (error instanceof AdminSettingsError) {
    return error;
  }
  if (error instanceof HttpErrorResponse) {
    const message = errorMessage(error);
    return new AdminSettingsError(error.status, message);
  }
  return new AdminSettingsError(0, 'Could not reach the server.');
}

function errorMessage(error: HttpErrorResponse): string {
  const body = error.error;
  if (body && typeof body === 'object' && typeof body.error === 'string' && body.error.trim()) {
    return body.error;
  }
  if (error.status === 401) {
    return 'Unauthorized';
  }
  if (error.status === 429) {
    return 'Too many failed attempts. Try again later.';
  }
  if (error.status === 503) {
    return 'Admin access is not configured. Set ADMIN_TOKEN on the server.';
  }
  if (error.status === 0 || error.status === 502 || error.status === 504 || error.status >= 500) {
    return 'Could not reach the server.';
  }
  if (typeof body === 'string' && body.trim() && !body.trim().startsWith('<')) {
    return body;
  }
  return error.statusText || 'Request failed';
}
