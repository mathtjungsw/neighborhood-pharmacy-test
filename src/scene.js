import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const stationByName = { Shelf: 'shelf', Order: 'order', Counter: 'counter', Pharmacist: 'counter' };
const focusPosition = {
  counter: new THREE.Vector3(-0.75, 1.0, 0.25),
  shelf: new THREE.Vector3(0, 1.85, -2.2),
  order: new THREE.Vector3(2.65, 0.6, -1.34),
};
const shopCenter = new THREE.Vector3(0, 1.10, 0);
const viewOffset = new THREE.Vector3(6.3, 6.75, 11.7);
const asset = (name) => new URL(`models/${name}`, document.baseURI).href;
const wetCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

function createRain() {
  const positions = new Float32Array(34 * 6);
  const speeds = [];
  for (let i = 0; i < 34; i++) {
    const offset = i * 6;
    const height = 1 + ((i * .377) % 1.6);
    const depth = -.9 + (i * .511) % 3.2;
    positions.set([-3.41, height, depth, -3.41, height - .085, depth + .025], offset);
    speeds.push(1.02 + (i % 6) * .16);
  }
  const geo = new THREE.BufferGeometry();
  const attr = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', attr);
  const material = new THREE.LineBasicMaterial({ color: 0xf2fcff, transparent: true, opacity: .85 });
  const mesh = new THREE.LineSegments(geo, material);
  mesh.visible = false;
  return {
    mesh,
    advance(delta) {
      for (let i = 0; i < speeds.length; i++) {
        const y = i * 6 + 1;
        positions[y] -= speeds[i] * delta;
        if (positions[y] < 1.12) positions[y] = 2.54;
        positions[y + 3] = positions[y] - .085;
      }
      attr.needsUpdate = true;
    },
  };
}

function releaseModel(root) {
  const materials = new Set();
  root.traverse(object => {
    if (!object.geometry) return;
    object.geometry.dispose();
    for (const material of [].concat(object.material)) materials.add(material);
  });
  for (const material of materials) material.dispose();
}

/** Show the baked portrait while the lightweight, interactive glTF miniature loads. */
export function mountScene(container, { onPick } = {}) {
  const frameBounds=container.querySelector('#scene-frame');
  const still=frameBounds.querySelector('img');
  let renderer;
  const handheld = window.matchMedia('(pointer: coarse)').matches;
  const limitedDevice = Math.min(navigator.hardwareConcurrency || 4, navigator.deviceMemory || 8) <= 4;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !limitedDevice, alpha: true, powerPreference: 'low-power',
    });
  } catch {
    return { update() {}, destroy() { still.remove(); } };
  }

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-label', '약국 전경. 손님과 접수대, 약장, 입고 상자를 눌러 이용하세요.');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', opacity: '0', touchAction: 'pan-y' });
  container.append(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, handheld || limitedDevice ? 1.25 : 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = !limitedDevice;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const world = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-6, 6, 4, -4, .1, 70);
  const hemi = new THREE.HemisphereLight(0xfffae7, 0xc1cdbb, 2.1);
  const sun = new THREE.DirectionalLight(0xffe9c8, 2.8);
  sun.position.set(-3, 8, 5);
  sun.castShadow = !limitedDevice;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 25 });
  sun.shadow.normalBias = .025;
  sun.shadow.bias = -.0003;
  const fill = new THREE.DirectionalLight(0xf0fcff, 1.1);
  fill.position.set(5, 5, 0);
  world.add(hemi, sun, fill);
  const rain = createRain();
  world.add(rain.mesh);

  let root, raf = 0, running = true, contextLost = false, inView = true, redraw = true;
  let state = { queue: 2, rain: false, night: false, focus: null, panelOpen: false };
  let zoom = 1, prev = 0, renderedWidth=0, renderedHeight=0;
  const frameInterval=handheld||limitedDevice?45:31;
  const guests = [];
  const hitMeshes = [];
  const animatedTarget = shopCenter.clone();
  const target = shopCenter.clone();
  const pointer = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const shot = { halfWidth: 5.4, halfHeight: 4.1, dx: 0, dy: 0 };
  const drawerOffset = new THREE.Vector3();
  const drawerBase = new THREE.Vector3();
  let drawer = null;

  function applyCamera() {
    camera.position.copy(animatedTarget).add(viewOffset);
    camera.lookAt(animatedTarget);
    camera.left = (-shot.halfWidth + shot.dx) / zoom;
    camera.right = (shot.halfWidth + shot.dx) / zoom;
    camera.top = (shot.halfHeight + shot.dy) / zoom;
    camera.bottom = (-shot.halfHeight + shot.dy) / zoom;
    camera.updateProjectionMatrix();
  }

  function schedule() {
    if (!raf && running && root && inView && !contextLost && !document.hidden) raf = requestAnimationFrame(frame);
  }

  function resize() {
    const width = container.clientWidth, height = container.clientHeight;
    if (!width || !height) return;
    if(width!==renderedWidth||height!==renderedHeight){
      renderer.setSize(width, height, false);
      renderedWidth=width;
      renderedHeight=height;
    }
    const frame=frameBounds.getBoundingClientRect(),stage=container.getBoundingClientRect();
    const scale=Math.min(Math.max(1,frame.width)/10.35,Math.max(1,frame.height)/6.9);
    shot.halfWidth=width/(2*scale);
    shot.halfHeight=height/(2*scale);
    shot.dx=(width/2-(frame.left-stage.left+frame.width/2))/scale;
    shot.dy=((frame.top-stage.top+frame.height/2)-height/2)/scale-.1;
    applyCamera();
    redraw = true;
    schedule();
  }

  function update(next) {
    if(next){
      const visual={
        queue:next.queue,
        rain:wetCodes.has(Number(next.weatherCode)),
        night:next.hour<6||next.hour>=19,
        focus:focusPosition[next.focus]?next.focus:null,
        panelOpen:next.panelOpen,
      };
      if(Object.keys(visual).every(key=>visual[key]===state[key]))return;
      state=visual;
    }
    guests.forEach((guest, i) => {
      if (!guest) return;
      const visible = i < state.queue;
      if (visible && !guest.visible) guest.userData.entry = reduceMotion.matches||state.panelOpen ? 0 : 1;
      guest.visible = visible;
    });
    hemi.color.setHex(state.night ? 0xcedcee : 0xfffae7);
    sun.color.setHex(state.night ? 0xffdeb1 : 0xffe9c8);
    sun.intensity = state.night ? 2.0 : 2.8;
    rain.mesh.visible = state.rain;
    target.copy(focusPosition[state.focus] || shopCenter);
    renderer.shadowMap.needsUpdate = true;
    redraw = true;
    schedule();
  }

  function frame(now) {
    raf = 0;
    if (!running || !root || !inView || contextLost || document.hidden) return;
    if (now - prev < frameInterval) { schedule(); return; }
    const dt = Math.min((now - prev) / 1000, .08);
    prev = now;
    const factor = reduceMotion.matches||handheld ? 1 : 1 - Math.exp(-12 * dt);
    const nextZoom = focusPosition[state.focus] ? 1.34 : 1;
    let moving = animatedTarget.distanceToSquared(target) > .00002 || Math.abs(zoom - nextZoom) > .0004;
    animatedTarget.lerp(target, factor);
    zoom += (nextZoom - zoom) * factor;
    if (drawer) {
      drawerOffset.copy(drawerBase);
      if (state.focus === 'shelf') drawerOffset.z += .24;
      moving ||= drawer.position.distanceToSquared(drawerOffset) > .00002;
      drawer.position.lerp(drawerOffset, factor);
    }
    for (const guest of guests) {
      if (!guest?.visible) continue;
      const entry = state.panelOpen ? 0 : guest.userData.entry || 0;
      if (entry > 0) {
        guest.position.z = guest.userData.baseZ + entry * .85;
        guest.position.y = guest.userData.baseY + Math.abs(Math.sin(entry * 14)) * .035;
        guest.userData.entry = Math.max(0, entry - dt * 1.4);
        moving = true;
        renderer.shadowMap.needsUpdate = true;
      } else {
        guest.userData.entry = 0;
        guest.position.z = guest.userData.baseZ;
        guest.position.y = guest.userData.baseY;
      }
    }
    const animate = rain.mesh.visible && !state.panelOpen && !reduceMotion.matches;
    if (animate) rain.advance(dt);
    if (moving || redraw || animate) {
      applyCamera();
      renderer.render(world, camera);
      redraw = false;
    }
    if (moving || animate) schedule();
  }

  function hit(event) {
    if (!root || !running) return null;
    const bounds = canvas.getBoundingClientRect();
    pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1,
      -(event.clientY - bounds.top) / bounds.height * 2 + 1);
    ray.setFromCamera(pointer, camera);
    for (const hit of ray.intersectObjects(hitMeshes, false)) {
      const station = hit.object.userData.station;
      if (station.owner.visible) return station.action ? station : null;
    }
    return null;
  }
  let press = null;
  function down(event) { press = [event.clientX, event.clientY]; }
  function up(event) {
    if (press && Math.hypot(event.clientX - press[0], event.clientY - press[1]) < 9) {
      const result = hit(event);
      if (result) onPick?.(result.action, result.guestIndex);
    }
    press = null;
  }
  function hover(event) { if (event.pointerType === 'mouse') canvas.style.cursor = hit(event) ? 'pointer' : 'default'; }
  function lost(event) { event.preventDefault(); contextLost = true; canvas.style.opacity='0'; still.hidden=false; }
  function restored() {
    contextLost=false;
    if (root) { canvas.style.opacity='1'; still.hidden=true; }
    resize();
  }
  function visibility() { prev = 0; redraw = true; schedule(); }
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointermove', hover);
  canvas.addEventListener('pointercancel', () => { press = null; });
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', restored);
  document.addEventListener('visibilitychange', visibility);
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(container);
  sizeObserver.observe(frameBounds);
  const viewObserver = new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; visibility(); });
  viewObserver.observe(container);
  resize();
  new GLTFLoader().load(asset('pharmacy.glb'), gltf => {
    if (!running) { releaseModel(gltf.scene); return; }
    root = gltf.scene;
    world.add(root);
    for (const owner of root.children) {
      const guest = /^Guest([1-4])$/.exec(owner.name);
      const action = guest ? 'counter' : stationByName[owner.name];
      if (guest) {
        guests[Number(guest[1])-1] = owner;
        Object.assign(owner.userData, { baseY: owner.position.y, baseZ: owner.position.z });
      }
      if (owner.name === 'Drawer') { drawer = owner; drawerBase.copy(owner.position); }
      owner.traverse(child => {
        if (!child.isMesh) return;
        child.castShadow = owner.name !== 'Interior';
        child.receiveShadow = true;
        child.userData.station = { action: owner.name === 'Drawer' ? 'shelf' : action, owner, guestIndex: guest ? Number(guest[1])-1 : null };
        hitMeshes.push(child);
      });
    }
    update();
    if (!contextLost) {
      applyCamera();
      renderer.render(world, camera);
      canvas.style.opacity = '1';
      still.hidden = true;
    }
  }, undefined, () => { still.hidden = false; });

  return {
    update,
    destroy() {
      running = false;
      cancelAnimationFrame(raf);
      sizeObserver.disconnect();
      viewObserver.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      releaseModel(world);
      sun.shadow.map?.dispose();
      renderer.dispose();
      canvas.remove();
      still.remove();
    },
  };
}
