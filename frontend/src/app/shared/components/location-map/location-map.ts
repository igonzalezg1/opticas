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
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import {
  COUNTRY_ZOOM,
  MAP_STYLE_URL,
  MapPoint,
  MEXICO_CENTER,
  POINT_ZOOM,
} from '../../../core/utils/map';

const STYLES_ID = 'maplibre-styles';

/**
 * Mapa vectorial (MapLibre) con un marcador. Con `editable` el punto se mueve arrastrándolo o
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
  private library?: typeof import('maplibre-gl');
  private map?: MapLibreMap;
  private marker?: Marker;
  private destroyed = false;

  constructor() {
    effect(() => {
      const element = this.element().nativeElement;
      untracked(() => void this.mount(element));
    });
    effect(() => {
      const point = this.point();
      untracked(() => this.show(point));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.map?.remove();
    });
  }

  /** La hoja de estilos de MapLibre se carga con el primer mapa, no con la página. */
  private loadStyles(): void {
    if (document.getElementById(STYLES_ID)) return;
    const link = document.createElement('link');
    link.id = STYLES_ID;
    link.rel = 'stylesheet';
    link.href = 'maplibre.css';
    document.head.append(link);
  }

  private async mount(element: HTMLElement): Promise<void> {
    this.loadStyles();
    // MapLibre es CommonJS: según el empaquetador llega en `default` o directo.
    const module = await import('maplibre-gl');
    const library = (module as { default?: typeof import('maplibre-gl') }).default ?? module;
    if (this.destroyed) return;
    this.library = library;
    const start = this.point();
    const map = new library.Map({
      container: element,
      style: MAP_STYLE_URL,
      center: start
        ? [start.longitude, start.latitude]
        : [MEXICO_CENTER.longitude, MEXICO_CENTER.latitude],
      zoom: start ? POINT_ZOOM : COUNTRY_ZOOM,
      // El crédito de OpenStreetMap es obligatorio: queda plegado tras el botón de información.
      attributionControl: { compact: true },
      // La rueda del ratón desplaza la página, no el mapa.
      scrollZoom: false,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
    });
    map.touchZoomRotate.disableRotation();
    map.addControl(new library.NavigationControl({ showCompass: false }), 'top-left');
    map.once('load', () => {
      element.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
    });
    if (this.editable()) {
      map.on('click', (event) =>
        this.moved.emit({ latitude: event.lngLat.lat, longitude: event.lngLat.lng }),
      );
    }
    this.map = map;
    this.show(start);
    // Dentro de un diálogo el contenedor todavía no tiene su tamaño final al crearse.
    setTimeout(() => !this.destroyed && map.resize(), 300);
  }

  private show(point: MapPoint | null): void {
    const { library, map } = this;
    if (!library || !map) return;
    if (!point) {
      this.marker?.remove();
      this.marker = undefined;
      return;
    }
    const at: [number, number] = [point.longitude, point.latitude];
    if (this.marker) {
      this.marker.setLngLat(at);
    } else {
      const pin = document.createElement('div');
      pin.className = 'map-pin';
      const marker = new library.Marker({
        element: pin,
        anchor: 'bottom',
        draggable: this.editable(),
      })
        .setLngLat(at)
        .addTo(map);
      marker.on('dragend', () => {
        const { lat, lng } = marker.getLngLat();
        this.moved.emit({ latitude: lat, longitude: lng });
      });
      this.marker = marker;
    }
    if (!map.getBounds().contains(at) || map.getZoom() < 12) {
      map.jumpTo({ center: at, zoom: POINT_ZOOM });
    }
  }
}
