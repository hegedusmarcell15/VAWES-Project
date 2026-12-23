// Avatar shapes: one closed SVG path per shape in a 100x100 box. The picture is masked with it,
// and the light ring and glass frames use the same mask, so they follow the chosen shape.

export const SHAPES = {
  circle: 'M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z',
  squircle: 'M28 0H72A28 28 0 0 1 100 28V72A28 28 0 0 1 72 100H28A28 28 0 0 1 0 72V28A28 28 0 0 1 28 0Z',
  arch: 'M4 46A46 46 0 0 1 96 46V84A16 16 0 0 1 80 100H20A16 16 0 0 1 4 84Z',
  flower: 'M33.16 9.35A21 21 0 0 1 66.84 9.35A21 21 0 0 1 90.65 33.16A21 21 0 0 1 90.65 66.84A21 21 0 0 1 66.84 90.65A21 21 0 0 1 33.16 90.65A21 21 0 0 1 9.35 66.84A21 21 0 0 1 9.35 33.16A21 21 0 0 1 33.16 9.35Z',
  hexagon: 'M57.79 4.5L85.51 20.5Q93.3 25 93.3 34V66Q93.3 75 85.51 79.5L57.79 95.5Q50 100 42.21 95.5L14.49 79.5Q6.7 75 6.7 66V34Q6.7 25 14.49 20.5L42.21 4.5Q50 0 57.79 4.5Z',
}

/** The shape as a CSS mask image: url("data:image/svg+xml,..."). Unknown ids use the circle. */
export function shapeMask(id) {
  const path = SHAPES[id] ?? SHAPES.circle
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'><path d='${path}'/></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}
