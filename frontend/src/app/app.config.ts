import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig, ErrorHandler, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';
import { AdminSettings } from './admin-settings';
import { Classroom } from './classroom';
import { TutorErrorHandler } from './tutor-error-handler';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideHttpClient(),
    provideRouter([
      { path: '', component: Classroom },
      { path: 'admin/settings', component: AdminSettings },
    ]),
    { provide: ErrorHandler, useClass: TutorErrorHandler },
  ],
};
