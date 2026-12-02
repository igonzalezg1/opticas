import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/** Contenido que se imprime: al imprimir la página solo queda visible lo que va dentro. */
@Component({
  selector: 'app-money-print',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: { class: 'money-print block' },
  template: `<ng-content />`,
  styles: `
    @media print {
      body * {
        visibility: hidden;
      }
      .money-print,
      .money-print * {
        visibility: visible;
      }
      .money-print {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        color: #000;
        background: #fff;
      }
    }
  `,
})
export class MoneyPrint {}
