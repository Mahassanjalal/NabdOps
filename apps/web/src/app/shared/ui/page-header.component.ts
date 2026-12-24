import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-page-header',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="mb-6 flex flex-wrap items-end justify-between gap-4 page-enter">
      <div>
        <div *ngIf="kicker" class="text-xs font-semibold uppercase tracking-widest text-[color:var(--color-primary)]">{{kicker}}</div>
        <h1 class="mt-1 text-2xl font-bold md:text-3xl">{{title}}</h1>
        <p *ngIf="subtitle" class="mt-1.5 max-w-3xl text-sm text-[color:var(--color-muted-foreground)]">{{subtitle}}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2"><ng-content></ng-content></div>
    </div>
  `
})
export class UiPageHeaderComponent {
  @Input() kicker = '';
  @Input() title = '';
  @Input() subtitle = '';
}