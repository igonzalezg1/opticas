import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-account-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="container-z page-in pt-24 pb-16 lg:pt-32 lg:pb-24">
      <div class="mx-auto w-full max-w-[460px]">
        <h1 class="h1">{{ title() }}</h1>
        @if (lead()) {
          <p class="mt-3 text-[17px] text-muted">{{ lead() }}</p>
        }
        <div class="card mt-8 p-6 sm:p-8">
          <ng-content />
        </div>
        <div class="mt-6 text-[15px] text-muted">
          <ng-content select="[shell-footer]" />
        </div>
      </div>
    </div>
  `,
})
export class AccountShell {
  readonly title = input.required<string>();
  readonly lead = input('');
}
