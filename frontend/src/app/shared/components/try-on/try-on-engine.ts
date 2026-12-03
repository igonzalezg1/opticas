import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import type { NormalizedLandmark } from '@mediapipe/tasks-vision';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  Vector3,
  VideoTexture,
  WebGLRenderer,
} from 'three';

export interface TryOnGlasses {
  frontUrl: string;
  sideUrl: string | null;
  /** Altura del recorte de perfil (0 arriba, 1 abajo) donde la varilla se une al frente. */
  hingeY: number;
  frameWidthMm: number;
  templeLengthMm: number;
}

export type FrameSource = HTMLVideoElement | HTMLImageElement | HTMLCanvasElement;

/** Diámetro del iris: casi igual en todas las personas, sirve de regla para medir la cara. */
const IRIS_MM = 11.7;
/** Del ojo al lente y cuánto baja el centro del armazón respecto a la línea de los ojos. */
const LENS_DISTANCE_MM = 13;
const FRAME_DROP_MM = 3;
const TEMPLE_INSET_MM = 2;
const FRONT_DEPTH_MM = 6;
const MAX_SPLAY = 0.22;
/** La punta de la varilla se desvanece: en la cara real la tapan la oreja y el pelo. */
const TEMPLE_FADE_FROM = 0.5;
const TEMPLE_FADE_TO = 0.85;

const RIGHT_EYE_OUTER = 33;
const RIGHT_EYE_INNER = 133;
const LEFT_EYE_INNER = 362;
const LEFT_EYE_OUTER = 263;
const FOREHEAD = 10;
const CHIN = 152;
const RIGHT_EAR = 234;
const LEFT_EAR = 454;
const RIGHT_IRIS = [469, 470, 471, 472];
const LEFT_IRIS = [474, 475, 476, 477];

const POSITION_FOLLOW = 0.65;
const ROTATION_FOLLOW = 0.55;
const SCALE_FOLLOW = 0.08;

function loadTexture(url: string): Promise<Texture> {
  return new Promise((resolve, reject) => {
    new TextureLoader().load(
      url,
      (texture) => {
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = 8;
        resolve(texture);
      },
      undefined,
      () => reject(new Error('texture')),
    );
  });
}

/**
 * Tira vertical que va del frente hacia la oreja, con la punta desvanecida. Empieza después del
 * frente: en la foto de perfil el aro se ve de canto y ese tramo ya lo dibuja la foto de frente.
 */
function templeGeometry(length: number, top: number, bottom: number): BufferGeometry {
  const stops = [
    { u: (FRONT_DEPTH_MM + 3) / length, alpha: 1 },
    { u: TEMPLE_FADE_FROM, alpha: 1 },
    { u: TEMPLE_FADE_TO, alpha: 0 },
    { u: 1, alpha: 0 },
  ];
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  for (const { u, alpha } of stops) {
    positions.push(0, top, -u * length, 0, bottom, -u * length);
    uvs.push(u, 1, u, 0);
    colors.push(1, 1, 1, alpha, 1, 1, 1, alpha);
  }
  const indices: number[] = [];
  for (let step = 0; step < stops.length - 1; step++) {
    const at = step * 2;
    indices.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 4));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Dibuja el cuadro de la cámara con los lentes encima. La cara se detecta en el propio
 * dispositivo (MediaPipe): la imagen nunca sale de él.
 */
export class TryOnEngine {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new OrthographicCamera(0, 1, 1, 0, 0.1, 6000);
  private readonly backdrop: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private readonly head = new Group();
  private readonly glasses = new Group();
  private readonly occluder: Mesh;
  private readonly hinges: {
    group: Group;
    material: MeshBasicMaterial;
    side: -1 | 1;
  }[] = [];
  private backdropTexture: Texture | null = null;
  private backdropSource: FrameSource | null = null;
  private frameWidthMm = 138;
  private irisRatio = 0;
  private tracked = false;
  private width = 0;
  private height = 0;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly landmarker: FaceLandmarker,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.camera.position.z = 3000;

    this.backdrop = new Mesh(
      new PlaneGeometry(1, 1),
      new MeshBasicMaterial({ depthTest: false, depthWrite: false }),
    );
    this.backdrop.renderOrder = -10;
    this.scene.add(this.backdrop);

    this.occluder = new Mesh(
      new SphereGeometry(1, 32, 20),
      new MeshBasicMaterial({ colorWrite: false }),
    );
    this.occluder.renderOrder = 0;
    this.head.add(this.occluder, this.glasses);
    this.head.visible = false;
    this.scene.add(this.head);
  }

  /** `assets` es la carpeta pública con `wasm/` y `face_landmarker.task`. */
  static async create(canvas: HTMLCanvasElement, assets: string): Promise<TryOnEngine> {
    const fileset = await FilesetResolver.forVisionTasks(`${assets}/wasm`);
    const options = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: `${assets}/face_landmarker.task`, delegate },
      runningMode: 'VIDEO' as const,
      numFaces: 1,
    });
    let landmarker: FaceLandmarker;
    try {
      landmarker = await FaceLandmarker.createFromOptions(fileset, options('GPU'));
    } catch {
      landmarker = await FaceLandmarker.createFromOptions(fileset, options('CPU'));
    }
    return new TryOnEngine(canvas, landmarker);
  }

  async setGlasses(glasses: TryOnGlasses): Promise<void> {
    const [front, side] = await Promise.all([
      loadTexture(glasses.frontUrl),
      glasses.sideUrl ? loadTexture(glasses.sideUrl) : null,
    ]);
    this.clearGlasses();
    this.frameWidthMm = glasses.frameWidthMm;

    const ratio = (texture: Texture) => {
      const image = texture.image as { width: number; height: number };
      return image.height / image.width;
    };
    const frontHeight = glasses.frameWidthMm * ratio(front);
    const frontMesh = new Mesh(
      new PlaneGeometry(glasses.frameWidthMm, frontHeight),
      new MeshBasicMaterial({ map: front, transparent: true, depthWrite: false }),
    );
    frontMesh.renderOrder = 3;
    this.glasses.add(frontMesh);

    if (side) {
      const length = glasses.templeLengthMm + FRONT_DEPTH_MM;
      const height = length * ratio(side);
      const top = glasses.hingeY * height;
      for (const direction of [-1, 1] as const) {
        const material = new MeshBasicMaterial({
          map: side,
          transparent: true,
          vertexColors: true,
          side: DoubleSide,
          depthWrite: false,
        });
        const mesh = new Mesh(templeGeometry(length, top, top - height), material);
        mesh.renderOrder = 2;
        const hinge = new Group();
        hinge.position.x = direction * (glasses.frameWidthMm / 2 - TEMPLE_INSET_MM);
        hinge.add(mesh);
        this.glasses.add(hinge);
        this.hinges.push({ group: hinge, material, side: direction });
      }
    }
  }

  /** Dibuja un cuadro. Regresa `false` si no se ve ninguna cara. */
  render(source: FrameSource, timestamp: number): boolean {
    const width = 'videoWidth' in source ? source.videoWidth : source.width;
    const height = 'videoHeight' in source ? source.videoHeight : source.height;
    if (!width || !height) return false;
    this.resize(width, height);
    this.updateBackdrop(source);

    const face = this.landmarker.detectForVideo(source, timestamp).faceLandmarks[0];
    if (face) this.place(face);
    else this.tracked = false;
    this.head.visible = !!face && this.glasses.children.length > 0;
    this.renderer.render(this.scene, this.camera);
    return !!face;
  }

  /** La imagen que se ve, como espejo si `mirrored`. */
  capture(mirrored: boolean): Promise<Blob> {
    const copy = document.createElement('canvas');
    copy.width = this.width;
    copy.height = this.height;
    const context = copy.getContext('2d')!;
    if (mirrored) {
      context.translate(this.width, 0);
      context.scale(-1, 1);
    }
    context.drawImage(this.canvas, 0, 0);
    return new Promise((resolve, reject) =>
      copy.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('capture'))),
        'image/jpeg',
        0.92,
      ),
    );
  }

  dispose(): void {
    this.clearGlasses();
    this.backdropTexture?.dispose();
    this.backdrop.geometry.dispose();
    this.backdrop.material.dispose();
    this.occluder.geometry.dispose();
    this.landmarker.close();
    this.renderer.dispose();
  }

  private clearGlasses(): void {
    this.glasses.traverse((child) => {
      if (!(child instanceof Mesh)) return;
      const mesh = child as Mesh<BufferGeometry, MeshBasicMaterial>;
      mesh.geometry.dispose();
      mesh.material.map?.dispose();
      mesh.material.dispose();
    });
    this.glasses.clear();
    this.hinges.length = 0;
  }

  private resize(width: number, height: number): void {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.right = width;
    this.camera.top = height;
    this.camera.updateProjectionMatrix();
    this.backdrop.scale.set(width, height, 1);
    this.backdrop.position.set(width / 2, height / 2, -2500);
  }

  private updateBackdrop(source: FrameSource): void {
    if (this.backdropSource !== source) {
      this.backdropTexture?.dispose();
      // Un <video> no tiene `width`/`height` propios: solo `VideoTexture` lee su tamaño real.
      this.backdropTexture =
        source instanceof HTMLVideoElement ? new VideoTexture(source) : new Texture(source);
      this.backdropTexture.colorSpace = SRGBColorSpace;
      this.backdropTexture.generateMipmaps = false;
      this.backdropSource = source;
      this.backdrop.material.map = this.backdropTexture;
      this.backdrop.material.needsUpdate = true;
    }
    if (!(source instanceof HTMLVideoElement)) this.backdropTexture!.needsUpdate = true;
  }

  /** Lleva un punto de la cara a la escena: pixeles, con `y` hacia arriba y `z` hacia la cámara. */
  private point(landmark: NormalizedLandmark): Vector3 {
    return new Vector3(
      landmark.x * this.width,
      (1 - landmark.y) * this.height,
      -landmark.z * this.width,
    );
  }

  private irisPixels(face: NormalizedLandmark[], ring: number[]): number {
    const [a, b, c, d] = ring.map((index) => face[index]);
    const span = (p: NormalizedLandmark, q: NormalizedLandmark) =>
      Math.hypot((p.x - q.x) * this.width, (p.y - q.y) * this.height);
    return Math.max(span(a, c), span(b, d));
  }

  private place(face: NormalizedLandmark[]): void {
    const rightOuter = this.point(face[RIGHT_EYE_OUTER]);
    const leftOuter = this.point(face[LEFT_EYE_OUTER]);
    const eyes = rightOuter
      .clone()
      .add(leftOuter)
      .add(this.point(face[RIGHT_EYE_INNER]))
      .add(this.point(face[LEFT_EYE_INNER]))
      .multiplyScalar(0.25);

    const across = leftOuter.clone().sub(rightOuter);
    const eyeSpan = across.length();
    const x = across.normalize();
    const up = this.point(face[FOREHEAD]).sub(this.point(face[CHIN])).normalize();
    const z = x.clone().cross(up).normalize();
    const y = z.clone().cross(x).normalize();
    const rotation = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));

    // El iris se ve más angosto al girar la cabeza; su proporción con la distancia entre los
    // ojos no cambia, así que se promedia en el tiempo y la escala sale de esa distancia.
    const iris = (this.irisPixels(face, RIGHT_IRIS) + this.irisPixels(face, LEFT_IRIS)) / 2;
    const ratio = iris / eyeSpan;
    this.irisRatio = this.irisRatio
      ? this.irisRatio + (Math.max(ratio, this.irisRatio * 0.9) - this.irisRatio) * SCALE_FOLLOW
      : ratio;
    const pixelsPerMm = (eyeSpan * this.irisRatio) / IRIS_MM;

    const position = eyes
      .addScaledVector(z, LENS_DISTANCE_MM * pixelsPerMm)
      .addScaledVector(y, -FRAME_DROP_MM * pixelsPerMm);

    if (this.tracked) {
      this.head.position.lerp(position, POSITION_FOLLOW);
      this.head.quaternion.slerp(rotation, ROTATION_FOLLOW);
    } else {
      this.head.position.copy(position);
      this.head.quaternion.copy(rotation);
      this.tracked = true;
    }
    this.head.scale.setScalar(pixelsPerMm);

    const ears = this.point(face[RIGHT_EAR]).add(this.point(face[LEFT_EAR])).multiplyScalar(0.5);
    const toEars = ears.sub(position);
    const halfHead = this.point(face[LEFT_EAR]).distanceTo(this.point(face[RIGHT_EAR])) / 2;
    const earDepth = Math.max(40, -toEars.dot(z) / pixelsPerMm);
    const halfHeadMm = halfHead / pixelsPerMm;
    this.occluder.position.set(0, toEars.dot(y) / pixelsPerMm - 10, -earDepth);
    this.occluder.scale.set(halfHeadMm - 1, 125, earDepth - LENS_DISTANCE_MM + 4);

    const splay = Math.atan2(halfHeadMm + 2 - this.frameWidthMm / 2, earDepth);
    for (const hinge of this.hinges) {
      hinge.group.rotation.y = -hinge.side * Math.min(MAX_SPLAY, Math.max(-MAX_SPLAY, splay));
      // La varilla del lado que se aleja queda detrás de la cara: se desvanece al girar.
      hinge.material.opacity = Math.min(1, Math.max(0, 1 + (hinge.side * x.z + 0.04) / 0.1));
    }
  }
}
