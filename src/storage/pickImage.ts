import { putAsset } from './assets'

export type PickedImage = { src: string; alt: string }

/** Stores an image as an asset. A file's name, without the extension, is a first guess at the alt text. */
export const readImageFile = async (image: Blob): Promise<PickedImage> => ({
  src: await putAsset(image),
  alt: image instanceof File ? image.name.replace(/\.[^.]+$/, '') : '',
})

export function pickImage(): Promise<PickedImage | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      resolve(file ? readImageFile(file) : null)
    })
    input.addEventListener('cancel', () => resolve(null))
    input.click()
  })
}
