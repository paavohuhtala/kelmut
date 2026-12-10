import { putAsset } from './assets'

export type PickedImage = { src: string; alt: string }

export const readImageFile = async (file: File): Promise<PickedImage> => ({
  src: await putAsset(file),
  alt: file.name.replace(/\.[^.]+$/, ''),
})

export function pickImage(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.onchange = () => {
      const file = input.files?.[0]
      resolve(file ? readImageFile(file) : null)
    }
    input.oncancel = () => resolve(null)
    input.click()
  })
}

export const imageFromClipboard = (e: ClipboardEvent) => {
  const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
  return file ? readImageFile(file) : null
}

const svg = (body: string) => `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const tower = (wall: string, band: string, lamp: string) => `
  <polygon points="760,330 840,330 870,760 730,760" fill="${wall}"/>
  <polygon points="748,500 852,500 858,560 742,560" fill="${band}"/>
  <polygon points="738,640 862,640 868,700 732,700" fill="${band}"/>
  <rect x="748" y="270" width="104" height="60" fill="${lamp}"/>
  <polygon points="736,270 864,270 800,215" fill="${band}"/>
  <rect x="728" y="326" width="144" height="10" fill="${band}"/>`

export const sampleImages = {
  lighthouse: svg(`
    <rect width="1600" height="1000" fill="#b9c8d3"/>
    <rect y="560" width="1600" height="440" fill="#4d6577"/>
    <rect y="700" width="1600" height="300" fill="#3b5161"/>
    <polygon points="520,760 640,690 980,700 1120,760" fill="#262f36"/>
    ${tower('#f2f2ee', '#c8102e', '#f6d36b')}
    <rect y="860" width="1600" height="140" fill="#2f4250"/>`),
  coast: svg(`
    <rect width="1600" height="1000" fill="#d9e1e6"/>
    <polygon points="0,520 300,430 640,500 980,410 1320,480 1600,430 1600,1000 0,1000" fill="#8fa4b2"/>
    <polygon points="0,640 380,560 760,630 1180,550 1600,620 1600,1000 0,1000" fill="#5d7586"/>
    <polygon points="0,780 420,720 900,790 1300,730 1600,770 1600,1000 0,1000" fill="#34495a"/>`),
  before: svg(`
    <rect width="1600" height="1000" fill="#a7aeb3"/>
    <rect y="700" width="1600" height="300" fill="#5f676d"/>
    ${tower('#8d8a82', '#6b5b52', '#4a4f53')}
    <rect y="760" width="1600" height="240" fill="#4e555a"/>`),
  after: svg(`
    <rect width="1600" height="1000" fill="#cbd8e1"/>
    <rect y="700" width="1600" height="300" fill="#4d6577"/>
    ${tower('#fbfbf8', '#c8102e', '#f6d36b')}
    <rect y="760" width="1600" height="240" fill="#3b5161"/>`),
}
