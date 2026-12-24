import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-button',
  standalone: true,
  imports: [CommonModule],
  template: `<button [type]="type" [disabled]="disabled || loading" [ngClass]="classes" class="btn">
    <span *ngIf="loading" class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent"></span>
    <ng-content></ng-content>
  </button>`,
  styles: []
})
export class UiButtonComponent {
  @Input() variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'primary';
  @Input() size: 'sm' | 'md' | 'lg' = 'md';
  @Input() type: 'button' | 'submit' = 'button';
  @Input() disabled = false;
  @Input() loading = false;
  @Input() fullWidth = false;
  get classes() {
    const base = this.fullWidth ? 'w-full' : '';
    const size = this.size === 'sm' ? 'text-xs px-3 py-1.5' : this.size === 'lg' ? 'text-base px-5 py-3' : 'text-sm px-4 py-2';
    const variant = this.variant === 'secondary' ? 'btn-secondary' : this.variant === 'ghost' ? 'btn-ghost' : this.variant === 'danger' ? 'btn-danger' : 'btn-primary';
    return `${base} ${size} ${variant}`;
  }
}