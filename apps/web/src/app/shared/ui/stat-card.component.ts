import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-stat-card',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="surface p-5 surface-hover">
      <div class="flex items-start justify-between gap-3">
        <div class="text-xs font-medium text-[color:var(--color-muted-foreground)]">{{label}}</div>
        <div *ngIf="icon" class="grid h-8 w-8 place-items-center rounded-lg bg-[color:var(--color-accent)] text-[color:var(--color-accent-foreground)] text-sm">{{icon}}</div>
      </div>
      <div class="mt-3 text-3xl font-bold tracking-tight">{{value}}</div>
      <div *ngIf="hint" class="mt-1 text-xs text-[color:var(--color-muted-foreground)]">{{hint}}</div>
    </div>
  `
})
export class UiStatCardComponent {
  @Input() label = '';
  @Input() value: any = '';
  @Input() hint = '';
  @Input() icon = '';
}