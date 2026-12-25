import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { I18nService } from '../../core/i18n/i18n.service';
import { AuthSessionService } from '../../core/auth/auth-session.service';

@Component({
  selector: 'signeva-landing',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './landing.component.html',
  styles: []
})
export class LandingComponent {
  i18n = inject(I18nService);
  router = inject(Router);
  session = inject(AuthSessionService);
  features = [
    { icon: '▦', title: 'Live portfolio', desc: 'Track every initiative, milestone and owner in one connected view.' },
    { icon: '◉', title: 'Delivery health', desc: 'Transparent confidence scores derived from real work items, blockers and dependencies.' },
    { icon: '♧', title: 'Team capacity', desc: 'Balance weekly allocations and spot overloads before they hurt delivery.' },
    { icon: '✦', title: 'AI assistant', desc: 'Ask grounded questions. Answers cite live evidence and actions wait for approval.' },
    { icon: '⌘', title: 'Integrations', desc: 'Bring Jira and Azure DevOps work items in. Your systems stay the source of truth.' },
    { icon: '▤', title: 'Executive reports', desc: 'Saved views, schedules and CSV export for leadership in seconds.' }
  ];
  stats = [
    { value: '6', label: 'Core modules' },
    { value: '2', label: 'Languages (EN / AR)' },
    { value: '100%', label: 'Grounded answers' },
    { value: '∞', label: 'Workspaces' }
  ];
  goWorkspace() {
    this.session.ensureLoaded().then(user => this.router.navigateByUrl(user ? '/workspace' : '/register'));
  }
}
