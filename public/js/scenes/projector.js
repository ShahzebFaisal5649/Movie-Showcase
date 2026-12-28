// The landing scene: a projector throwing the collection onto a screen. Drag or scroll to move round it.
import { createStage } from './stage.js'

export async function mountProjector(host, films, onFilm) {
  const stage = await createStage(host, { fov: 34, shadows: true })
  const { THREE, scene, camera, still } = stage
  const solid = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.45, ...extra })

  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x2a2218, 1.5))
  const key = new THREE.DirectionalLight(0xffe7bd, 2.8)
  key.position.set(-4, 7, 6)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -10, right: 10, top: 8, bottom: -6 })
  scene.add(key)
  const rim = new THREE.DirectionalLight(0x9fb4d6, 0.7)
  rim.position.set(6, 3, -5)
  scene.add(rim)

  const rig = new THREE.Group()
  scene.add(rig)
  const add = (mesh, x, y, z, parent = rig) => { mesh.position.set(x, y, z); mesh.castShadow = true; parent.add(mesh); return mesh }

  const floor = new THREE.Mesh(new THREE.CircleGeometry(4.7, 72), solid(0x17130f, { roughness: 0.92, metalness: 0.02 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -2.3
  floor.receiveShadow = true
  rig.add(floor)

  // Screen: the posters change on it, framed in dark timber.
  const screen = new THREE.Group()
  screen.position.set(2.6, 0.35, -2.2)
  screen.rotation.y = -0.35
  rig.add(screen)
  add(new THREE.Mesh(new THREE.BoxGeometry(3.24, 4.74, 0.14), solid(0x2a241c)), 0, 0, -0.08, screen)
  const face = new THREE.MeshBasicMaterial({ color: 0xefe7d6 })
  const picture = add(new THREE.Mesh(new THREE.PlaneGeometry(2.96, 4.44), face), 0, 0, 0.01, screen)

  // Projector body, lens and two spoked reels.
  const projector = new THREE.Group()
  projector.position.set(-2.4, -0.85, 1.1)
  projector.rotation.y = 0.55
  rig.add(projector)
  add(new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.25, 1), solid(0x37332c)), 0, 0, 0, projector)
  add(new THREE.Mesh(new THREE.BoxGeometry(2.14, 0.12, 1.04), solid(0xe0a32e, { roughness: 0.35 })), 0, -0.3, 0, projector)
  for (const [radius, length, x, color] of [[0.34, 0.42, 1.2, 0x17140f], [0.27, 0.34, 1.52, 0x8c857a]]) {
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 40), solid(color, { metalness: 0.8, roughness: 0.25 }))
    lens.rotation.z = Math.PI / 2
    add(lens, x, 0.1, 0, projector)
  }
  const glass = new THREE.Mesh(new THREE.CircleGeometry(0.21, 32), new THREE.MeshBasicMaterial({ color: 0xfff1cc }))
  glass.rotation.y = Math.PI / 2
  add(glass, 1.7, 0.1, 0, projector)
  for (const x of [-0.7, 0.7]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.85, 16), solid(0x6d675d)), x, -1.02, 0, projector)

  function reel() {
    const shape = new THREE.Shape().absarc(0, 0, 0.82, 0, Math.PI * 2)
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2
      shape.holes.push(new THREE.Path().absarc(Math.cos(a) * 0.48, Math.sin(a) * 0.48, 0.2, 0, Math.PI * 2, true))
    }
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 40 })
    const group = new THREE.Group()
    const metal = solid(0xb7ae9e, { metalness: 0.85, roughness: 0.3 })
    add(new THREE.Mesh(geometry, metal), 0, 0, -0.2, group)
    add(new THREE.Mesh(geometry, metal), 0, 0, 0.13, group)
    const wound = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.26, 48), solid(0x14110d, { roughness: 0.4 }))
    wound.rotation.x = Math.PI / 2
    add(wound, 0, 0, 0, group)
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 24), solid(0xe0a32e))
    hub.rotation.x = Math.PI / 2
    add(hub, 0, 0, 0, group)
    return group
  }
  const reels = [add(reel(), -0.75, 1.45, 0, projector), add(reel(), 0.85, 1.6, 0, projector)]

  // The beam runs from the lens to the screen; its corners are computed once from both transforms.
  rig.updateMatrixWorld(true)
  const lens = rig.worldToLocal(projector.localToWorld(new THREE.Vector3(1.72, 0.1, 0)))
  const corners = [[-1.48, 2.22], [1.48, 2.22], [1.48, -2.22], [-1.48, -2.22]].map(([x, y]) => rig.worldToLocal(screen.localToWorld(new THREE.Vector3(x, y, 0.02))))
  const points = corners.flatMap((c, i) => [lens, c, corners[(i + 1) % 4]])
  const beam = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(points),
    new THREE.MeshBasicMaterial({ color: 0xffe2a6, transparent: true, opacity: 0.045, side: THREE.DoubleSide, depthWrite: false }))
  rig.add(beam)

  // Dust caught in the light.
  const motes = 260
  const seeds = Array.from({ length: motes }, () => ({ t: Math.random(), u: Math.random(), v: Math.random(), speed: 0.02 + Math.random() * 0.05 }))
  const dust = new THREE.BufferGeometry()
  dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(motes * 3), 3))
  rig.add(new THREE.Points(dust, new THREE.PointsMaterial({ color: 0xffe9bd, size: 0.028, transparent: true, opacity: 0.75, depthWrite: false })))
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  function drift(dt) {
    const at = dust.attributes.position
    seeds.forEach((s, i) => {
      s.t = (s.t + s.speed * dt * 3) % 1
      a.lerpVectors(corners[0], corners[1], s.u)
      b.lerpVectors(corners[3], corners[2], s.u)
      a.lerp(b, s.v)
      b.lerpVectors(lens, a, s.t)
      at.setXYZ(i, b.x, b.y, b.z)
    })
    at.needsUpdate = true
  }

  // Loose frames of film float above the floor; each one opens its film.
  const frames = films.slice(1, 6).map((film, i) => {
    const holder = new THREE.Group()
    add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.24, 0.05), solid(0x221e18)), 0, 0, -0.03, holder)
    const material = new THREE.MeshStandardMaterial({ color: 0x3a352e, roughness: 0.6 })
    add(new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.14), material), 0, 0, 0.001, holder)
    stage.poster(film.poster, material)
    const [x, y, z] = [[-4.3, 1.3, -1.6], [-2.6, 2.1, -2.8], [-0.5, 1.7, -3.4], [4.9, -0.7, 0.2], [0.7, -1.25, 1.9]][i]
    holder.position.set(x, y, z)
    holder.userData = { film, y, phase: i * 1.7 }
    rig.add(holder)
    return holder
  })

  let shown = 0
  let wait = 0
  const show = () => { if (films[shown]) stage.poster(films[shown].poster, face) }
  show()

  const pointer = { x: 0, y: 0, drag: null, yaw: 0 }
  const ray = new THREE.Raycaster()
  const pick = (e) => {
    const box = stage.canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera)
    let hit = ray.intersectObjects([...frames, picture], true)[0]?.object
    if (hit === picture) return films[shown]
    while (hit && !hit.userData.film) hit = hit.parent
    return hit?.userData.film
  }
  stage.canvas.addEventListener('pointerdown', (e) => { pointer.drag = { x: e.clientX, yaw: pointer.yaw, moved: false } })
  stage.canvas.addEventListener('pointermove', (e) => {
    const box = stage.canvas.getBoundingClientRect()
    pointer.x = (e.clientX - box.left) / box.width - 0.5
    pointer.y = (e.clientY - box.top) / box.height - 0.5
    if (pointer.drag) {
      const dx = e.clientX - pointer.drag.x
      if (Math.abs(dx) > 5) pointer.drag.moved = true
      pointer.yaw = Math.max(-0.7, Math.min(0.7, pointer.drag.yaw + dx / 300))
    } else stage.canvas.style.cursor = pick(e) ? 'pointer' : 'grab'
    stage.request()
  })
  stage.canvas.addEventListener('pointerup', (e) => {
    const moved = pointer.drag?.moved
    pointer.drag = null
    const film = !moved && pick(e)
    if (film) onFilm(film)
  })
  stage.canvas.addEventListener('pointerleave', () => { pointer.drag = null; pointer.x = pointer.y = 0 })

  let distance = 12
  stage.onSize = (width, height) => { distance = Math.max(12.5, 19 / Math.max(0.7, width / height)) }

  stage.update = (dt, time) => {
    const scroll = Math.min(1, Math.max(0, window.scrollY / 700))
    const yaw = pointer.yaw + pointer.x * 0.18 + scroll * 0.5
    camera.position.set(Math.sin(yaw) * distance, 1.3 - pointer.y + scroll * 2.4, Math.cos(yaw) * distance)
    camera.lookAt(0.2, 0, -0.6)
    if (still.matches) { drift(0); return false }
    reels[0].rotation.z -= dt * 1.5
    reels[1].rotation.z -= dt * 2.1
    frames.forEach((f) => {
      f.position.y = f.userData.y + Math.sin(time * 0.7 + f.userData.phase) * 0.14
      f.rotation.y = Math.sin(time * 0.4 + f.userData.phase) * 0.35
    })
    drift(dt)
    beam.material.opacity = 0.042 + Math.sin(time * 17) * 0.004
    wait += dt
    if (wait > 3.6 && films.length > 1) { wait = 0; shown = (shown + 1) % Math.min(films.length, 8); show() }
    return true
  }
  stage.resize()
  return stage.dispose
}
