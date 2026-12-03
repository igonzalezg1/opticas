import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Art } from '../../shared/components/art/art';
import { product } from '../../core/product/product';

@Component({
  selector: 'app-for-opticas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Art],
  templateUrl: './for-opticas.html',
})
export class ForOpticasPage {
  protected readonly product = product;

  protected readonly prescription = [
    { eye: 'OD', sphere: '−2.25', cylinder: '−0.75', axis: '180°', add: '+1.50' },
    { eye: 'OI', sphere: '−1.75', cylinder: '−0.50', axis: '175°', add: '+1.50' },
  ];

  protected readonly orderSteps = ['Pedido', 'Laboratorio', 'Biselado', 'Listo', 'Entregado'];
  protected readonly orderStepReached = 2;
}
