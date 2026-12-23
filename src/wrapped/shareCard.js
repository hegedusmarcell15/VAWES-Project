import { fitText } from './wrapped.js'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1920
const FONT = '"Segoe UI", system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", Arial, sans-serif'
const HEAD = 720 // height of the block with the year and the cover

/** Draws a picture so that it fills a square, cropping what is too long. */
function drawSquare(context, image, x, y, size) {
  const side = Math.min(image.naturalWidth, image.naturalHeight)
  const left = (image.naturalWidth - side) / 2
  const top = (image.naturalHeight - side) / 2
  context.drawImage(image, left, top, side, side, x, y, size, size)
}

/**
 * The picture to share. `card` has ready texts: { year, name, lead, bigNumber, unit, type,
 * lists: [{ title, rows: [{ title, detail }] }] }; `cover` may be null, `colours` comes from slideColours.
 */
export function drawShareCard(canvas, card, cover, colours) {
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const context = canvas.getContext('2d')
  const write = (text, x, y, { size, weight = 600, width = 940, colour = colours.ink, align = 'left' }) => {
    context.font = `${weight} ${size}px ${FONT}`
    context.fillStyle = colour
    context.textAlign = align
    context.fillText(fitText(String(text), width, (value) => context.measureText(value).width), x, y)
  }

  context.fillStyle = colours.background
  context.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  context.fillStyle = colours.pop
  context.fillRect(0, 0, CARD_WIDTH, HEAD)

  // The cover on the right; without one, a flat record takes its place.
  const coverX = CARD_WIDTH - HEAD
  if (cover) {
    drawSquare(context, cover, coverX, 0, HEAD)
  } else {
    const circle = (radius, colour) => {
      context.beginPath()
      context.arc(coverX + HEAD / 2, HEAD / 2, radius, 0, Math.PI * 2)
      context.fillStyle = colour
      context.fill()
    }
    circle(300, colours.popInk)
    circle(110, colours.background)
    circle(24, colours.popInk)
  }

  // The year climbs the left edge, as large as the block allows.
  context.save()
  context.translate(coverX / 2, HEAD / 2)
  context.rotate(-Math.PI / 2)
  context.font = `800 300px ${FONT}`
  const yearSize = Math.min(330, Math.floor((300 * (HEAD - 70)) / context.measureText(String(card.year)).width))
  context.textBaseline = 'middle'
  write(card.year, 0, 10, { size: yearSize, weight: 800, width: HEAD, colour: colours.popInk, align: 'center' })
  context.restore()
  context.textBaseline = 'alphabetic'

  write(card.lead, 70, 810, { size: 38 })
  context.font = `800 170px ${FONT}`
  const numberWidth = context.measureText(card.bigNumber).width
  write(card.bigNumber, 62, 965, { size: 170, weight: 800 })
  write(card.unit, 62 + numberWidth + 28, 965, { size: 64, weight: 700, width: 900 - numberWidth })
  write(card.type, 70, 1050, { size: 48, weight: 700 })

  context.fillStyle = colours.ink
  context.fillRect(70, 1100, 940, 4)

  card.lists.forEach((list, column) => {
    const x = 70 + column * 490
    const width = card.lists.length === 1 ? 940 : 450
    write(list.title, x, 1172, { size: 34, width })
    list.rows.forEach((row, index) => {
      const y = 1250 + index * 106
      write(row.title, x, y, { size: 42, weight: 800, width })
      write(row.detail, x, y + 38, { size: 28, weight: 500, width })
    })
  })

  write('VAWES', 70, 1850, { size: 60, weight: 800 })
  write(card.name, 1010, 1846, { size: 38, width: 600, align: 'right' })
}
