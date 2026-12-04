import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AdminSettingsError, AdminSettingsService } from './admin-settings.service';

const snapshot = {
  encryptionReady: true,
  encryptionMessage: '',
  groups: [
    {
      id: 'llm',
      label: 'LLM',
      help: '',
      tests: ['llm'],
      fields: [
        {
          key: 'LLM_API_KEY',
          label: 'API key',
          help: '',
          secret: true,
          set: true,
          source: 'database',
          value: null,
          maskedValue: '••••9876',
          options: [],
        },
      ],
    },
  ],
};

describe('AdminSettingsService', () => {
  it('sends X-Admin-Token and never sets Authorization', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AdminSettingsService);
    const http = TestBed.inject(HttpTestingController);

    const got = api.get('admin-token');
    const getReq = http.expectOne('/api/admin/settings');
    expect(getReq.request.headers.get('X-Admin-Token')).toBe('admin-token');
    expect(getReq.request.headers.has('Authorization')).toBe(false);
    getReq.flush(snapshot);
    await expect(got).resolves.toMatchObject({ encryptionReady: true });
    expect(JSON.stringify(snapshot)).not.toContain('sk-');

    const saved = api.save('admin-token', { LLM_MODEL: 'gpt-4o-mini' }, ['LLM_API_KEY']);
    const putReq = http.expectOne('/api/admin/settings');
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.headers.get('X-Admin-Token')).toBe('admin-token');
    expect(putReq.request.headers.has('Authorization')).toBe(false);
    expect(putReq.request.body).toEqual({
      values: { LLM_MODEL: 'gpt-4o-mini' },
      clear: ['LLM_API_KEY'],
    });
    putReq.flush(snapshot);
    await expect(saved).resolves.toMatchObject({ groups: snapshot.groups });

    const tested = api.test('admin-token', 'llm', { LLM_API_KEY: 'sk-new' });
    const testReq = http.expectOne('/api/admin/settings/test');
    expect(testReq.request.headers.get('X-Admin-Token')).toBe('admin-token');
    expect(testReq.request.headers.has('Authorization')).toBe(false);
    expect(testReq.request.body).toEqual({ service: 'llm', values: { LLM_API_KEY: 'sk-new' } });
    testReq.flush({
      ok: true,
      service: 'llm',
      message: 'Passed in 12 ms. Lesson JSON is valid.',
      latencyMs: 12,
    });
    await expect(tested).resolves.toMatchObject({ ok: true, service: 'llm', latencyMs: 12 });
    http.verify();
  });

  it('maps 401 without echoing the token', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AdminSettingsService);
    const http = TestBed.inject(HttpTestingController);
    const pending = api.get('secret-token-value');
    http.expectOne('/api/admin/settings').flush({ error: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await expect(pending).rejects.toMatchObject({ status: 401, message: 'Unauthorized' });
    await pending.catch((error: AdminSettingsError) => {
      expect(error.message).not.toContain('secret-token-value');
    });
  });

  it('maps proxy failures to a generic unreachable message', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AdminSettingsService);
    const http = TestBed.inject(HttpTestingController);
    const pending = api.get('admin-token');
    http
      .expectOne('/api/admin/settings')
      .flush('<html>Internal Server Error</html>', { status: 500, statusText: 'Internal Server Error' });
    await expect(pending).rejects.toMatchObject({
      status: 500,
      message: 'Could not reach the server.',
    });
  });
});
