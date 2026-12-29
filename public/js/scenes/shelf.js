// Viewing history as stacks of film cans, one stack per decade. Drag to turn; hover to read a stack.
import { createStage } from './stage.js'

export async function mountShelf(host, decades) {
  const stage = await createStage(host, { fov: 34, shadows: true, height: (w) => Math.round(Math.max(280, Math.min(400, w * 0.45))) })
  const { THREE, scene, camera, still } = stage
  const kit = await import('./kit.js')
  kit.environment(stage, 0.8)
  const readout = document.createElement('p')
  readout.className = 'readout'
  host.append(readout)
  const total = decades.reduce((n, [, c]) => n + c, 0)
  const say = (i) => { readout.textContent = i == null ? `${total} film${total === 1 ? '' : 's'} across ${decades.length} decade${decades.length === 1 ? '' : 's'}` : `${decades[i][0]}s: ${decades[i][1]} film${decades[i][1] === 1 ? '' : 's'}` }
  say(null)

  scene.add(new THREE.HemisphereLight(0xfff2dc, 0x17120b, 1.1))
  const fill = new THREE.DirectionalLight(0xbcd0ff, 1.2)
  fill.position.set(-6, 4, 3)
  scene.add(fill)
  const sun = new THREE.DirectionalLight(0xffe4b8, 2.4)
  sun.position.set(5, 9, 6)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10 })
  scene.add(sun)

  const world = new THREE.Group()
  scene.add(world)
  const width = decades.length * 1.7
  const board = new THREE.Mesh(new THREE.BoxGeometry(width + 0.8, 0.2, 2.4), kit.wood(() => stage.request(), [Math.max(1, decades.length / 2), 1], { color: 0xb08666 }))
  board.position.y = -0.1
  board.receiveShadow = true
  world.add(board)

  const tallest = Math.max(...decades.map(([, c]) => c))
  const can = new THREE.CylinderGeometry(0.66, 0.66, 0.2, 40)
  const lid = new THREE.CylinderGeometry(0.2, 0.2, 0.22, 24)
  // The pressed rims of a tin film can, and the paper label on its lid.
  const rimShape = new THREE.TorusGeometry(0.64, 0.028, 10, 64).rotateX(Math.PI / 2)
  const ridgeShape = new THREE.TorusGeometry(0.46, 0.012, 8, 64).rotateX(Math.PI / 2)
  const paperShape = new THREE.PlaneGeometry(0.5, 0.17).rotateX(-Math.PI / 2)
  const cans = []
  decades.forEach(([decade, count], i) => {
    const x = (i - (decades.length - 1) / 2) * 1.7
    // Tall libraries are scaled so the highest stack stays in view.
    const shown = Math.max(1, Math.round((count / tallest) * Math.min(tallest, 12)))
    for (let n = 0; n < shown; n++) {
      const metal = new THREE.MeshStandardMaterial({ color: n === shown - 1 ? 0xf2f2f2 : 0xc9ced4, metalness: 1, roughness: 0.34, envMapIntensity: 1.2 })
      const mesh = new THREE.Mesh(can, metal)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.userData = { i, y: 0.11 + n * 0.23, delay: i * 0.12 + n * 0.07 }
      const cap = new THREE.Mesh(lid, new THREE.MeshStandardMaterial({ color: 0x1f1b15, roughness: 0.5 }))
      mesh.add(cap)
      for (const y of [-0.085, 0.085]) { const edge = new THREE.Mesh(rimShape, metal); edge.position.y = y; mesh.add(edge) }
      if (n === shown - 1) {
        const ridge = new THREE.Mesh(ridgeShape, metal)
        ridge.position.y = 0.102
        const paper = new THREE.Mesh(paperShape, new THREE.MeshStandardMaterial({ color: 0xfff0cc, roughness: 0.9 }))
        paper.position.set(0, 0.113, 0.34)
        cap.material.color.set(0x7a1020)
        mesh.add(ridge, paper)
      }
      mesh.position.set(x + Math.sin(n * 2.3 + i) * 0.045, mesh.userData.y, Math.cos(n * 1.7) * 0.045)
      world.add(mesh)
      cans.push(mesh)
    }
    const label = document.createElement('canvas')
    label.width = 256
    label.height = 96
    const g = label.getContext('2d')
    g.fillStyle = '#fff4d6'
    g.fillRect(0, 0, 256, 96)
    g.fillStyle = '#160a0c'
    g.font = '600 54px Instrument Sans, sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(`${decade}s`, 128, 50)
    const texture = new THREE.CanvasTexture(label)
    texture.colorSpace = THREE.SRGBColorSpace
    const tag = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.39), new THREE.MeshBasicMaterial({ map: texture }))
    tag.position.set(x, -0.1, 1.22)
    world.add(tag)
  })

  let yaw = -0.25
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
    if (drag) yaw = Math.max(-0.9, Math.min(0.9, drag.yaw + (e.clientX - drag.x) / 250))
    const box = stage.canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera)
    const hit = ray.intersectObjects(cans, false)[0]?.object.userData.i
    if (hit !== hovered) { hovered = hit; say(hit ?? null) }
    stage.request()
  })

  let distance = 10
  stage.onSize = (w, h) => { distance = Math.max(7, ((width + 1.2) * 1.52) / Math.max(0.8, w / h)) }
  stage.update = (dt, time) => {
    born ??= time
    const age = still.matches ? 99 : time - born
    let busy = false
    for (const mesh of cans) {
      const t = Math.max(0, Math.min(1, (age - mesh.userData.delay) / 0.5))
      if (t < 1) busy = true
      mesh.visible = t > 0
      const lift = mesh.userData.i === hovered ? 0.12 : 0
      mesh.position.y = mesh.userData.y + (1 - t) ** 2 * 3 + lift
    }
    world.rotation.y += (yaw - world.rotation.y) * 0.15
    if (Math.abs(yaw - world.rotation.y) > 0.002) busy = true
    camera.position.set(0, distance * 0.5, distance)
    camera.lookAt(0, 0.8, 0)
    return busy
  }
  stage.resize()
  return () => { removeEventListener('pointerup', release); stage.dispose() }
}
