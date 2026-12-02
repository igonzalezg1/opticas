import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  input,
  OnDestroy,
  output,
  signal,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';

const SCRIPT_URL = 'https://pay.conekta.com/v1.0/js/conekta-checkout.min.js';

interface ConektaSetup {
  config: { targetIFrame: string; publicKey: string; locale: string };
  options: Record<string, string>;
  callbacks: {
    onCreateTokenSucceeded: (token: { id: string }) => void;
    onCreateTokenError: (error: unknown) => void;
    onGetInfoSuccess: () => void;
  };
}

declare global {
  interface Window {
    ConektaCheckoutComponents?: { Card: (setup: ConektaSetup) => void };
  }
}

let scriptLoading: Promise<void> | null = null;
let nextId = 0;

/** Carga el script de Conekta una sola vez; si falla, el siguiente intento vuelve a pedirlo. */
function loadConekta(): Promise<void> {
  if (window.ConektaCheckoutComponents) return Promise.resolve();
  scriptLoading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      scriptLoading = null;
      reject(new Error('conekta'));
    };
    document.head.appendChild(script);
  });
  return scriptLoading;
}

/**
 * Formulario de tarjeta de Conekta. Corre en su propio iframe: los datos de la tarjeta nunca
 * pasan por la web ni por nuestro servidor (requisito PCI); solo recibimos un token de un solo
 * uso. El botón de pagar es el del propio formulario. Con `simulated` (aún sin pasarela) muestra un
 * formulario de prueba que no cobra.
 *
 *   <app-conekta-card [publicKey]="key" (token)="onToken($event)" />
 */
@Component({
  selector: 'app-conekta-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  template: `
    @if (simulated()) {
      <form class="space-y-4" (submit)="$event.preventDefault(); submitSimulated(number.value)">
        <p class="note note-info">{{ t('shared.conektaCard.simulated.note') }}</p>
        <div>
          <label class="field-label" [for]="frameId">
            {{ t('shared.conektaCard.simulated.number') }}
          </label>
          <input
            #number
            [id]="frameId"
            class="field"
            inputmode="numeric"
            autocomplete="off"
            maxlength="19"
            value="4242 4242 4242 4242"
          />
          <p class="field-hint">{{ t('shared.conektaCard.simulated.hint') }}</p>
        </div>
        <button type="submit" class="btn btn-primary w-full">
          {{ t('shared.conektaCard.simulated.pay') }}
        </button>
      </form>
    } @else if (state() === 'error') {
      <p class="note note-danger" role="alert">
        {{ t('shared.conektaCard.loadError') }}
      </p>
    } @else {
      <div class="relative min-h-[35rem] overflow-hidden rounded-xl bg-white">
        <div [id]="frameId" class="h-[35rem] w-full"></div>
        @if (state() === 'loading') {
          <div
            class="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-white text-muted"
            role="status"
          >
            <span class="spinner text-accent"></span>
            <span class="text-small">{{ t('shared.conektaCard.loading') }}</span>
          </div>
        }
      </div>
    }
  `,
})
export class ConektaCard implements OnDestroy {
  protected readonly t = t;

  /** Llave pública de Conekta; no hace falta con `simulated`. */
  readonly publicKey = input<string | null>(null);
  /** Sin pasarela contratada: un formulario de prueba que no cobra nada. */
  readonly simulated = input(false);
  /** Token de un solo uso de la tarjeta capturada. */
  readonly token = output<string>();

  protected readonly state = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly frameId = `conekta-card-${nextId++}`;
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      if (this.simulated()) return;
      loadConekta()
        .then(() => this.mount())
        .catch(() => this.state.set('error'));
    });
  }

  /** La tarjeta `4000 0000 0000 0002` simula un rechazo del banco. */
  protected submitSimulated(number: string): void {
    const digits = number.replace(/\D/g, '');
    this.token.emit(digits.endsWith('0002') ? 'tok_test_declined' : `tok_test_${digits.slice(-4)}`);
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  private mount(): void {
    if (this.destroyed) return;
    try {
      window.ConektaCheckoutComponents!.Card({
        config: {
          targetIFrame: `#${this.frameId}`,
          publicKey: this.publicKey() ?? '',
          locale: 'es',
        },
        options: {
          backgroundMode: 'lightMode',
          colorPrimary: '#33207A',
          colorText: '#15102B',
          colorLabel: '#5E5878',
          inputType: 'minimalMode',
        },
        callbacks: {
          onCreateTokenSucceeded: (token) => {
            if (!this.destroyed && token?.id) this.token.emit(token.id);
          },
          // El propio formulario indica qué dato está mal.
          onCreateTokenError: () => undefined,
          onGetInfoSuccess: () => this.state.set('ready'),
        },
      });
    } catch {
      this.state.set('error');
    }
  }
}
