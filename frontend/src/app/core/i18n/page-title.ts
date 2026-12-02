import { effect, inject, Injectable, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { SessionKind } from '../services/api-client';
import { Inbox } from '../services/inbox';
import { titleWithUnread } from '../utils/inbox';
import { t } from './i18n';

function areaOf(url: string): SessionKind {
  if (url.startsWith('/panel')) return 'panel';
  if (url.startsWith('/admin')) return 'admin';
  return 'portal';
}

/**
 * El `title` de cada ruta es una clave de `titles`; se vuelve a traducir al cambiar de idioma y
 * lleva por delante el total de notificaciones sin leer del área que se está viendo.
 */
@Injectable({ providedIn: 'root' })
export class PageTitle extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly inbox = inject(Inbox);
  private readonly key = signal<string | undefined>(undefined);
  private readonly area = signal<SessionKind>('portal');

  constructor() {
    super();
    effect(() => {
      const key = this.key();
      const unread = this.inbox.feed(this.area()).unread();
      this.title.setTitle(titleWithUnread(key ? t(`titles.${key}`) : 'Nítido', unread));
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.area.set(areaOf(snapshot.url));
    this.key.set(this.buildTitle(snapshot));
  }
}
