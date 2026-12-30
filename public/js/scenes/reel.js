// The collection as a strip of 35mm film, in release order.
import * as THREE from 'three'
import { requireWebGL } from './stage.js'
import { titleCard } from './titlecard.js'

const W = 2.3 // one frame of film
const H = 4
const POSTER_W = 1.9
const POSTER_H = 2.85

// Film base with sprocket holes and the year printed on the edge.
function baseTexture(year) {
  const c = document.createElement('canvas')
  c.width = 230
  c.height = 400
  const g = c.getContext('2d')
  g.fillStyle = '#1d1112'
  g.fillRect(0, 0, 230, 400)
  g.globalCompositeOperation = 'destination-out'
  for (let x = 14; x < 230; x += 46) {
    g.beginPath()
    g.roundRect(x, 10, 22, 28, 5)
    g.roundRect(x, 362, 22, 28, 5)
    g.fill()
  }
  g.globalCompositeOperation = 'source-over'
  g.fillStyle = '#fff4d6'
  g.font = '600 13px Instrument Sans, sans-serif'
  g.textAlign = 'center'
  g.fillText(String(year), 115, 359)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

export async function mountReel(host, { films, onOpen }) {
  requireWebGL()
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }) // throws without WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 2, 0.1, 100)
  scene.add(new THREE.AmbientLight(0xffffff, 1.5))
  const lamp = new THREE.DirectionalLight(0xfff0d8, 1.7) // the projector
  lamp.position.set(0, 2, 6)
  scene.add(lamp)
  const strip = new THREE.Group()
  scene.add(strip)

  const loader = new THREE.TextureLoader()
  const frameGeometry = new THREE.PlaneGeometry(W, H, 6, 1)
  const posterGeometry = new THREE.PlaneGeometry(POSTER_W, POSTER_H)

  const caption = document.createElement('p')
  const open = document.createElement('button')
  const prev = document.createElement('button')
  const next = document.createElement('button')
  const bar = document.createElement('div')
  bar.className = 'reel-bar'
  for (const [b, text, label] of [[prev, '‹', 'Earlier film'], [next, '›', 'Later film']]) {
    b.type = 'button'
    b.className = 'arrow'
    b.textContent = text
    b.setAttribute('aria-label', label)
  }
  open.type = 'button'
  open.className = 'reel-title'
  caption.setAttribute('aria-live', 'polite')
  caption.append(open)
  bar.append(prev, caption, next)
  host.replaceChildren(canvas, bar)
  let gone = false

  let list = []
  let target = 0
  let position = 0
  let visible = false
  let frame = 0
  const still = matchMedia('(prefers-reduced-motion: reduce)')

  const clamp = (v) => Math.max(0, Math.min(list.length - 1, v))

  function layout() {
    strip.children.forEach((node, i) => {
      const x = (i - position) * W
      node.position.set(x, 0, -0.045 * x * x)
      node.rotation.y = Math.atan(0.09 * x)
    })
    renderer.render(scene, camera)
  }

  function tick() {
    frame = 0
    position += (target - position) * (still.matches ? 1 : 0.14)
    if (Math.abs(target - position) < 0.002) position = target
    layout()
    if (position !== target && visible) request()
  }
  const request = () => { frame ||= requestAnimationFrame(tick) }

  function describe() {
    const film = list[Math.round(clamp(target))]
    open.textContent = film ? `${film.year}  ·  ${film.title}` : ''
    prev.disabled = target <= 0
    next.disabled = target >= list.length - 1
  }

  function go(index) {
    target = clamp(index)
    describe()
    request()
  }

  function setFilms(next) {
    for (const node of strip.children) node.traverse((o) => { o.material?.map?.dispose(); o.material?.dispose() })
    strip.clear()
    list = next.filter((m) => m.year).sort((a, b) => a.year - b.year)
    list.forEach((film, i) => {
      const base = new THREE.Mesh(frameGeometry, new THREE.MeshStandardMaterial({ map: baseTexture(film.year), transparent: true, roughness: 0.45, metalness: 0.2 }))
      const material = new THREE.MeshStandardMaterial({ map: titleCard(THREE, film), roughness: 0.8 })
      const poster = new THREE.Mesh(posterGeometry, material)
      poster.position.z = 0.02
      base.add(poster)
      base.userData.index = i
      strip.add(base)
      if (film.poster) {
        // A separate URL: the copy cached by <img> carries no CORS headers and WebGL needs them.
        loader.load(`${film.poster.replace('/w500/', '/w342/')}?texture`, (texture) => {
          texture.colorSpace = THREE.SRGBColorSpace
          material.map.dispose()
          material.map = texture
          material.needsUpdate = true
          request()
        })
      }
    })
    position = target = Math.floor(list.length / 2)
    describe()
    request()
  }

  function resize() {
    const width = host.clientWidth
    const height = Math.round(Math.max(300, Math.min(440, width * 0.42)))
    renderer.setSize(width, height)
    camera.aspect = width / height
    camera.position.set(0, 0, width < 600 ? 10.5 : 8.6)
    camera.updateProjectionMatrix()
    request()
  }

  const ray = new THREE.Raycaster()
  function pick(event) {
    const box = canvas.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((event.clientX - box.left) / box.width) * 2 - 1, -((event.clientY - box.top) / box.height) * 2 + 1), camera)
    let hit = ray.intersectObjects(strip.children, true)[0]?.object
    while (hit && hit.userData.index === undefined) hit = hit.parent
    return hit?.userData.index
  }

  let drag = null
  canvas.addEventListener('pointerdown', (e) => {
    drag = { x: e.clientX, from: target, moved: false }
    canvas.setPointerCapture(e.pointerId)
  })
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) {
      canvas.style.cursor = pick(e) === undefined ? 'grab' : 'pointer'
      return
    }
    const dx = e.clientX - drag.x
    if (Math.abs(dx) > 6) drag.moved = true
    if (drag.moved) go(drag.from - dx / 110)
  })
  canvas.addEventListener('pointerup', (e) => {
    if (!drag) return
    const { moved } = drag
    drag = null
    if (moved) return go(Math.round(target))
    const index = pick(e)
    if (index === undefined) return
    if (index === Math.round(position)) onOpen(list[index])
    else go(index)
  })
  canvas.addEventListener('pointercancel', () => { drag = null })
  prev.addEventListener('click', () => go(Math.round(target) - 1))
  next.addEventListener('click', () => go(Math.round(target) + 1))
  open.addEventListener('click', () => onOpen(list[Math.round(target)]))
  bar.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') go(Math.round(target) - 1)
    if (e.key === 'ArrowRight') go(Math.round(target) + 1)
  })

  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting && !gone; if (visible) request() })
  seen.observe(host)
  await document.fonts?.ready
  resize()
  setFilms(films)
  function dispose() {
    gone = true
    visible = false
    cancelAnimationFrame(frame)
    sizes.disconnect()
    seen.disconnect()
    setFilms([])
    cancelAnimationFrame(frame)
    frameGeometry.dispose()
    posterGeometry.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return { setFilms, dispose }
}
