// Renderer set-up shared by the 3D scenes: sizing, pausing off screen, reduced motion and disposal.
export const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js'

// Checked before three.js is fetched, so a browser without WebGL goes straight to the plain version.
export const requireWebGL = () => { if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL is not available') }

export async function createStage(host, { fov = 35, height, shadows = false } = {}) {
  requireWebGL()
  const THREE = await import(THREE_URL)
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }) // throws without WebGL
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = shadows
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  host.prepend(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(fov, 2, 0.1, 200)
  const still = matchMedia('(prefers-reduced-motion: reduce)')
  const stage = { THREE, renderer, canvas, scene, camera, still, update: null, onSize: null }
  let visible = true
  let frame = 0
  let last = 0

  function draw(now) {
    frame = 0
    const delta = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    // update returns true while it wants more frames.
    const more = stage.update?.(delta, now / 1000)
    renderer.render(scene, camera)
    if (more && visible) request()
  }
  const request = () => { frame ||= requestAnimationFrame(draw) }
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
  stage.poster = (url, material) => url && textures.load(`${url.replace('/w500/', '/w342/')}?texture`, (texture) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    material.map = texture
    material.color.set(0xffffff)
    material.needsUpdate = true
    request()
  })

  stage.release = (object) => object.traverse((o) => {
    o.geometry?.dispose()
    for (const m of [o.material].flat()) { m?.map?.dispose(); m?.dispose() }
  })
  stage.dispose = () => {
    cancelAnimationFrame(frame)
    visible = false
    sizes.disconnect()
    seen.disconnect()
    stage.release(scene)
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return stage
}
