import { TestBed } from '@angular/core/testing';
import { ProjectPanel } from './project-panel';
import { ProjectService } from './project.service';

describe('ProjectPanel', () => {
  const importZip = vi.fn();
  const importFolder = vi.fn();
  const importGithub = vi.fn();

  beforeEach(async () => {
    importZip.mockReset();
    importFolder.mockReset();
    importGithub.mockReset();
    await TestBed.configureTestingModule({
      imports: [ProjectPanel],
      providers: [{ provide: ProjectService, useValue: { importZip, importFolder, importGithub } }],
    }).compileComponents();
  });

  it('opens the import panel and emits a zip import', async () => {
    importZip.mockResolvedValue({
      id: 'p1',
      source: 'zip',
      label: 'demo',
      index: { tree: ['src/Hello.java'], languages: ['java'], keyFiles: ['pom.xml'], fileCount: 1, skipped: 1 },
      files: [{ path: 'src/Hello.java', language: 'java', content: 'class Hello {}' }],
    });
    const fixture = TestBed.createComponent(ProjectPanel);
    fixture.componentRef.setInput('disabled', false);
    const imported = vi.fn();
    fixture.componentInstance.imported.subscribe(imported);
    fixture.detectChanges();

    const toggle = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (button) => button.textContent?.trim() === 'Use my project',
    );
    expect(toggle).toBeTruthy();
    toggle!.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Upload .zip');
    expect(fixture.nativeElement.textContent).toContain('Choose folder');
    expect(fixture.nativeElement.textContent).toContain('GitHub');

    const input = fixture.nativeElement.querySelector('input[type="file"][accept]') as HTMLInputElement;
    const file = new File(['pk'], 'demo.zip', { type: 'application/zip' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(importZip).toHaveBeenCalledWith(file);
    expect(imported).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', label: 'demo' }));
    expect(fixture.nativeElement.textContent).toContain('Using demo');
  });

  it('fetches a GitHub URL', async () => {
    importGithub.mockResolvedValue({
      id: 'p2',
      source: 'github',
      label: 'octocat/demo',
      index: { tree: [], languages: ['java'], keyFiles: [], fileCount: 1, skipped: 0 },
      files: [{ path: 'src/App.java', language: 'java', content: 'class App {}' }],
    });
    const fixture = TestBed.createComponent(ProjectPanel);
    fixture.detectChanges();
    const toggle = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
      (button) => button.textContent?.trim() === 'Use my project',
    );
    toggle!.click();
    fixture.detectChanges();
    const url = fixture.nativeElement.querySelector('input[type="url"]') as HTMLInputElement;
    url.value = 'https://github.com/octocat/demo';
    url.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const form = fixture.nativeElement.querySelector('form.github') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(importGithub).toHaveBeenCalledWith('https://github.com/octocat/demo');
    expect(fixture.nativeElement.textContent).toContain('octocat/demo');
  });
});
