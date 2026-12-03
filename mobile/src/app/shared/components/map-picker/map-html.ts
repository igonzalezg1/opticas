import { MAP_STYLE_URL, MapPoint, POINT_ZOOM } from '../../../core/utils/map';

const MAPLIBRE = 'https://unpkg.com/maplibre-gl@5/dist/maplibre-gl';

/**
 * Página del mapa (MapLibre) que corre dentro del WebView. El marcador está fijo al centro y se
 * arrastra el mapa; cada vez que se detiene avisa su centro. `window.setPoint` lo mueve desde
 * la app.
 */
export function mapHtml(point: MapPoint, pinColor: string, background: string): string {
  return `<!doctype html>
<html>
<head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="${MAPLIBRE}.css">
<style>
  html, body, #map { margin: 0; height: 100%; background: ${background}; }
  .pin { position: absolute; left: 50%; top: 50%; width: 30px; height: 40px;
    transform: translate(-50%, -100%); pointer-events: none;
    filter: drop-shadow(0 3px 4px rgba(0, 0, 0, 0.3)); }
  .pin::before { content: ''; position: absolute; top: 0; left: 0; box-sizing: border-box;
    width: 30px; height: 30px; border: 3px solid #fff; border-radius: 50% 50% 50% 0;
    background: ${pinColor}; transform: rotate(-45deg); }
  .pin::after { content: ''; position: absolute; top: 10px; left: 10px; width: 10px;
    height: 10px; border-radius: 50%; background: #fff; }
  .maplibregl-ctrl-group { overflow: hidden; border-radius: 12px !important; }
  .maplibregl-ctrl-attrib a { pointer-events: none; }
</style>
</head>
<body>
<div id="map"></div>
<div class="pin"></div>
<script src="${MAPLIBRE}.js"></script>
<script>
  var expected = [${point.latitude}, ${point.longitude}];
  var map = new maplibregl.Map({
    container: 'map',
    style: '${MAP_STYLE_URL}',
    center: [${point.longitude}, ${point.latitude}],
    zoom: ${POINT_ZOOM},
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false
  });
  map.touchZoomRotate.disableRotation();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left');
  map.once('load', function () {
    var credit = document.querySelector('.maplibregl-ctrl-attrib');
    if (credit) credit.classList.remove('maplibregl-compact-show');
  });
  map.on('moveend', function () {
    var center = map.getCenter();
    var same = Math.abs(center.lat - expected[0]) < 1e-7 && Math.abs(center.lng - expected[1]) < 1e-7;
    if (same) return;
    expected = [center.lat, center.lng];
    window.ReactNativeWebView.postMessage(JSON.stringify({ latitude: center.lat, longitude: center.lng }));
  });
  window.setPoint = function (latitude, longitude) {
    expected = [latitude, longitude];
    map.jumpTo({ center: [longitude, latitude] });
  };
</script>
</body>
</html>`;
}
