import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import type { Map as LeafletMap, Marker } from 'leaflet';
import { MAP_TILES_URL, MapPoint, MEXICO_CENTER } from '../../../core/utils/map';

const POINT_ZOOM = 16;
const COUNTRY_ZOOM = 5;

/**
 * Mapa de OpenStreetMap con un marcador. Con `editable` el punto se mueve arrastrándolo o
 * tocando el mapa; sin él solo se muestra.
 *
 *   <app-location-map [point]="point()" editable (moved)="point.set($event)" />
 */
@Component({
  selector: 'app-location-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block overflow-hidden rounded-2xl border border-line' },
  template: `<div #map class="h-64 w-full" role="application" [attr.aria-label]="label()"></div>`,
})
export class LocationMap {
  /** Sin punto el mapa abre sobre todo el país y sin marcador. */
  readonly point = input<MapPoint | null>(null);
  readonly editable = input(false, { transform: booleanAttribute });
  readonly label = input('Mapa');
  readonly moved = output<MapPoint>();

  private readonly element = viewChild.required<ElementRef<HTMLElement>>('map');
  private leaflet?: typeof import('leaflet');
  private map?: LeafletMap;
  private marker?: Marker;

  constructor() {
    effect(() => {
      const element = this.element().nativeElement;
      untracked(() => void this.mount(element));
    });
    effect(() => {
      const point = this.point();
      untracked(() => this.show(point));
    });
    inject(DestroyRef).onDestroy(() => this.map?.remove());
  }

  private async mount(element: HTMLElement): Promise<void> {
    // Leaflet es CommonJS: según el empaquetador llega en `default` o directo.
    const module = await import('leaflet');
    const L = (module as { default?: typeof import('leaflet') }).default ?? module;
    this.leaflet = L;
    const map = L.map(element, { scrollWheelZoom: false }).setView(
      [MEXICO_CENTER.latitude, MEXICO_CENTER.longitude],
      COUNTRY_ZOOM,
    );
    L.tileLayer(MAP_TILES_URL, {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
    }).addTo(map);
    if (this.editable()) {
      map.on('click', (event) =>
        this.moved.emit({ latitude: event.latlng.lat, longitude: event.latlng.lng }),
      );
    }
    this.map = map;
    this.show(this.point());
    // Dentro de un diálogo el contenedor todavía no tiene su tamaño final al crearse.
    setTimeout(() => map.invalidateSize(), 300);
  }

  private show(point: MapPoint | null): void {
    const L = this.leaflet;
    if (!L || !this.map) return;
    if (!point) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }
    const at: [number, number] = [point.latitude, point.longitude];
    if (this.marker) {
      this.marker.setLatLng(at);
    } else {
      const marker = L.marker(at, {
        draggable: this.editable(),
        keyboard: false,
        icon: L.divIcon({ className: 'map-pin', iconSize: [28, 28], iconAnchor: [14, 14] }),
      }).addTo(this.map);
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLatLng();
        this.moved.emit({ latitude: lat, longitude: lng });
      });
      this.marker = marker;
    }
    if (!this.map.getBounds().contains(at) || this.map.getZoom() < 12) {
      this.map.setView(at, POINT_ZOOM);
    }
  }
}
