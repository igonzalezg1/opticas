import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { t } from '../../../core/i18n/i18n';
import { StoredFileRef } from '../../../core/models/money';
import { MoneyApi } from '../../../core/services/money-api';
import { moneyErrorMessage } from '../../../core/utils/money-errors';
import { RX_FILE_ACCEPT, formatFileSize, rxFileProblem } from '../../../core/utils/sales';
import { Icon } from '../icon/icon';
import { Modal } from '../modal/modal';

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(t('sales.rxFile.errors.read')));
    reader.readAsDataURL(file);
  });
}

/** Receta firmada: la sube al API, la muestra en un visor y permite cambiarla o quitarla. */
@Component({
  selector: 'app-rx-file',
  imports: [Icon, Modal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'block' },
  templateUrl: './rx-file.html',
})
export class RxFile {
  private readonly api = inject(MoneyApi);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly t = t;
  protected readonly accept = RX_FILE_ACCEPT;
  protected readonly formatFileSize = formatFileSize;

  readonly file = model<StoredFileRef | null>(null);
  readonly readonly = input(false);
  readonly required = input(false);
  readonly idPrefix = input('rx-file');

  protected readonly uploading = signal(false);
  protected readonly dragging = signal(false);
  protected readonly error = signal('');

  protected readonly viewerOpen = signal(false);
  protected readonly viewerLoading = signal(false);
  protected readonly viewerError = signal('');
  protected readonly viewerUrl = signal<string | null>(null);
  protected readonly viewerIsImage = computed(() => this.file()?.mime.startsWith('image/'));

  protected readonly viewerFrameUrl = computed(() => {
    const url = this.viewerUrl();
    return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
  });

  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');
  private readonly camera = viewChild<ElementRef<HTMLInputElement>>('camera');
  private blob: Blob | null = null;
  private viewerGeneration = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.releaseViewer());
  }

  protected choose(): void {
    this.picker()?.nativeElement.click();
  }

  protected takePhoto(): void {
    this.camera()?.nativeElement.click();
  }

  protected onPicked(input: HTMLInputElement): void {
    const picked = input.files?.[0];
    input.value = '';
    if (picked) void this.upload(picked);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped && !this.uploading()) void this.upload(dropped);
  }

  protected remove(): void {
    this.error.set('');
    this.file.set(null);
  }

  private async upload(picked: File): Promise<void> {
    this.error.set('');
    const problem = rxFileProblem(picked);
    if (problem) {
      this.error.set(t(`sales.rxFile.errors.${problem}`));
      return;
    }
    this.uploading.set(true);
    try {
      const data = await readAsDataUrl(picked);
      this.file.set(await this.api.uploadFile(picked.name, data));
    } catch (reason) {
      this.error.set(
        reason instanceof Error && !('status' in reason)
          ? reason.message
          : moneyErrorMessage(reason),
      );
    } finally {
      this.uploading.set(false);
    }
  }

  protected async openViewer(): Promise<void> {
    const current = this.file();
    if (!current) return;
    this.viewerOpen.set(true);
    this.viewerError.set('');
    this.viewerLoading.set(true);
    const generation = ++this.viewerGeneration;
    try {
      const blob = await this.api.fileBlob(current.id);
      if (generation !== this.viewerGeneration) return;
      this.blob = blob;
      this.viewerUrl.set(URL.createObjectURL(blob));
    } catch {
      if (generation === this.viewerGeneration) this.viewerError.set(t('sales.rxFile.viewError'));
    } finally {
      if (generation === this.viewerGeneration) this.viewerLoading.set(false);
    }
  }

  protected closeViewer(): void {
    this.viewerOpen.set(false);
    this.releaseViewer();
  }

  protected openInTab(): void {
    if (!this.blob) return;
    const url = URL.createObjectURL(this.blob);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  private releaseViewer(): void {
    this.viewerGeneration++;
    const url = this.viewerUrl();
    if (url) URL.revokeObjectURL(url);
    this.viewerUrl.set(null);
    this.blob = null;
    this.viewerLoading.set(false);
  }
}
