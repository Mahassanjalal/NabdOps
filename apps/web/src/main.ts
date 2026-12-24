import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { LoginComponent } from './login.component';
import { WorkspaceComponent } from './workspace.component';
import { WorkspacePageComponent } from './workspace-page.component';
import { authGuard } from './auth.guard';
import { authInterceptor } from './auth.interceptor';
bootstrapApplication(AppComponent, {
  providers: [
    provideHttpClient(withInterceptors([authInterceptor])),
    provideRouter([
      { path: 'login', component: LoginComponent },
      { path: 'workspace', component: WorkspaceComponent, canActivate: [authGuard], children: [
        { path: '', component: WorkspacePageComponent, data: { page: 'overview' } },
        { path: 'projects', component: WorkspacePageComponent, data: { page: 'projects' } },
        { path: 'health', component: WorkspacePageComponent, data: { page: 'health' } },
        { path: 'capacity', component: WorkspacePageComponent, data: { page: 'capacity' } },
        { path: 'team', component: WorkspacePageComponent, data: { page: 'team' } },
        { path: 'integrations', component: WorkspacePageComponent, data: { page: 'integrations' } },
        { path: 'reports', component: WorkspacePageComponent, data: { page: 'reports' } },
        { path: 'organization', component: WorkspacePageComponent, data: { page: 'organization' } }
      ]},
      { path: '', pathMatch: 'full', redirectTo: 'workspace' },
      { path: '**', redirectTo: 'workspace' }
    ])
  ]
}).catch(console.error);