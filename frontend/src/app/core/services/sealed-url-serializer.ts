import { DefaultUrlSerializer, UrlSerializer, UrlTree } from '@angular/router';
import { sealUrl, unsealUrl } from '../utils/url-seal';

/**
 * La barra de direcciones y los `href` llevan los ids y los query params sellados; dentro de la
 * aplicación las rutas siguen viendo los valores reales.
 */
export class SealedUrlSerializer implements UrlSerializer {
  private readonly plain = new DefaultUrlSerializer();

  parse(url: string): UrlTree {
    return this.plain.parse(unsealUrl(url));
  }

  serialize(tree: UrlTree): string {
    return sealUrl(this.plain.serialize(tree));
  }
}
