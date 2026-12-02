import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { t, tCount } from '../../../core/i18n/i18n';
import { PublicLocation, PublicOptica } from '../../../core/models/portal';
import { Paged } from '../../../core/services/paged';
import { PortalApi } from '../../../core/services/portal-api';
import { ErrorNote } from '../../../shared/components/error-note/error-note';
import { Icon } from '../../../shared/components/icon/icon';
import { PortalOpticaCard } from '../../../shared/components/portal-optica-card/portal-optica-card';

type Row = PublicOptica & { id: string };

@Component({
  selector: 'app-portal-opticas',
  imports: [FormsModule, ErrorNote, Icon, PortalOpticaCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opticas.html',
})
export class PortalOpticasPage {
  private readonly api = inject(PortalApi);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly t = t;

  private readonly params = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  protected readonly q = computed(() => this.params().get('q') ?? '');
  protected readonly state = computed(() => this.params().get('state') ?? '');
  protected readonly city = computed(() => this.params().get('city') ?? '');

  protected readonly list = new Paged<Row>();
  protected readonly locations = signal<PublicLocation[]>([]);
  protected readonly cities = computed(
    () => this.locations().find((item) => item.state === this.state())?.cities ?? [],
  );
  protected readonly hasFilters = computed(() => !!(this.q() || this.state() || this.city()));

  constructor() {
    this.api
      .locations()
      .then((locations) => this.locations.set(locations))
      .catch(() => this.locations.set([]));
    effect(() => {
      const query = {
        q: this.q() || undefined,
        state: this.state() || undefined,
        city: this.state() ? this.city() || undefined : undefined,
        limit: 12,
      };
      this.list.load(async (page) => {
        const result = await this.api.opticas({ ...query, page });
        return { ...result, items: result.items.map((item) => ({ ...item, id: item.slug })) };
      });
    });
  }

  protected total(): string {
    return tCount('portal.opticas.results', this.list.total());
  }

  protected set(patch: { q?: string; state?: string; city?: string }): void {
    const next = { q: this.q(), state: this.state(), city: this.city(), ...patch };
    if (patch.state !== undefined) next.city = '';
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        q: next.q.trim() || null,
        state: next.state || null,
        city: next.state ? next.city || null : null,
      },
    });
  }

  protected clear(): void {
    this.set({ q: '', state: '' });
  }

  protected submit(event: Event, value: string): void {
    event.preventDefault();
    this.set({ q: value });
  }
}
