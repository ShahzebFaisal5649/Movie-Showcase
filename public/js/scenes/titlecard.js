// A printed title card, shown on a 3D surface until its poster arrives and kept if it never does.
export function titleCard(THREE, film) {
  const c = document.createElement('canvas')
  c.width = 342
  c.height = 513
  const g = c.getContext('2d')
  g.fillStyle = '#2f171a'
  g.fillRect(0, 0, 342, 513)
  g.strokeStyle = '#c9a15a'
  g.lineWidth = 3
  g.strokeRect(20, 20, 302, 473)
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillStyle = '#fff4d6'
  g.font = '600 42px "Bodoni Moda", serif'
  const lines = []
  for (const word of String(film.title).split(' ')) {
    const last = lines[lines.length - 1]
    if (last !== undefined && g.measureText(`${last} ${word}`).width <= 260) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  lines.slice(0, 5).forEach((line, i, all) => g.fillText(line, 171, 240 + (i - (all.length - 1) / 2) * 52, 270))
  g.fillStyle = '#f0a49c'
  g.font = '500 30px "Instrument Sans", sans-serif'
  g.fillText(String(film.year || ''), 171, 440)
  const texture = new THREE.CanvasTexture(c)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
