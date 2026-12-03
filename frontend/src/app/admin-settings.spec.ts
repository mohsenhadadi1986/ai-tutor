import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminSettings } from './admin-settings';
import { AdminSettingsError, AdminSettingsService, SettingsSnapshot } from './admin-settings.service';

const snapshot: SettingsSnapshot = {
  encryptionReady: true,
  encryptionMessage: '',
  groups: [
    {
      id: 'llm',
      label: 'LLM',
      help: 'Chat completions',
      tests: ['llm'],
      fields: [
        {
          key: 'LLM_API_KEY',
          label: 'API key',
          help: 'Never returned',
          secret: true,
          set: true,
          source: 'database',
          value: null,
          maskedValue: '••••9876',
          options: [],
        },
        {
          key: 'LLM_MODEL',
          label: 'Model',
          help: 'Model id',
          secret: false,
          set: true,
          source: 'environment',
          value: 'gpt-4o-mini',
          maskedValue: null,
          options: [],
        },
      ],
    },
    {
      id: 'voice',
      label: 'Voice',
      help: 'TTS and STT',
      tests: ['tts', 'stt'],
      fields: [
        {
          key: 'TTS_API_KEY',
          label: 'TTS API key',
          help: '',
          secret: true,
          set: false,
          source: 'unset',
          value: null,
          maskedValue: '',
          options: [],
        },
      ],
    },
    {
      id: 'other',
      label: 'Other',
      help: 'None yet',
      tests: [],
      fields: [],
    },
  ],
};

describe('AdminSettings', () => {
  const get = vi.fn();
  const save = vi.fn();
  const test = vi.fn();
  const readToken = vi.fn();
  const storeToken = vi.fn();
  const clearToken = vi.fn();

  beforeEach(async () => {
    get.mockReset();
    save.mockReset();
    test.mockReset();
    readToken.mockReset();
    storeToken.mockReset();
    clearToken.mockReset();
    readToken.mockReturnValue('');
    get.mockResolvedValue(snapshot);
    save.mockResolvedValue(snapshot);
    test.mockResolvedValue({ ok: true, service: 'llm', message: 'Connection succeeded (HTTP 200).' });
    await TestBed.configureTestingModule({
      imports: [AdminSettings],
      providers: [
        provideRouter([]),
        {
          provide: AdminSettingsService,
          useValue: { get, save, test, readToken, storeToken, clearToken },
        },
      ],
    }).compileComponents();
  });

  it('unlocks and shows masked secrets, never a raw key', async () => {
    const fixture = TestBed.createComponent(AdminSettings);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('ADMIN_TOKEN');
    const input = fixture.nativeElement.querySelector('input[name="admin-token"]') as HTMLInputElement;
    input.value = 'owner-token';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.play') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(get).toHaveBeenCalledWith('owner-token');
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('LLM');
    expect(text).toContain('Voice');
    expect(text).toContain('Other');
    expect(text).toContain('••••9876');
    expect((fixture.nativeElement.querySelector('#setting-LLM_MODEL') as HTMLInputElement).value).toBe(
      'gpt-4o-mini',
    );
    expect(text).not.toContain('sk-');
    expect(text).toContain('Test LLM');
    expect(text).toContain('Test TTS');
    expect(fixture.nativeElement.querySelector('#setting-LLM_API_KEY')?.getAttribute('type')).toBe('password');
  });

  it('saves typed non-secrets and omits blank secret fields', async () => {
    readToken.mockReturnValue('owner-token');
    const fixture = TestBed.createComponent(AdminSettings);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const model = fixture.nativeElement.querySelector('#setting-LLM_MODEL') as HTMLInputElement;
    model.value = 'gpt-4o';
    model.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form.form button.play') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(save).toHaveBeenCalledWith(
      'owner-token',
      expect.objectContaining({ LLM_MODEL: 'gpt-4o' }),
      [],
    );
    const values = save.mock.calls[0][1] as Record<string, string>;
    expect(values['LLM_API_KEY']).toBeUndefined();
  });

  it('shows a 401 on the gate without keeping the token', async () => {
    get.mockRejectedValue(new AdminSettingsError(401, 'Unauthorized'));
    const fixture = TestBed.createComponent(AdminSettings);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input[name="admin-token"]') as HTMLInputElement;
    input.value = 'bad';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('button.play') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(clearToken).toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Unauthorized');
    expect(fixture.nativeElement.querySelector('form.gate')).toBeTruthy();
  });
});
