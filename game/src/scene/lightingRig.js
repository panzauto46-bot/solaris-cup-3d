// Twilight stadium lighting rig with ACESFilmic tone mapping and tuned PCF shadows.
import * as THREE from 'three';

export function setupLightingRig(scene, renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  scene.fog = new THREE.FogExp2(0x131d33, 0.0042);

  // Warm-sky / deep-turf ambient bounce
  const hemi = new THREE.HemisphereLight(0xa8c8ff, 0x1e4b2b, 0.82);
  scene.add(hemi);

  // Primary golden-hour key light casting crisp stadium shadows
  const sunKey = new THREE.DirectionalLight(0xffe1b8, 2.05);
  sunKey.position.set(28, 42, 24);
  sunKey.castShadow = true;
  sunKey.shadow.mapSize.set(2048, 2048);
  sunKey.shadow.camera.near = 10;
  sunKey.shadow.camera.far = 120;
  sunKey.shadow.camera.left = -38;
  sunKey.shadow.camera.right = 38;
  sunKey.shadow.camera.top = 28;
  sunKey.shadow.camera.bottom = -28;
  sunKey.shadow.bias = -0.0005;
  scene.add(sunKey);

  // Cool twilight rim light separating silhouettes from stands
  const rimLight = new THREE.DirectionalLight(0x689fff, 0.72);
  rimLight.position.set(-34, 24, -28);
  scene.add(rimLight);

  // Stadium floodlight corner accents (no extra shadow cost)
  const towerCoords = [
    [-31, 21, -22],
    [31, 21, -22],
    [-31, 21, 22],
    [31, 21, 22],
  ];
  for (const [x, y, z] of towerCoords) {
    const spot = new THREE.PointLight(0xfff4de, 45, 72, 1.5);
    spot.position.set(x, y, z);
    scene.add(spot);
  }

  return { hemi, sunKey, rimLight };
}
