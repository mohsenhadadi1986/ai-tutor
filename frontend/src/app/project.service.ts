import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ImportedProject } from './project-import';

@Injectable({ providedIn: 'root' })
export class ProjectService {
  private readonly http = inject(HttpClient);

  importZip(file: File): Promise<ImportedProject> {
    const body = new FormData();
    body.append('file', file);
    return firstValueFrom(this.http.post<ImportedProject>('/api/projects', body));
  }

  importFolder(label: string, files: Array<{ path: string; content: string }>): Promise<ImportedProject> {
    return firstValueFrom(
      this.http.post<ImportedProject>('/api/projects', { source: 'folder', label, files }),
    );
  }

  importGithub(url: string): Promise<ImportedProject> {
    return firstValueFrom(this.http.post<ImportedProject>('/api/projects', { source: 'github', url }));
  }
}
