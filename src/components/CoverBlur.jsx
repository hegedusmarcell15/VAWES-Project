import { useEffect, useRef } from 'react'

const START = 5
const SIZE = 160

// Multiplies the picture with its own negative: white gets much darker, black does not change.
function darkenBrightParts(context) {
  const negative = document.createElement('canvas')
  negative.width = START
  negative.height = START
  const paint = negative.getContext('2d')
  paint.fillStyle = 'white'
  paint.fillRect(0, 0, START, START)
  paint.globalCompositeOperation = 'difference'
  paint.globalAlpha = 0.58
  paint.drawImage(context.canvas, 0, 0, START, START, 0, 0, START, START)

  context.globalCompositeOperation = 'multiply'
  context.drawImage(negative, 0, 0)
  context.globalCompositeOperation = 'source-over'
}

/**
 * A cover as soft colours, for backgrounds.
 * The picture is shrunk to a few pixels and stretched again. It looks blurred, but the browser
 * does the work once and not on every frame like with the CSS blur filter.
 * calm: makes bright covers darker, so light text on top stays readable. Dark covers stay the same.
 */
export default function CoverBlur({ src, className = '', calm = false }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const image = new Image()
    image.referrerPolicy = 'no-referrer'
    image.onload = () => {
      const canvas = canvasRef.current
      const context = canvas?.getContext('2d')
      if (!context) return
      context.imageSmoothingQuality = 'high'
      context.filter = calm ? 'saturate(1.8)' : 'saturate(1.35)' // Safari skips this line, the colours are just calmer there
      context.drawImage(image, 0, 0, START, START)
      context.filter = 'none'
      if (calm) darkenBrightParts(context)
      // Grow it in small steps. One big step would show the pixels.
      for (let size = START; size < SIZE; size *= 2) {
        context.drawImage(canvas, 0, 0, size, size, 0, 0, size * 2, size * 2)
      }
    }
    image.src = src
    return () => { image.onload = null }
  }, [src, calm])

  return <canvas ref={canvasRef} className={className} width={SIZE} height={SIZE} />
}
