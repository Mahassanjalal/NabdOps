import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-badge',
  standalone: true,
  imports: [CommonModule],
  template: `<span [class]="classes"><ng-content></ng-content></span>`
})
export class UiBadgeComponent {
  @Input() tone: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' = 'neutral';
  get classes() {
    const tones: any = {
      neutral: 'bg-[color:var(--color-muted)] text-[color:var(--color-muted-foreground)]',
      primary: 'bg-[color:var(--color-accent)] text-[color:var(--color-accent-foreground)]',
      success: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
      warning: 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300',
      danger: 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
    };
    return `badge ${tones[this.tone]}`;
  }
}