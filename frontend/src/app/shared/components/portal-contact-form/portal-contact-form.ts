import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { t } from '../../../core/i18n/i18n';
import { PortalApi } from '../../../core/services/portal-api';
import { apiErrorMessage } from '../../../core/utils/format';
import { normalizePhone } from '../../../core/utils/mexico';
import { isValidEmail } from '../../../core/utils/portal';
import { ErrorNote } from '../error-note/error-note';
import { Icon } from '../icon/icon';
import { PortalPrivacyCheck } from '../portal-privacy-check/portal-privacy-check';

@Component({
  selector: 'app-portal-contact-form',
  imports: [FormsModule, ErrorNote, Icon, PortalPrivacyCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (sent()) {
      <div class="note note-success items-start" role="status">
        <app-icon name="check-circle" class="mt-0.5 size-5 shrink-0" />
        <div>
          <p class="font-semibold">{{ t('portal.contact.sentTitle') }}</p>
          <p class="mt-1">{{ t('portal.contact.sentText', { optica: opticaName() }) }}</p>
        </div>
      </div>
    } @else {
      <form class="grid gap-4 sm:grid-cols-2" (ngSubmit)="submit()" novalidate>
        <div>
          <label class="field-label" [for]="id + '-name'">{{ t('portal.contact.name') }}</label>
          <input
            [id]="id + '-name'"
            class="field"
            name="name"
            autocomplete="name"
            maxlength="120"
            [(ngModel)]="name"
            [attr.aria-invalid]="submitted() && name.trim().length < 2"
          />
          @if (submitted() && name.trim().length < 2) {
            <p class="field-error">{{ t('portal.contact.nameError') }}</p>
          }
        </div>
        <div>
          <label class="field-label" [for]="id + '-phone'">{{ t('portal.contact.phone') }}</label>
          <input
            [id]="id + '-phone'"
            class="field"
            name="phone"
            type="tel"
            inputmode="tel"
            autocomplete="tel-national"
            maxlength="18"
            [(ngModel)]="phone"
            [attr.aria-invalid]="submitted() && !phoneDigits()"
          />
          @if (submitted() && !phoneDigits()) {
            <p class="field-error">{{ t('portal.contact.phoneError') }}</p>
          }
        </div>
        <div class="sm:col-span-2">
          <label class="field-label" [for]="id + '-email'">
            {{ t('portal.contact.email') }}
            <span class="font-normal text-muted">({{ t('common.optional') }})</span>
          </label>
          <input
            [id]="id + '-email'"
            class="field"
            name="email"
            type="email"
            autocomplete="email"
            maxlength="120"
            [(ngModel)]="email"
            [attr.aria-invalid]="submitted() && !emailOk()"
          />
          @if (submitted() && !emailOk()) {
            <p class="field-error">{{ t('portal.contact.emailError') }}</p>
          }
        </div>
        <div class="sm:col-span-2">
          <label class="field-label" [for]="id + '-message'">{{
            t('portal.contact.message')
          }}</label>
          <textarea
            [id]="id + '-message'"
            class="field"
            name="message"
            rows="3"
            maxlength="500"
            [placeholder]="t('portal.contact.messagePlaceholder')"
            [(ngModel)]="message"
          ></textarea>
        </div>
        <div class="sm:col-span-2">
          <app-portal-privacy-check
            [(checked)]="privacy"
            [invalid]="submitted()"
            [optica]="opticaName()"
          />
        </div>
        <app-error-note class="sm:col-span-2" [message]="error()" />
        <div class="sm:col-span-2">
          <button type="submit" class="btn btn-dark w-full sm:w-auto" [disabled]="saving()">
            @if (saving()) {
              <span class="spinner"></span>
            }
            {{ t(saving() ? 'portal.contact.sending' : 'portal.contact.send') }}
          </button>
        </div>
      </form>
    }
  `,
})
export class PortalContactForm {
  private readonly api = inject(PortalApi);
  protected readonly t = t;
  protected readonly id = `contact-${Math.random().toString(36).slice(2, 8)}`;

  readonly opticaSlug = input.required<string>();
  readonly opticaName = input('la óptica');
  readonly productId = input<number>();
  readonly branchId = input<number>();
  readonly initialMessage = input('');
  readonly delivered = output<void>();

  protected name = '';
  protected phone = '';
  protected email = '';
  protected message = '';
  protected readonly privacy = signal(false);
  protected readonly submitted = signal(false);
  protected readonly saving = signal(false);
  protected readonly sent = signal(false);
  protected readonly error = signal('');

  protected phoneDigits(): string | null {
    return normalizePhone(this.phone);
  }

  protected emailOk(): boolean {
    return !this.email.trim() || isValidEmail(this.email.trim());
  }

  protected async submit(): Promise<void> {
    this.submitted.set(true);
    const phone = this.phoneDigits();
    if (this.saving() || this.name.trim().length < 2 || !phone || !this.emailOk()) return;
    if (!this.privacy()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      await this.api.sendLead({
        opticaSlug: this.opticaSlug(),
        productId: this.productId(),
        branchId: this.branchId(),
        name: this.name.trim(),
        phone,
        email: this.email.trim() || undefined,
        message: (this.message || this.initialMessage()).trim() || undefined,
        acceptPrivacy: true,
      });
      this.sent.set(true);
      this.delivered.emit();
    } catch (reason) {
      this.error.set(apiErrorMessage(reason));
    } finally {
      this.saving.set(false);
    }
  }
}
