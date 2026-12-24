import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { AppComponent } from './app/app.component';
import { LoginComponent } from './app/features/auth/login.component';
import { LandingComponent } from './app/features/landing/landing.component';
import { RegisterComponent } from './app/features/auth/register.component';
import { WorkspaceComponent } from './app/layout/workspace.component';
import { WorkspacePageComponent } from './app/features/workspace/workspace-page.component';
import { ProjectsPageComponent } from './app/features/projects/projects-page.component';
import { IntegrationsPageComponent } from './app/features/integrations/integrations-page.component';
import { DeliveryHealthPageComponent } from './app/features/health/delivery-health-page.component';
import { TeamCapacityPageComponent } from './app/features/capacity/team-capacity-page.component';
import { ReportsPageComponent } from './app/features/reports/reports-page.component';
import { AssistantPageComponent } from './app/features/assistant/assistant-page.component';
import { SsoCallbackComponent } from './app/features/auth/sso-callback.component';
import { AcceptInviteComponent } from './app/features/auth/accept-invite.component';
import { SharedReportComponent } from './app/features/share/shared-report.component';
import { authGuard } from './app/core/auth/auth.guard';
import { authInterceptor } from './app/core/auth/auth.interceptor';
bootstrapApplication(AppComponent, { providers: [
  provideHttpClient(withInterceptors([authInterceptor])),
  provideRouter([
    { path: '', component: LandingComponent },
    { path: 'login', component: LoginComponent },
    { path: 'register', component: RegisterComponent },
    { path: 'sso/callback', component: SsoCallbackComponent },
    { path: 'invite/:token', component: AcceptInviteComponent },
    { path: 'share/:token', component: SharedReportComponent },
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
    { path: 'home', redirectTo: '', pathMatch: 'full' },
    { path: '**', redirectTo: '' }
  ])
] }).catch(console.error);