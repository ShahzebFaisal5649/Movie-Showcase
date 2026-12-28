// "Tonight": posters on a turning drum that spins and settles on the pick.
import { createStage } from './stage.js'

export async function mountDrum(host) {
  const stage = await createStage(host, { fov: 36, height: (w) => Math.round(Math.max(300, Math.min(460, w * 0.55))) })
  const { THREE, scene, camera, still } = stage
  scene.add(new THREE.AmbientLight(0xffffff, 0.9))
  const spot = new THREE.SpotLight(0xfff0d4, 90, 30, 0.55, 0.5)
  spot.position.set(0, 4, 11)
  scene.add(spot)
  const drum = new THREE.Group()
  scene.add(drum)
  const rim = new THREE.MeshStandardMaterial({ color: 0xe0a32e, metalness: 0.7, roughness: 0.35 })
  const rings = [1.72, -1.72].map((y) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 12, 96), rim)
    ring.rotation.x = Math.PI / 2
    ring.position.y = y
    scene.add(ring)
    return ring
  })

  let angle = 0
  let spin = null
  let count = 0
  let radius = 3

  function setFilms(films) {
    for (const node of [...drum.children]) { stage.release(node); drum.remove(node) }
    count = films.length
    radius = Math.max(2.4, (count * 2.15) / (Math.PI * 2))
    films.forEach((film, i) => {
      const a = (i / count) * Math.PI * 2
      const material = new THREE.MeshStandardMaterial({ color: 0x3a352e, roughness: 0.7 })
      const card = new THREE.Mesh(new THREE.PlaneGeometry(2, 3), material)
      card.position.set(Math.sin(a) * radius, 0, Math.cos(a) * radius)
      card.rotation.y = a
      // The far side of the drum shows the plain back of each card, never a mirrored poster.
      const back = new THREE.Mesh(card.geometry.clone(), new THREE.MeshStandardMaterial({ color: 0x2a251d, roughness: 0.8 }))
      back.rotation.y = Math.PI
      card.add(back)
      drum.add(card)
      stage.poster(film.poster, material)
    })
    for (const ring of rings) ring.scale.setScalar(radius)
    angle = 0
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
    } else if (!still.matches && count) {
      angle += dt * 0.12
      busy = true
    }
    drum.rotation.y = angle
    camera.position.set(0, 0.7, radius + 7.4)
    camera.lookAt(0, 0, radius * 0.4)
    return busy
  }
  stage.resize()

  return {
    setFilms,
    /** Turns the card at `index` to the front, then resolves. */
    spinTo: (index) => new Promise((done) => {
      const turn = Math.PI * 2
      const goal = -(index / count) * turn
      const to = goal + Math.ceil((angle - goal) / turn + 3) * turn
      spin = { from: angle, to, seconds: 3, done }
      // Holds the settled angle instead of resuming the idle turn.
      spin.done = () => { count = -Math.abs(count); setTimeout(() => { count = Math.abs(count) }, 6000); done() }
      stage.request()
    }),
    dispose: stage.dispose,
  }
}
