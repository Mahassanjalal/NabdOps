import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <section [class]="classes">
      <header *ngIf="title || subtitle" class="mb-4 flex items-start justify-between gap-3">
        <div>
          <h3 *ngIf="title" class="text-base font-semibold text-[color:var(--color-foreground)]">{{title}}</h3>
          <p *ngIf="subtitle" class="mt-0.5 text-sm text-[color:var(--color-muted-foreground)]">{{subtitle}}</p>
        </div>
        <ng-content select="[card-actions]"></ng-content>
      </header>
      <ng-content></ng-content>
    </section>
  `
})
export class UiCardComponent {
  @Input() title = '';
  @Input() subtitle = '';
  @Input() padding: 'sm' | 'md' | 'lg' = 'md';
  @Input() hover = false;
  get classes() {
    const p = this.padding === 'sm' ? 'p-4' : this.padding === 'lg' ? 'p-8' : 'p-6';
    return `surface ${p} ${this.hover ? 'surface-hover' : ''}`;
  }
}