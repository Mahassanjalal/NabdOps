import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-empty-state',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--color-border)] bg-[color:var(--color-muted)]/40 px-6 py-12 text-center">
      <div class="mb-3 grid h-12 w-12 place-items-center rounded-full bg-[color:var(--color-card)] text-xl shadow-sm">{{icon || '∅'}}</div>
      <h3 class="text-base font-semibold">{{title}}</h3>
      <p *ngIf="description" class="mt-1 max-w-md text-sm text-[color:var(--color-muted-foreground)]">{{description}}</p>
      <div class="mt-4"><ng-content></ng-content></div>
    </div>
  `
})
export class UiEmptyStateComponent {
  @Input() icon = '';
  @Input() title = '';
  @Input() description = '';
}