import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { t } from '../../core/i18n/i18n';
import { Patient } from '../../core/models/clinic';
import { Toasts } from '../../core/services/toast';
import { Icon } from '../../shared/components/icon/icon';
import { PatientForm } from '../../shared/components/patient-form/patient-form';

/** Alta de paciente. */
@Component({
  selector: 'app-patient-new',
  imports: [RouterLink, Icon, PatientForm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page-narrow page-in">
      <a routerLink="/panel/patients" class="link inline-flex items-center gap-1 text-sm">
        <app-icon name="arrow-left" class="size-4" />
        {{ t('patients.back') }}
      </a>
      <h1 class="page-title mt-3">{{ t('patients.new') }}</h1>
      <p class="mt-1 mb-8 text-muted">{{ t('patients.newLead') }}</p>
      <patient-form mode="all" (saved)="saved($event)" (cancelled)="cancel()" />
    </div>
  `,
})
export class PatientNewPage {
  private readonly router = inject(Router);
  private readonly toasts = inject(Toasts);
  protected readonly t = t;

  protected saved(patient: Patient): void {
    this.toasts.success(t('patients.created'));
    void this.router.navigate(['/panel/patients', patient.id]);
  }

  protected cancel(): void {
    void this.router.navigateByUrl('/panel/patients');
  }
}
