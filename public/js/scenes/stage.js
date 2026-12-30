// Renderer set-up shared by the 3D scenes: sizing, pausing off screen, reduced motion and disposal.
import { titleCard } from './titlecard.js'

export const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js'

// Checked before three.js is fetched, so a browser without WebGL goes straight to the plain version.
export const requireWebGL = () => { if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL is not available') }

export async function createStage(host, { fov = 35, height, shadows = false, ratio = 2 } = {}) {
  requireWebGL()
  const THREE = await import('three')
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(devicePixelRatio, ratio))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.shadowMap.enabled = shadows
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  host.prepend(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 2, 0.1, 200)
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const stage = { THREE, renderer, canvas, scene, camera, still, update: null, onSize: null, extra: [] }
  let visible = true
  let gone = false
  let frame = 0
  let last = 0

  function draw(now) {
    frame = 0
    // A held stage is waiting for its textures and shaders: drawing now would stall the page compiling them.
    if (gone || stage.hold) return
    const delta = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    // update returns true while it wants more frames.
    const more = stage.update?.(delta, now / 1000)
    renderer.render(scene, camera)
    if (more && visible) request()
  }
  const request = () => { if (!gone) frame ||= requestAnimationFrame(draw) }
  stage.request = request

  const resize = () => {
    const width = host.clientWidth
    if (!width) return
    const h = height ? height(width) : host.clientHeight
    renderer.setSize(width, h)
    camera.aspect = width / h
    stage.onSize?.(width, h)
    camera.updateProjectionMatrix()
    request()
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) request() })
  seen.observe(host)
  stage.resize = resize

  const textures = new THREE.TextureLoader()
  // A separate URL: the copy cached by <img> carries no CORS headers and WebGL needs them.
  stage.poster = (film, material) => {
    material.map = titleCard(THREE, film)
    material.color.set(0xffffff)
    if (!film.poster) return
    textures.load(`${film.poster.replace('/w500/', '/w342/')}?texture`, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace
      texture.anisotropy = 4
      material.map.dispose()
      material.map = texture
      material.needsUpdate = true
      request()
    })
  }

  stage.release = (object) => object.traverse((o) => {
    o.geometry?.dispose()
    for (const m of [o.material].flat()) {
      if (!m) continue
      for (const value of Object.values(m)) if (value?.isTexture) value.dispose()
      m.dispose()
    }
  })
  stage.dispose = () => {
    gone = true
    cancelAnimationFrame(frame)
    sizes.disconnect()
    seen.disconnect()
    stage.release(scene)
    for (const item of stage.extra) item.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return stage
}
