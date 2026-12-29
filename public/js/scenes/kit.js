// Shared materials and props for the 3D scenes. Textures, HDRI and the projector model are CC0 from Poly Haven.
import * as THREE from 'three'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'

const loader = new THREE.TextureLoader()

// Downloads still on their way, so a scene can stay hidden until it looks finished.
const pending = new Set()
const track = () => {
  let finish
  const wait = new Promise((done) => { finish = done })
  pending.add(wait)
  return () => { pending.delete(wait); finish() }
}
export const settled = (limit = 9000) => Promise.race([Promise.all([...pending]), new Promise((done) => setTimeout(done, limit))])

export function texture(name, repeat = [1, 1], { color = false, done } = {}) {
  const finish = track()
  const t = loader.load(`/assets/tex/${name}.jpg`, () => { finish(); done?.() }, undefined, finish)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(...repeat)
  t.anisotropy = 4
  if (color) t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Velvet: woven normal map plus a sheen layer, which is what gives pile fabric its soft edge light. */
export const velvet = (done, repeat = [2, 2], color = 0x7a1020) => new THREE.MeshPhysicalMaterial({
  color, roughness: 0.92, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(0xd8384c),
  normalMap: texture('velvet-normal', repeat, { done }), normalScale: new THREE.Vector2(0.7, 0.7),
  roughnessMap: texture('velvet-rough', repeat, { done }),
})

export const wood = (done, repeat = [1, 1], extra = {}) => new THREE.MeshStandardMaterial({
  map: texture('wood-color', repeat, { color: true, done }), normalMap: texture('wood-normal', repeat, { done }),
  roughnessMap: texture('wood-rough', repeat, { done }), ...extra,
})

export const carpet = (done, repeat = [1, 1], extra = {}) => new THREE.MeshStandardMaterial({
  map: texture('carpet-color', repeat, { color: true, done }), normalMap: texture('carpet-normal', repeat, { done }),
  roughness: 0.98, color: 0x8a2a32, ...extra,
})

export const brass = () => new THREE.MeshStandardMaterial({ color: 0xc9a15a, metalness: 1, roughness: 0.28 })

/** Image-based light from a real theatre interior, so metal and lacquer reflect something believable. */
export function environment(stage, intensity = 0.5) {
  stage.scene.environmentIntensity = intensity
  const finish = track()
  new HDRLoader().load('/assets/theater.hdr', (hdr) => {
    finish()
    hdr.mapping = THREE.EquirectangularReflectionMapping
    const pmrem = new THREE.PMREMGenerator(stage.renderer)
    const map = pmrem.fromEquirectangular(hdr).texture
    stage.scene.environment = map
    hdr.dispose()
    pmrem.dispose()
    stage.extra.push(map)
    stage.request()
  }, undefined, finish)
}

/** A hanging curtain: a plane pushed into uneven folds that run from hem to rail. */
export function curtain(width, height, material, folds = 9, depth = 0.16) {
  const geometry = new THREE.PlaneGeometry(width, height, folds * 14, 12)
  const at = geometry.attributes.position
  for (let i = 0; i < at.count; i++) {
    const u = at.getX(i) / width + 0.5
    const v = at.getY(i) / height + 0.5
    const wave = Math.sin(u * folds * Math.PI * 2 + Math.sin(u * 17) * 0.9)
    const fine = Math.sin(u * folds * Math.PI * 6 + 1.3) * 0.18
    at.setZ(i, (wave + fine) * depth * (1.15 - v * 0.45))
  }
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  return mesh
}

/** A soft contact shadow painted once into a texture. */
export function contactShadow(width, depth, opacity = 0.6) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  g.shadowColor = '#000'
  g.shadowBlur = 26
  g.shadowOffsetX = 200
  g.beginPath()
  g.ellipse(64 - 200, 64, 36, 36, 0, 0, Math.PI * 2)
  g.fill()
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity, depthWrite: false }))
  mesh.rotation.x = -Math.PI / 2
  return mesh
}
