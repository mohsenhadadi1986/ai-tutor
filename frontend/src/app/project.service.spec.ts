import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectService } from './project.service';

describe('ProjectService', () => {
  it('posts zip, folder, and github imports', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(ProjectService);
    const http = TestBed.inject(HttpTestingController);
    const payload = {
      id: 'p1',
      source: 'zip',
      label: 'demo',
      index: { tree: [], languages: ['java'], keyFiles: [], fileCount: 1, skipped: 0 },
      files: [{ path: 'src/Hello.java', language: 'java', content: 'class Hello {}' }],
    };

    const zip = api.importZip(new File(['zip'], 'demo.zip'));
    const zipReq = http.expectOne('/api/projects');
    expect(zipReq.request.body instanceof FormData).toBe(true);
    zipReq.flush(payload);
    await expect(zip).resolves.toMatchObject({ id: 'p1', source: 'zip' });

    const folder = api.importFolder('demo', [{ path: 'src/Hello.java', content: 'class Hello {}' }]);
    const folderReq = http.expectOne('/api/projects');
    expect(folderReq.request.body).toMatchObject({ source: 'folder', label: 'demo' });
    folderReq.flush({ ...payload, source: 'folder' });
    await expect(folder).resolves.toMatchObject({ source: 'folder' });

    const github = api.importGithub('https://github.com/octocat/demo');
    const gitReq = http.expectOne('/api/projects');
    expect(gitReq.request.body).toMatchObject({ source: 'github', url: 'https://github.com/octocat/demo' });
    gitReq.flush({ ...payload, source: 'github' });
    await expect(github).resolves.toMatchObject({ source: 'github' });
    http.verify();
  });
});
