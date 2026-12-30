// Viewing history as stacks of film cans on a wooden shelf unit, one stack per decade. Drag to turn; hover to read a stack.
import { createStage } from './stage.js'

const PITCH = 1.56 // shelf space per stack
const TIER = 2.15 // height of one shelf
const STEP = 0.23 // height of one can

export async function mountShelf(host, decades) {
  const readout = document.createElement('p')
  readout.className = 'readout'
  const stage = await createStage(host, { fov: 30, shadows: true, height: () => host.clientHeight - 40 })
  const { THREE, scene, camera, renderer, still } = stage
  stage.hold = true
  const kit = await import('./kit.js')
  const redraw = () => stage.request()
  kit.environment(stage, 0.9)
  host.append(readout)
  const total = decades.reduce((n, [, c]) => n + c, 0)
  const say = (i) => { readout.textContent = i == null ? `${total} film${total === 1 ? '' : 's'} across ${decades.length} decade${decades.length === 1 ? '' : 's'}` : `${decades[i][0]}s: ${decades[i][1]} film${decades[i][1] === 1 ? '' : 's'}` }
  say(null)

  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x1c0b0d, 0.8))
  const lamp = new THREE.DirectionalLight(0xffe4b8, 2.2)
  lamp.position.set(3, 7, 9)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.bias = -0.0005
  Object.assign(lamp.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 })
  const rim = new THREE.DirectionalLight(0xff9a8a, 0.8)
  rim.position.set(-7, 3, 2)
  scene.add(lamp, rim)

  const world = new THREE.Group()
  scene.add(world)

  const can = new THREE.CylinderGeometry(0.66, 0.66, 0.2, 48)
  const rimShape = new THREE.TorusGeometry(0.645, 0.026, 10, 64).rotateX(Math.PI / 2)
  const ridgeShape = new THREE.TorusGeometry(0.46, 0.014, 8, 64).rotateX(Math.PI / 2)
  const hub = new THREE.CylinderGeometry(0.19, 0.19, 0.035, 32)
  const paperShape = new THREE.PlaneGeometry(0.52, 0.17).rotateX(-Math.PI / 2)
  // The strip of camera tape on the side of a can.
  const tapeShape = new THREE.CylinderGeometry(0.663, 0.663, 0.085, 24, 1, true, -0.42, 0.84)
  const tin = new THREE.MeshStandardMaterial({ color: 0xc6cbd0, metalness: 1, roughness: 0.38 })
  const tinWorn = new THREE.MeshStandardMaterial({ color: 0xa9adb0, metalness: 1, roughness: 0.5 })
  const red = new THREE.MeshStandardMaterial({ color: 0x7a1020, roughness: 0.45, metalness: 0.2 })
  const cream = new THREE.MeshStandardMaterial({ color: 0xf1e2bd, roughness: 0.9 })
  const board = kit.wood(redraw, [3, 0.6], { color: 0xc09070 })
  const panelWood = kit.wood(redraw, [3, 1.2], { color: 0x5a372c })

  const tallest = Math.max(...decades.map(([, c]) => c))
  let cans = []
  let columns = 0
  let span = 1
  let tall = 1

  const slab = (w, h, d, material, x, y, z) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = true
    world.add(mesh)
  }

  function label(text, x, y) {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 80
    const g = c.getContext('2d')
    g.fillStyle = '#fff4d6'
    g.fillRect(0, 0, 256, 80)
    g.fillStyle = '#160a0c'
    g.font = '600 46px "Instrument Sans", sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 128, 43)
    const texture = new THREE.CanvasTexture(c)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }))
    tag.position.set(x, y, 1.012)
    world.add(tag)
  }

  // A wide screen gets two shelves, a phone three or more, so the cans stay large.
  function build(cols) {
    for (const node of [...world.children]) { world.remove(node); if (node.geometry && ![can, rimShape, ridgeShape, hub, paperShape, tapeShape].includes(node.geometry)) node.geometry.dispose(); node.material?.map && node.material.isMeshBasicMaterial && node.material.map.dispose() }
    cans = []
    columns = cols
    const rows = Math.ceil(decades.length / cols)
    span = cols * PITCH + 0.5
    tall = rows * TIER + 0.3
    const base = -tall / 2
    slab(span, tall, 0.12, panelWood, 0, 0, -0.95)
    for (const side of [-1, 1]) slab(0.16, tall + 0.1, 2, board, side * (span / 2 + 0.06), 0, 0)
    for (let r = 0; r <= rows; r++) slab(span + 0.28, 0.3, 2, board, 0, base + r * TIER + 0.02, 0)
    decades.forEach(([decade, count], i) => {
      const row = rows - 1 - Math.floor(i / cols)
      const inRow = Math.min(cols, decades.length - Math.floor(i / cols) * cols)
      const x = ((i % cols) - (inRow - 1) / 2) * PITCH
      const floor = base + row * TIER + 0.17
      const shown = Math.max(1, Math.round((count / tallest) * Math.min(tallest, 7)))
      for (let n = 0; n < shown; n++) {
        const top = n === shown - 1
        const mesh = new THREE.Mesh(can, (i + n) % 3 ? tin : tinWorn)
        mesh.castShadow = mesh.receiveShadow = true
        mesh.userData = { i, y: floor + 0.1 + n * STEP, delay: i * 0.07 + n * 0.05 }
        for (const y of [-0.085, 0.085]) { const edge = new THREE.Mesh(rimShape, mesh.material); edge.position.y = y; mesh.add(edge) }
        const tape = new THREE.Mesh(tapeShape, cream)
        tape.rotation.y = Math.sin(n * 5.1 + i * 2.3) * 0.35
        mesh.add(tape)
        if (top) {
          const ridge = new THREE.Mesh(ridgeShape, mesh.material)
          ridge.position.y = 0.102
          const cap = new THREE.Mesh(hub, red)
          cap.position.y = 0.112
          const paper = new THREE.Mesh(paperShape, cream)
          paper.position.set(0, 0.104, 0.33)
          mesh.add(ridge, cap, paper)
        }
        mesh.position.set(x + Math.sin(n * 2.3 + i) * 0.04, mesh.userData.y, Math.cos(n * 1.7) * 0.05)
        world.add(mesh)
        cans.push(mesh)
      }
      label(`${decade}s`, x, floor - 0.15)
    })
  }

  let yaw = -0.16
  let drag = null
  let hovered = null
  let born = null
  const ray = new THREE.Raycaster()
  stage.canvas.style.cursor = 'grab'
  stage.canvas.style.touchAction = 'pan-y'
  stage.canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw } })
  addEventListener('pointerup', release)
  function release() { drag = null }
  stage.canvas.addEventListener('pointermove', (e) => {
    if (drag) yaw = Math.max(-0.5, Math.min(0.5, drag.yaw + (e.clientX - drag.x) / 300))
    const box = stage.canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera)
    const hit = ray.intersectObjects(cans, false)[0]?.object.userData.i
    if (hit !== hovered) { hovered = hit; say(hit ?? null) }
    stage.request()
  })

  let distance = 12
  stage.onSize = (w, h) => {
    const aspect = w / h
    const cols = Math.min(decades.length, aspect > 1.4 ? Math.max(3, Math.ceil(decades.length / 2)) : 3)
    if (cols !== columns) build(cols)
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
    distance = Math.max((tall / 2 + 0.35) / half, (span / 2 + 0.55) / (half * aspect)) + 0.7
    renderer.shadowMap.needsUpdate = true
  }
  stage.update = (dt, time) => {
    born ??= time
    const age = still.matches ? 99 : time - born
    let busy = false
    for (const mesh of cans) {
      const t = Math.max(0, Math.min(1, (age - mesh.userData.delay) / 0.45))
      if (t < 1) busy = true
      mesh.visible = t > 0
      const goal = mesh.userData.y + (mesh.userData.i === hovered ? 0.1 : 0)
      const settled = goal + (1 - t) ** 3 * 0.5
      mesh.position.y += t < 1 ? settled - mesh.position.y : (goal - mesh.position.y) * 0.25
      if (Math.abs(goal - mesh.position.y) > 0.002) busy = true
    }
    world.rotation.y += (yaw - world.rotation.y) * 0.15
    if (Math.abs(yaw - world.rotation.y) > 0.002) busy = true
    camera.position.set(0, distance * 0.24, distance)
    camera.lookAt(0, -0.1, 0)
    return busy
  }
  stage.resize()
  kit.settled().then(async () => {
    await renderer.compileAsync(scene, camera).catch(() => {})
    born = null
    stage.hold = false
    stage.canvas.classList.add('ready')
    stage.request()
  })
  return () => { removeEventListener('pointerup', release); readout.remove(); stage.dispose() }
}
