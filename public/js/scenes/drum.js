// "Tonight": posters on a turning drum that spins and settles on the pick.
import { createStage } from './stage.js'

export async function mountDrum(host) {
  const stage = await createStage(host, { fov: 36, })
  const { THREE, scene, camera, renderer, still } = stage
  stage.hold = true
  const kit = await import('./kit.js')
  const redraw = () => stage.request()
  kit.environment(stage, 0.5)
  // A velvet backdrop and a lacquered turntable, so the cards stand in a room rather than in a void.
  const backdrop = kit.curtain(70, 16, kit.velvet(redraw, [14, 5], 0x55101a), 40, 0.35)
  backdrop.position.set(0, 2, -14)
  scene.add(backdrop)
  const base = new THREE.Group()
  scene.add(base)
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.3, 0.22, 96), kit.wood(redraw, [3, 3], { color: 0x9a6f55, roughness: 0.45 }))
  disc.position.y = -1.61
  base.add(disc)
  // The turntable stands on a carpeted stage floor with its own contact shadow.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(70, 30), kit.carpet(redraw, [28, 12], { color: 0xd0606a }))
  floor.rotation.x = -Math.PI / 2
  floor.position.set(0, -1.73, 1)
  scene.add(floor)
  const shade = kit.contactShadow(3.5, 3.5, 0.75)
  shade.position.y = -1.725
  base.add(shade)
  const wash = new THREE.PointLight(0xffd9b0, 30, 14, 1.8)
  wash.position.set(0, 2.5, 3.5)
  scene.add(wash, new THREE.AmbientLight(0xffffff, 0.7))
  const spot = new THREE.SpotLight(0xfff0d4, 90, 30, 0.55, 0.5)
  spot.position.set(0, 4, 11)
  scene.add(spot)
  const drum = new THREE.Group()
  scene.add(drum)
  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.28, 0.012, 10, 128), kit.brass())
  trim.rotation.x = Math.PI / 2
  trim.position.y = -1.52
  base.add(trim)

  let angle = 0
  let spin = null
  let count = 0
  let radius = 3
  let held = 0

  function setFilms(films) {
    for (const node of [...drum.children]) { stage.release(node); drum.remove(node) }
    count = films.length
    radius = Math.max(2.4, (count * 2.15) / (Math.PI * 2))
    films.forEach((film, i) => {
      const a = (i / count) * Math.PI * 2
      const material = new THREE.MeshStandardMaterial({ color: 0x3a352e, roughness: 0.7 })
      const card = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), material)
      card.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius)
      card.userData.angle = a
      // Each poster is mounted on a slim lacquered board, so the far side shows a plain back.
      const back = new THREE.Mesh(new THREE.BoxGeometry(2.07, 3.07, 0.07), new THREE.MeshStandardMaterial({ color: 0x1c0d0f, roughness: 0.35, metalness: 0.3 }))
      back.position.z = -0.04
      card.add(back)
      drum.add(card)
      stage.poster(film, material)
    })
    base.scale.set(radius, 1, radius)
    angle = 0
    held = 0
    spin = null
    stage.request()
  }

  stage.update = (dt, time) => {
    let busy = false
    if (spin) {
      spin.start ??= time
      const t = still.matches ? 1 : Math.min(1, (time - spin.start) / spin.seconds)
      angle = spin.from + (spin.to - spin.from) * (1 - (1 - t) ** 4)
      busy = t < 1
      if (!busy) { const done = spin.done; spin = null; done() }
    } else if (!still.matches && count && time < held) {
      busy = true
    } else if (!still.matches && count) {
      angle += dt * 0.12
      busy = true
    }
    drum.rotation.y = angle
    // The boards ride the turntable but stay angled towards the room, so none is ever seen edge on.
    for (const card of drum.children) {
      const facing = card.userData.angle + angle
      card.rotation.y = -angle + Math.sin(facing) * 0.5
    }
    camera.position.set(0, 1.5, radius + 7.6)
    camera.lookAt(0, -0.25, radius * 0.4)
    return busy
  }
  stage.resize()
  // Shown only once the room is textured and the shaders are compiled, so it never stutters into view.
  kit.settled().then(async () => {
    await renderer.compileAsync(scene, camera).catch(() => {})
    stage.hold = false
    stage.canvas.classList.add('ready')
    stage.request()
  })

  return {
    setFilms,
    /** Turns the card at `index` to the front, then resolves. */
    spinTo: (index) => new Promise((done) => {
      const turn = Math.PI * 2
      const goal = -(index / count) * turn
      const to = goal + Math.ceil((angle - goal) / turn + 3) * turn
      // Once settled, the pick stays facing front for a while before the idle turn resumes.
      spin = { from: angle, to, seconds: 3, done: () => { held = performance.now() / 1000 + 12; done() } }
      stage.request()
    }),
    dispose: stage.dispose,
  }
}
