import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { t } from '../../../core/i18n/i18n';
import { mediaUrl } from '../../../core/services/api-client';
import { TryOnSetup } from '../../../core/utils/try-on';
import { Icon } from '../icon/icon';
import type { TryOnEngine } from './try-on-engine';

type TryOnError = 'denied' | 'noCamera' | 'unsupported' | 'failed';

const MEDIAPIPE_ASSETS = 'mediapipe';
/** Cuadros seguidos sin cara antes de pedirle a la persona que se acomode. */
const NO_FACE_FRAMES = 20;

/**
 * Probador virtual a pantalla completa: abre la cámara de frente y dibuja el armazón sobre la
 * cara. Todo se procesa en el dispositivo; la cámara se apaga al cerrar.
 */
@Component({
  selector: 'app-try-on',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown.escape)': 'onEscape()' },
  template: `
    @if (open()) {
      <div
        class="fixed inset-0 z-[70] flex flex-col bg-black text-white"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="t('portal.tryOn.title')"
      >
        <video #video class="hidden" playsinline muted></video>
        <canvas
          #canvas
          class="absolute inset-0 size-full -scale-x-100 object-cover"
          [class.opacity-0]="state() !== 'running' || !!photo()"
        ></canvas>
        @if (photo(); as shot) {
          <img [src]="shot.url" alt="" class="absolute inset-0 size-full object-cover" />
        }

        <header
          class="relative flex items-start justify-between gap-4 bg-gradient-to-b from-black/70 to-transparent px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-10 sm:px-6"
        >
          <div class="min-w-0">
            <p class="text-[13px] font-semibold tracking-wide text-white/70 uppercase">
              {{ t('portal.tryOn.title') }}
            </p>
            <h2 class="truncate text-[18px] leading-6 font-bold">{{ name() }}</h2>
          </div>
          <button
            type="button"
            class="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 backdrop-blur transition-colors duration-150 hover:bg-white/25"
            [attr.aria-label]="t('portal.tryOn.close')"
            (click)="closed.emit()"
          >
            <app-icon name="x-mark" class="size-6" />
          </button>
        </header>

        <div class="relative flex flex-1 items-center justify-center px-6 text-center">
          @if (state() === 'loading') {
            <p class="text-[17px] font-semibold" role="status">{{ t('portal.tryOn.loading') }}</p>
          } @else if (state() === 'error') {
            <div class="max-w-[420px]" role="alert">
              <p class="text-[17px] font-semibold">
                {{ t('portal.tryOn.errors.' + error()) }}
              </p>
              @if (error() !== 'unsupported') {
                <button type="button" class="btn btn-secondary mt-5" (click)="start()">
                  {{ t('portal.tryOn.retry') }}
                </button>
              }
            </div>
          } @else if (noFace() && !photo()) {
            <p
              class="rounded-2xl bg-black/60 px-4 py-3 text-[16px] font-semibold backdrop-blur"
              role="status"
            >
              {{ t('portal.tryOn.noFace') }}
            </p>
          }
        </div>

        <footer
          class="relative bg-gradient-to-t from-black/80 to-transparent px-4 pt-12 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center sm:px-6"
        >
          @if (photo(); as shot) {
            <div class="flex flex-wrap items-center justify-center gap-3">
              <a class="btn btn-primary" [href]="shot.url" [download]="shot.fileName">
                <app-icon name="arrow-down-tray" class="size-5" />
                {{ t('portal.tryOn.download') }}
              </a>
              @if (canShare) {
                <button type="button" class="btn btn-secondary" (click)="share()">
                  <app-icon name="share" class="size-5" />
                  {{ t('portal.tryOn.share') }}
                </button>
              }
              <button type="button" class="btn btn-secondary" (click)="discardPhoto()">
                {{ t('portal.tryOn.retake') }}
              </button>
            </div>
          } @else if (state() === 'running') {
            <button
              type="button"
              class="mx-auto flex size-[68px] cursor-pointer items-center justify-center rounded-full border-4 border-white/90 bg-white/20 backdrop-blur transition-transform duration-150 active:scale-95"
              [attr.aria-label]="t('portal.tryOn.capture')"
              (click)="capture()"
            >
              <app-icon name="camera" class="size-7" />
            </button>
            <p class="mt-3 text-[14px] text-white/80">
              {{ t(setup().approximate ? 'portal.tryOn.approximate' : 'portal.tryOn.tip') }}
            </p>
          }
          <p class="mt-2 text-[12px] text-white/60">{{ t('portal.tryOn.privacy') }}</p>
        </footer>
      </div>
    }
  `,
})
export class TryOn {
  protected readonly t = t;
  protected readonly canShare = typeof navigator !== 'undefined' && 'share' in navigator;

  readonly open = input.required<boolean>();
  readonly setup = input.required<TryOnSetup>();
  readonly name = input('');
  readonly closed = output<void>();

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  protected readonly state = signal<'loading' | 'running' | 'error'>('loading');
  protected readonly error = signal<TryOnError>('failed');
  protected readonly noFace = signal(false);
  protected readonly photo = signal<{ url: string; blob: Blob; fileName: string } | null>(null);

  private engine: TryOnEngine | null = null;
  private stream: MediaStream | null = null;
  private frame = 0;
  private missed = 0;
  private session = 0;

  constructor() {
    effect(() => {
      const ready = this.open() && !!this.video() && !!this.canvas();
      untracked(() => (ready ? void this.start() : this.stop()));
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  protected onEscape(): void {
    if (this.open()) this.closed.emit();
  }

  protected async start(): Promise<void> {
    this.stop();
    const session = ++this.session;
    const video = this.video()?.nativeElement;
    const canvas = this.canvas()?.nativeElement;
    if (!video || !canvas) return;
    this.state.set('loading');
    if (!navigator.mediaDevices?.getUserMedia) return this.fail('unsupported');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (reason) {
      const name = (reason as DOMException | null)?.name;
      return this.fail(
        name === 'NotAllowedError' || name === 'SecurityError'
          ? 'denied'
          : name === 'NotFoundError' || name === 'OverconstrainedError'
            ? 'noCamera'
            : 'failed',
      );
    }
    if (session !== this.session) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.stream = stream;

    try {
      video.srcObject = stream;
      await video.play();
      const { TryOnEngine } = await import('./try-on-engine');
      const engine = await TryOnEngine.create(canvas, MEDIAPIPE_ASSETS);
      if (session !== this.session) {
        engine.dispose();
        return;
      }
      this.engine = engine;
      const setup = this.setup();
      await engine.setGlasses({
        frontUrl: mediaUrl(`/api/media/${setup.frontId}`)!,
        sideUrl: setup.sideId ? mediaUrl(`/api/media/${setup.sideId}`) : null,
        hingeY: setup.hingeY,
        frameWidthMm: setup.frameWidthMm,
        templeLengthMm: setup.templeLengthMm,
      });
    } catch {
      if (session === this.session) this.fail('failed');
      return;
    }
    if (session !== this.session) return;
    this.state.set('running');
    this.loop(video, session);
  }

  private loop(video: HTMLVideoElement, session: number): void {
    const draw = () => {
      if (session !== this.session || !this.engine) return;
      if (!this.photo() && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        this.missed = this.engine.render(video, performance.now()) ? 0 : this.missed + 1;
        const lost = this.missed >= NO_FACE_FRAMES;
        if (lost !== this.noFace()) this.noFace.set(lost);
      }
      this.frame = requestAnimationFrame(draw);
    };
    this.frame = requestAnimationFrame(draw);
  }

  protected async capture(): Promise<void> {
    if (!this.engine) return;
    const blob = await this.engine.capture(true);
    this.discardPhoto();
    const slug = this.name()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    this.photo.set({
      blob,
      url: URL.createObjectURL(blob),
      fileName: t('portal.tryOn.photoName', { name: slug || 'lentes' }),
    });
  }

  protected async share(): Promise<void> {
    const shot = this.photo();
    if (!shot) return;
    const file = new File([shot.blob], shot.fileName, { type: shot.blob.type });
    const text = t('portal.tryOn.shareText', { name: this.name() });
    try {
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else await navigator.share({ text, url: location.href });
    } catch {
      // La persona canceló la hoja de compartir.
    }
  }

  protected discardPhoto(): void {
    const shot = this.photo();
    if (shot) URL.revokeObjectURL(shot.url);
    this.photo.set(null);
  }

  private fail(error: TryOnError): void {
    this.stop();
    this.error.set(error);
    this.state.set('error');
  }

  private stop(): void {
    this.session++;
    cancelAnimationFrame(this.frame);
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.engine?.dispose();
    this.engine = null;
    this.missed = 0;
    this.noFace.set(false);
    this.discardPhoto();
  }
}
