import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
@Component({
  selector: 'ui-skeleton',
  standalone: true,
  imports: [CommonModule],
  template: `<div class="skeleton" [style.width]="width" [style.height]="height"></div>`
})
export class UiSkeletonComponent {
  @Input() width = '100%';
  @Input() height = '1rem';
}