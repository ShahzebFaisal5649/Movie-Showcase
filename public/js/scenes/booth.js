// A real 8mm film projector (Poly Haven, CC0) on the booth table. Drag to turn it.
import { createStage } from './stage.js'

export async function mountBooth(host) {
  const stage = await createStage(host, { fov: 24, shadows: true, ratio: 1.75 })
  const { THREE, scene, camera, renderer, still } = stage
  stage.hold = true
  const [{ GLTFLoader }, kit] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('./kit.js')])
  const redraw = () => stage.request()
  kit.environment(stage, 0.9)

  const key = new THREE.DirectionalLight(0xffe4c0, 2.6)
  key.position.set(2.5, 4, 3)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  Object.assign(key.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 })
  key.shadow.bias = -0.0004
  const rim = new THREE.DirectionalLight(0xff8a7a, 1.4)
  rim.position.set(-3, 1.5, -2.5)
  scene.add(key, rim)

  const world = new THREE.Group()
  scene.add(world)
  const top = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.09, 96), kit.wood(redraw, [1.4, 1.4], { color: 0xa77c60 }))
  top.position.y = -0.045
  top.receiveShadow = true
  const edge = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.018, 12, 128), kit.brass())
  edge.rotation.x = Math.PI / 2
  world.add(top, edge)

  // The table stands on a turned column and a weighted foot on the carpet, so nothing hangs in the air.
  const wooden = top.material
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 1.25, 40), wooden)
  column.position.y = -0.71
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.62, 0.09, 64), wooden)
  foot.position.y = -1.37
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), kit.carpet(redraw, [8, 5], { color: 0xb04650 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -1.42
  floor.receiveShadow = true
  const ground = kit.contactShadow(2, 2, 0.8)
  ground.position.y = -1.415
  column.castShadow = foot.castShadow = true
  world.add(column, foot)
  scene.add(floor, ground)

  const backdrop = kit.curtain(16, 7, kit.velvet(redraw, [6, 3], 0x55101a), 22, 0.22)
  backdrop.position.set(0, 1.2, -3.4)
  scene.add(backdrop)

  const gltf = await new GLTFLoader().loadAsync('/assets/projector/projector.gltf')
  const model = gltf.scene
  const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3())
  model.scale.setScalar(2.05 / Math.max(size.x, size.y, size.z))
  const bounds = new THREE.Box3().setFromObject(model)
  const centre = bounds.getCenter(new THREE.Vector3())
  model.position.set(-centre.x, -bounds.min.y, -centre.z)
  model.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
  const shade = kit.contactShadow(1.9, 1.5, 0.55)
  shade.position.y = 0.002
  world.add(model, shade)

  let yaw = 0.7
  let drag = null
  stage.canvas.style.cursor = 'grab'
  stage.canvas.style.touchAction = 'pan-y'
  stage.canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, yaw }; stage.canvas.setPointerCapture(e.pointerId) })
  stage.canvas.addEventListener('pointermove', (e) => { if (drag) { yaw = drag.yaw + (e.clientX - drag.x) / 160; stage.request() } })
  stage.canvas.addEventListener('pointerup', () => { drag = null })
  stage.canvas.addEventListener('pointercancel', () => { drag = null })

  stage.onSize = () => { camera.fov = camera.aspect < 1.25 ? 24 * (1.25 / camera.aspect) : 24 }
  stage.update = (dt) => {
    if (!drag && !still.matches) yaw += dt * 0.22
    world.rotation.y = yaw
    camera.position.set(0, 2.25, 6.7)
    camera.lookAt(0, -0.02, 0)
    return !still.matches
  }
  renderer.shadowMap.needsUpdate = true
  stage.resize()
  kit.settled().then(async () => {
    await renderer.compileAsync(scene, camera).catch(() => {})
    stage.hold = false
    stage.canvas.classList.add('ready')
    renderer.shadowMap.needsUpdate = true
    stage.request()
  })
  return stage.dispose
}
