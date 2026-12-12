import { mkdirSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import sharp from 'sharp'

const publicDir = resolve('public')
const splashDir = resolve(publicDir, 'splash')
mkdirSync(splashDir, { recursive: true })

const iconSvg = readFileSync(resolve(publicDir, 'icon.svg'))
const emblemSvg = readFileSync(resolve(publicDir, 'favicon.svg'))

// Opaque full-bleed square app icons (zero padding, zero transparency)
const opaqueIcons = [
  { name: 'apple-touch-icon.png', size: 180 },
  { name: 'pwa-192x192.png', size: 192 },
  { name: 'pwa-512x512.png', size: 512 },
  { name: 'maskable-icon-512x512.png', size: 512 },
]

for (const { name, size } of opaqueIcons) {
  await sharp(iconSvg, { density: 384 })
    .resize(size, size)
    .flatten({ background: '#AD5B42' })
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toFile(resolve(publicDir, name))
}

await sharp(emblemSvg, { density: 384 })
  .resize(32, 32)
  .png({ compressionLevel: 9 })
  .toFile(resolve(publicDir, 'favicon-32x32.png'))

// Modern iPhone Light & Dark splash screens
const splashSpecs = [
  { id: '1320x2868', width: 1320, height: 2868 },
  { id: '1290x2796', width: 1290, height: 2796 },
  { id: '1284x2778', width: 1284, height: 2778 },
  { id: '1206x2622', width: 1206, height: 2622 },
  { id: '1179x2556', width: 1179, height: 2556 },
  { id: '1170x2532', width: 1170, height: 2532 },
  { id: '1080x2340', width: 1080, height: 2340 },
  { id: '828x1792', width: 828, height: 1792 },
  { id: '750x1334', width: 750, height: 1334 },
]

const emblemCache = new Map()
async function getEmblemBuffer(size) {
  if (!emblemCache.has(size)) {
    const buf = await sharp(emblemSvg, { density: 384 })
      .resize(size, size)
      .png()
      .toBuffer()
    emblemCache.set(size, buf)
  }
  return emblemCache.get(size)
}

for (const spec of splashSpecs) {
  const emblemSize = Math.round(spec.width * 0.185)
  const emblem = await getEmblemBuffer(emblemSize)
  const left = Math.round((spec.width - emblemSize) / 2)
  const top = Math.round((spec.height - emblemSize) / 2)

  for (const theme of [
    { key: 'light', bg: '#FAF7F2' },
    { key: 'dark', bg: '#000000' },
  ]) {
    await sharp({
      create: {
        width: spec.width,
        height: spec.height,
        channels: 3,
        background: theme.bg,
      },
    })
      .composite([{ input: emblem, left, top }])
      .png({ compressionLevel: 9, palette: true })
      .toFile(resolve(splashDir, `apple-splash-${spec.id}-${theme.key}.png`))
  }
}

console.log('Generated PWA icons and iOS splash screens in public/')
