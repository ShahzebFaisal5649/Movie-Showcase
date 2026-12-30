// The auditorium: velvet seats on a raked floor, a curtained screen and the light the picture throws back.
// Used on the home page and as the seat picker of a film night.
import { createStage } from './stage.js'

export const ROW_NAMES = 'ABCDEFGH'
const PITCH = 0.68
const DEPTH = 1.08
const RISE = 0.27
const AISLE = 0.62

export async function mountHall(host, { rows = 5, cols = 10, films = [], title = '', onSeat, onScreen, height } = {}) {
  const stage = await createStage(host, { fov: 40, shadows: true, ratio: 1.5, height })
  const { THREE, scene, camera, renderer, still } = stage
  stage.hold = true
  const [{ RoundedBoxGeometry }, { mergeGeometries }, { RectAreaLightUniformsLib }, kit] = await Promise.all([
    import('three/addons/geometries/RoundedBoxGeometry.js'), import('three/addons/utils/BufferGeometryUtils.js'),
    import('three/addons/lights/RectAreaLightUniformsLib.js'), import('./kit.js')])
  RectAreaLightUniformsLib.init()
  const redraw = () => { renderer.shadowMap.needsUpdate = true; stage.request() }
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  renderer.setClearColor(0x0c0506, 1)
  scene.fog = new THREE.Fog(0x0c0506, 14, 30)
  kit.environment(stage, 0.28)

  const half = (cols * PITCH + AISLE) / 2
  const wall = half + 1.15
  const front = -3.6
  const back = rows * DEPTH + 2
  const add = (mesh, x, y, z, parent = scene) => { mesh.position.set(x, y, z); parent.add(mesh); return mesh }
  const carpet = kit.carpet(redraw, [6, 1])
  const timber = kit.wood(redraw, [3, 1], { color: 0x8a6a55 })

  // Raked floor: one carpeted step for each row, with small aisle lamps on the risers.
  const lamp = new THREE.MeshBasicMaterial({ color: 0xffd9a0, toneMapped: false })
  for (let r = -1; r <= rows; r++) {
    const y = Math.max(0, r) * RISE
    const step = add(new THREE.Mesh(new THREE.BoxGeometry(wall * 2, y + 0.3, DEPTH), carpet), 0, (y + 0.3) / 2 - 0.3, r * DEPTH)
    step.receiveShadow = true
    if (r >= 0 && r < rows) for (const x of [-AISLE / 2 + 0.04, AISLE / 2 - 0.04]) add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.025, 0.02), lamp), x, y - 0.09, r * DEPTH - DEPTH / 2 - 0.012)
  }
  const forecourt = add(new THREE.Mesh(new THREE.PlaneGeometry(wall * 2, 3.4), carpet), 0, 0, front + 1.3)
  forecourt.rotation.x = -Math.PI / 2
  forecourt.receiveShadow = true

  // Walls: wood below, stretched velvet above, brass wall lamps.
  const drape = kit.velvet(redraw, [3, 3], 0x3d0911)
  const panel = kit.wood(redraw, [8, 1], { color: 0x8f5540, roughness: 0.6 })
  const metal = kit.brass()
  const shade = new THREE.MeshBasicMaterial({ color: 0xf2c583, side: THREE.DoubleSide, toneMapped: false })
  const glow = document.createElement('canvas')
  glow.width = glow.height = 128
  const ink = glow.getContext('2d')
  ink.shadowColor = '#ffb46a'
  ink.shadowBlur = 34
  ink.shadowOffsetX = 200
  ink.beginPath()
  ink.ellipse(64 - 200, 64, 14, 34, 0, 0, Math.PI * 2)
  ink.fill()
  const poolShape = new THREE.PlaneGeometry(0.9, 1.1)
  const poolLight = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glow), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  for (const side of [-1, 1]) {
    const length = back - front + 3
    const cloth = kit.curtain(length, 4.6, drape, 22, 0.05)
    cloth.rotation.y = -side * Math.PI / 2
    add(cloth, side * wall, 3.5, (front + back) / 2)
    const dado = add(new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.2 + rows * RISE, length), panel), side * (wall - 0.1), (1.2 + rows * RISE) / 2, (front + back) / 2)
    dado.receiveShadow = true
    add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, length), metal), side * (wall - 0.11), 1.22 + rows * RISE, (front + back) / 2)
    for (let z = 0.2; z < back - 1; z += 2.4) {
      const y = 2.25 + Math.max(0, z / DEPTH) * RISE
      // A shaded wall light: brass plate and arm, a lit linen shade and the pool of light it throws on the wall.
      const plate = add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 24), metal), side * (wall - 0.15), y - 0.05, z)
      plate.rotation.z = Math.PI / 2
      add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.018, 0.018), metal), side * (wall - 0.22), y - 0.05, z)
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.095, 0.15, 24, 1, true), shade), side * (wall - 0.29), y + 0.04, z)
      const pool = add(new THREE.Mesh(poolShape, poolLight), side * (wall - 0.135), y + 0.06, z)
      pool.rotation.y = -side * Math.PI / 2
    }
    // One soft light a side stands for the row of lamps: each extra light makes the shaders slower to build.
    add(new THREE.PointLight(0xffb46a, 5.5, 7, 1.6), side * (wall - 0.45), 2.6 + rows * RISE * 0.5, rows * 0.5)
  }

  // Stage, screen, curtains and pelmet.
  const screenW = Math.min(wall * 2 - 2.1, 7.4)
  const screenH = screenW / 2.2
  const screenY = 1.0 + screenH / 2
  const apron = add(new THREE.Mesh(new THREE.BoxGeometry(wall * 2, 0.55, 1.2), timber), 0, 0.27, front - 0.35)
  apron.receiveShadow = apron.castShadow = true
  add(new THREE.Mesh(new THREE.BoxGeometry(wall * 2, 0.035, 0.05), metal), 0, 0.56, front + 0.26)
  add(new THREE.Mesh(new THREE.PlaneGeometry(wall * 2, 6), new THREE.MeshStandardMaterial({ color: 0x0a0405, roughness: 1 })), 0, 3, front - 1.05)

  const canvas = document.createElement('canvas')
  canvas.width = 1408
  canvas.height = 640
  const screenMap = new THREE.CanvasTexture(canvas)
  screenMap.colorSpace = THREE.SRGBColorSpace
  screenMap.anisotropy = 4
  const screen = add(new THREE.Mesh(new THREE.PlaneGeometry(screenW, screenH), new THREE.MeshBasicMaterial({ map: screenMap, toneMapped: false })), 0, screenY, front - 0.8)
  const spill = new THREE.RectAreaLight(0xffe9d2, 3.2, screenW, screenH)
  spill.position.set(0, screenY, front - 0.7)
  spill.rotation.y = Math.PI
  scene.add(spill)

  const red = kit.velvet(redraw, [2, 3], 0x86101f)
  const curtainW = (wall * 2 - screenW) / 2 + 0.25
  const closedW = screenW / 2 + curtainW
  const curtains = [-1, 1].map((side) => {
    const holder = new THREE.Group()
    add(holder, side * wall, 0, front - 0.45)
    const cloth = kit.curtain(closedW, screenH + 1.5, red, 13, 0.13)
    add(cloth, -side * closedW / 2, 0.55 + (screenH + 1.5) / 2, 0, holder)
    cloth.castShadow = true
    return holder
  })
  const openAt = curtainW / closedW
  const pelmet = kit.curtain(wall * 2, 1.15, red, 26, 0.09)
  add(pelmet, 0, screenY + screenH / 2 + 0.66, front - 0.18)
  const rim = pelmet.geometry.attributes.position
  for (let i = 0; i < rim.count; i++) if (rim.getY(i) < -0.55) rim.setY(i, rim.getY(i) + Math.abs(Math.sin((rim.getX(i) / (wall * 2)) * Math.PI * 9)) * 0.24)
  pelmet.geometry.computeVertexNormals()

  // Seats: one merged shape per material, drawn once each with instancing.
  const box = (w, h, d, x, y, z, radius = 0, tilt = 0) => {
    const g = radius ? new RoundedBoxGeometry(w, h, d, 3, radius) : new THREE.BoxGeometry(w, h, d).toNonIndexed()
    g.rotateX(tilt)
    g.translate(x, y, z)
    return g.index ? g.toNonIndexed() : g
  }
  const fabricShape = mergeGeometries([
    box(0.5, 0.15, 0.5, 0, 0.46, -0.04, 0.07),
    box(0.54, 0.66, 0.15, 0, 0.83, 0.25, 0.075, 0.13),
    box(0.45, 0.19, 0.17, 0, 1.15, 0.29, 0.08, 0.13),
  ])
  const woodShape = mergeGeometries([-0.31, 0.31].map((x) => box(0.085, 0.055, 0.52, x, 0.69, 0.02, 0.022)))
  const ironShape = mergeGeometries([
    ...[-0.31, 0.31].map((x) => box(0.055, 0.62, 0.34, x, 0.35, 0.06, 0.02)),
    box(0.5, 0.1, 0.42, 0, 0.36, 0, 0.03),
  ])
  const places = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = (c - (cols - 1) / 2) * PITCH + (c < cols / 2 ? -AISLE / 2 : AISLE / 2)
      places.push({ id: `${ROW_NAMES[r]}${c + 1}`, r, x, y: r * RISE, z: r * DEPTH })
    }
  }
  const cloth = kit.velvet(redraw, [1.5, 1.5], 0xffffff)
  const instanced = (shape, material) => {
    const mesh = new THREE.InstancedMesh(shape, material, places.length)
    const m = new THREE.Matrix4()
    places.forEach((p, i) => mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y, p.z)))
    mesh.castShadow = mesh.receiveShadow = true
    scene.add(mesh)
    return mesh
  }
  const seats = instanced(fabricShape, cloth)
  instanced(woodShape, kit.wood(redraw, [1, 1], { color: 0xb48a6a, roughness: 0.55 }))
  instanced(ironShape, new THREE.MeshStandardMaterial({ color: 0x17100f, roughness: 0.45, metalness: 0.7 }))
  const plate = instanced(new THREE.BoxGeometry(0.11, 0.05, 0.012).translate(0, 1.13, 0.392), metal)
  plate.castShadow = false

  const RED = new THREE.Color(0x86101f)
  const MINE = new THREE.Color(0xffe9bd)
  const TAKEN = new THREE.Color(0x2b1d20)
  places.forEach((_, i) => seats.setColorAt(i, RED))

  // Ceiling light that grounds the seats, a little fill and the projector's haze.
  scene.add(new THREE.HemisphereLight(0xffe2c4, 0x1a0608, 0.5))
  const house = new THREE.SpotLight(0xffdcb4, 75, 24, 0.95, 0.85, 1.6)
  house.position.set(1.6, 7, rows * 0.55)
  house.target.position.set(0, 0, rows * 0.35)
  house.castShadow = true
  house.shadow.mapSize.set(1024, 1024)
  house.shadow.bias = -0.0004
  scene.add(house, house.target)

  const booth = new THREE.Vector3(0, rows * RISE + 3.55, back + 0.8)
  const corner = [[-0.5, 0.5], [0.5, 0.5], [0.5, -0.5], [-0.5, -0.5]].map(([x, y]) => new THREE.Vector3(x * screenW, screenY + y * screenH, front - 0.75))
  const beam = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints(corner.flatMap((c, i) => [booth, c, corner[(i + 1) % 4]])),
    new THREE.MeshBasicMaterial({ color: 0xffe2b8, transparent: true, opacity: 0.012, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(beam)
  const motes = 220
  const seeds = Array.from({ length: motes }, () => ({ t: 0.15 + Math.random() * 0.8, u: Math.random(), v: Math.random(), speed: 0.004 + Math.random() * 0.012 }))
  const dust = new THREE.BufferGeometry()
  dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(motes * 3), 3))
  const points = new THREE.Points(dust, new THREE.PointsMaterial({ color: 0xfff0d4, size: 0.011, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending }))
  points.frustumCulled = false
  scene.add(points)
  const a = new THREE.Vector3(), b = new THREE.Vector3()
  const drift = (dt) => {
    const at = dust.attributes.position
    seeds.forEach((s, i) => {
      s.t = 0.15 + ((s.t - 0.15 + s.speed * dt * 3) % 0.8)
      a.lerpVectors(corner[0], corner[1], s.u)
      b.lerpVectors(corner[3], corner[2], s.u)
      a.lerp(b, s.v)
      b.lerpVectors(booth, a, s.t)
      at.setXYZ(i, b.x, b.y, b.z)
    })
    at.needsUpdate = true
  }

  /* What is on the screen: the poster beside its title, over a dimmed, blurred copy of itself. */
  const images = new Map()
  const load = (url) => {
    if (!images.has(url)) {
      images.set(url, new Promise((done) => {
        const img = new Image()
        img.crossOrigin = 'anonymous'
        img.onload = () => done(img)
        img.onerror = () => done(null)
        img.src = `${url}?screen`
      }))
    }
    return images.get(url)
  }
  const wrap = (g, text, width, size) => {
    g.font = `500 ${size}px "Bodoni Moda", Georgia, serif`
    const lines = ['']
    for (const word of text.split(' ')) {
      const next = lines.at(-1) ? `${lines.at(-1)} ${word}` : word
      if (g.measureText(next).width > width && lines.at(-1)) lines.push(word)
      else lines[lines.length - 1] = next
    }
    return lines
  }
  let showing = null
  let shownOnce = false
  // The title goes up at once; the poster joins it when it has arrived, so the screen is never blank.
  async function show(film, heading = title) {
    showing = film || null
    if (!shownOnce) paint(film, null, heading)
    const img = film?.poster ? await load(film.poster) : null
    if (showing === (film || null)) paint(film, img, heading)
  }
  function paint(film, img, heading) {
    shownOnce ||= !!img
    const g = canvas.getContext('2d')
    const W = canvas.width, H = canvas.height
    g.fillStyle = '#241012'
    g.fillRect(0, 0, W, H)
    if (img) {
      g.filter = 'blur(38px) brightness(.55)'
      g.drawImage(img, -80, -(W * 1.5 - H) / 2.6, W + 160, (W + 160) * 1.5)
      g.filter = 'none'
      g.drawImage(img, 110, 45, (H - 90) / 1.5, H - 90)
    }
    const left = img ? 110 + (H - 90) / 1.5 + 70 : 110
    const width = W - left - 90
    g.fillStyle = '#fff4d6'
    g.textAlign = 'left'
    g.font = '400 40px "Bebas Neue", Impact, sans-serif'
    g.fillText((heading || 'Now showing').toUpperCase(), left, 170)
    let size = 100
    let lines = wrap(g, film?.title || 'Your next film night', width, size)
    while (lines.length > 3 && size > 56) lines = wrap(g, film?.title || '', width, (size -= 8))
    lines.slice(0, 3).forEach((line, i) => g.fillText(line, left, 280 + i * size * 1.08))
    g.font = '500 32px "Instrument Sans", system-ui, sans-serif'
    g.fillStyle = '#e8d3b4'
    if (film) g.fillText([film.year, film.director].filter(Boolean).join('  ·  '), left, 300 + Math.min(lines.length, 3) * size * 1.08)
    // Light spilling off the screen takes the colour of the picture.
    const sample = document.createElement('canvas')
    sample.width = sample.height = 1
    const s = sample.getContext('2d')
    s.drawImage(canvas, 0, 0, 1, 1)
    const [r, gr, bl] = s.getImageData(0, 0, 1, 1).data
    spill.color.setRGB(r / 255, gr / 255, bl / 255, THREE.SRGBColorSpace).offsetHSL(0, -0.1, 0.35)
    screenMap.needsUpdate = true
    stage.request()
  }
  let index = 0
  show(films[0])
  document.fonts?.ready.then(() => show(showing))

  /* A taken seat has a reserved card with the guest's initials clipped to its back. */
  const cards = new THREE.Group()
  scene.add(cards)
  const cardShape = new THREE.PlaneGeometry(0.34, 0.23)
  function setSeats(taken = [], chosen = null) {
    for (const t of [...cards.children]) { t.material.map.dispose(); t.material.dispose(); cards.remove(t) }
    const by = new Map(taken.map((t) => [t.seat, t.name]))
    places.forEach((p, i) => {
      const name = by.get(p.id)
      seats.setColorAt(i, p.id === chosen ? MINE : name ? TAKEN : RED)
      if (!name && p.id !== chosen) return
      const c = document.createElement('canvas')
      c.width = 136
      c.height = 92
      const g = c.getContext('2d')
      g.fillStyle = p.id === chosen ? '#7a1020' : '#fff4d6'
      g.fillRect(0, 0, 136, 92)
      g.fillStyle = p.id === chosen ? '#fff4d6' : '#160a0c'
      g.font = '600 46px "Instrument Sans", system-ui, sans-serif'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(p.id === chosen ? p.id : name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase(), 68, 49)
      const map = new THREE.CanvasTexture(c)
      map.colorSpace = THREE.SRGBColorSpace
      map.anisotropy = 4
      const card = new THREE.Mesh(cardShape, new THREE.MeshBasicMaterial({ map, color: 0xd8d0c8 }))
      card.position.set(p.x, p.y + 0.92, p.z + 0.372)
      card.rotation.x = 0.13
      cards.add(card)
    })
    seats.instanceColor.needsUpdate = true
    stage.request()
  }
  setSeats()

  /* Camera: from behind the last row, framed to keep the whole screen in view at any width. */
  const eye = new THREE.Vector3(), look = new THREE.Vector3()
  const pointer = { x: 0, y: 0 }
  const distance = back - front + 0.4
  stage.onSize = () => {
    const needed = 2 * Math.atan((screenW / 2 + 0.55) / distance / camera.aspect)
    camera.fov = Math.max(onSeat ? 41 : 33, Math.min(64, THREE.MathUtils.radToDeg(needed)))
  }
  const ray = new THREE.Raycaster()
  const hit = (e) => {
    const b2 = stage.canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - b2.left) / b2.width) * 2 - 1, -((e.clientY - b2.top) / b2.height) * 2 + 1), camera)
    if (onSeat) {
      const seat = ray.intersectObject(seats, false)[0]
      if (seat) return { seat: places[seat.instanceId] }
    }
    return ray.intersectObject(screen, false).length ? { screen: true } : null
  }
  stage.canvas.addEventListener('pointermove', (e) => {
    const b2 = stage.canvas.getBoundingClientRect()
    pointer.x = (e.clientX - b2.left) / b2.width - 0.5
    pointer.y = (e.clientY - b2.top) / b2.height - 0.5
    const found = hit(e)
    stage.canvas.style.cursor = found?.seat || (found && onScreen) ? 'pointer' : 'default'
    stage.request()
  })
  stage.canvas.addEventListener('pointerleave', () => { pointer.x = pointer.y = 0 })
  stage.canvas.addEventListener('click', (e) => {
    const found = hit(e)
    if (found?.seat) onSeat(found.seat.id)
    else if (found?.screen) onScreen?.(showing)
  })

  let opened = 0
  let ready = false
  let wait = 0
  let swayX = 0, swayY = 0
  stage.update = (dt, time) => {
    const moving = !still.matches
    opened = !moving ? 1 : ready ? Math.min(1, opened + dt / 2.6) : 0
    const eased = 1 - (1 - opened) ** 3
    for (const c of curtains) c.scale.x = 1 - (1 - openAt) * eased
    swayX += ((moving ? pointer.x : 0) - swayX) * Math.min(1, dt * 3)
    swayY += ((moving ? pointer.y : 0) - swayY) * Math.min(1, dt * 3)
    const scroll = !onSeat && moving ? Math.min(1, Math.max(0, window.scrollY / 640)) : 0
    const top = rows * RISE
    eye.set(swayX * 1.5 + (moving && !onSeat ? Math.sin(time * 0.12) * 0.35 : 0), top + (onSeat ? 3.5 : 2.3) - swayY * 0.45 + scroll * 0.6, back + 0.4 - scroll * 3.2)
    look.set(0, screenY - (onSeat ? 1.25 : 0.45), front)
    camera.position.copy(eye)
    camera.lookAt(look)
    drift(moving ? dt : 0)
    if (moving && films.length > 1) {
      wait += dt
      if (wait > 5) { wait = 0; index = (index + 1) % films.length; show(films[index]) }
    }
    return moving
  }
  stage.resize()
  // The picture underneath is a still of this room; the live one fades over it once it is complete.
  kit.settled().then(async () => {
    await renderer.compileAsync(scene, camera).catch(() => {})
    ready = true
    stage.hold = false
    stage.canvas.classList.add('ready')
    redraw()
  })
  return { dispose: stage.dispose, setSeats, show }
}
