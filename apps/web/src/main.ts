import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app.component';
import { LoginComponent } from './login.component';
import { RegisterComponent } from './register.component';
import { WorkspaceComponent } from './workspace.component';
import { WorkspacePageComponent } from './workspace-page.component';
import { ProjectsPageComponent } from './projects-page.component';
import { IntegrationsPageComponent } from './integrations-page.component';
import { DeliveryHealthPageComponent } from './delivery-health-page.component';
import { TeamCapacityPageComponent } from './team-capacity-page.component';
import { ReportsPageComponent } from './reports-page.component';
import { AssistantPageComponent } from './assistant-page.component';
import { SsoCallbackComponent } from './sso-callback.component';
import { AcceptInviteComponent } from './accept-invite.component';
import { authGuard } from './auth.guard';
import { authInterceptor } from './auth.interceptor';
bootstrapApplication(AppComponent, { providers: [
  provideHttpClient(withInterceptors([authInterceptor])),
  provideRouter([
    { path: 'login', component: LoginComponent },
    { path: 'register', component: RegisterComponent },
    { path: 'sso/callback', component: SsoCallbackComponent },
    { path: 'invite/:token', component: AcceptInviteComponent },
    { path: 'workspace', component: WorkspaceComponent, canActivate: [authGuard], children: [
      { path: '', component: WorkspacePageComponent, data: { page: 'overview' } },
      { path: 'projects', component: ProjectsPageComponent },
      { path: 'health', component: DeliveryHealthPageComponent },
      { path: 'capacity', component: TeamCapacityPageComponent },
      { path: 'assistant', component: AssistantPageComponent },
      { path: 'team', component: WorkspacePageComponent, data: { page: 'team' } },
      { path: 'integrations', component: IntegrationsPageComponent },
      { path: 'reports', component: ReportsPageComponent },
      { path: 'organization', component: WorkspacePageComponent, data: { page: 'organization' } }
    ] },
    { path: '', pathMatch: 'full', redirectTo: 'workspace' },
    { path: '**', redirectTo: 'workspace' }
  ])
] }).catch(console.error);
