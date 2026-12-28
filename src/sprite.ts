// Each pixel is drawn on a 36 × 40 grid. All courtiers share a silhouette,
// with rank-specific hats, facial hair, robes and accessories.
const robes = [
  'ffc857 dc642b 8c2c23',
  'ff8872 cb373b 741a31',
  'bb92ff 7841ad 42246e',
  '75c4fc 306cb8 1a3568',
  '92edbe 28997b 155257',
  '6eceef 297dba 1e3f73',
  'ff94ab d94b69 882245',
  'ff9360 c73a29 722137',
  'c29ae3 8851a2 432467',
  '76e5e2 209299 13505d',
  '95b7f9 465986 283153',
  'a89ddc 544680 302043',
]
function portrait(index: number): string {
  const [light, base, shade] = robes[index].split(' ')
  const steward = index === 11,
    prince = index === 0,
    soldier = index === 7,
    astronomer = index === 10
  const ink = '150f1c',
    black = '221b28',
    silk = '413447',
    gold = 'f2ac40',
    shine = 'fff096',
    bronze = '9d5225',
    skin = 'ffcd93',
    blush = 'ea8e68'
  let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 40" shape-rendering="crispEdges">'
  function rect(x: number, y: number, w: number, h: number, c: string) {
    svg += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="#' + c + '"/>'
  }
  function pair(x: number, y: number, w: number, h: number, c: string) {
    rect(x, y, w, h, c)
    rect(36 - x - w, y, w, h, c)
  }
  function band(x: number, y: number, h: number, c: string) {
    rect(x, y, 36 - 2 * x, h, c)
  }
  // Shoes, pleats, broad sleeves and embroidered hem
  pair(9, 36, 7, 4, ink)
  pair(10, 38, 3, 1, silk)
  band(8, 25, 13, ink)
  band(9, 28, 9, shade)
  band(11, 30, 6, base)
  pair(13, 31, 1, 5, light)
  band(9, 35, 1, gold)
  band(16, 31, 6, shade)
  band(8, 22, 3, ink)
  band(6, 24, 9, ink)
  band(5, 26, 6, ink)
  band(7, 25, 7, shade)
  band(9, 23, 5, base)
  band(6, 27, 4, base)
  pair(7, 25, 3, 2, light)
  pair(6, 27, 1, 3, light)
  pair(8, 30, 5, 1, gold)
  pair(11, 26, 1, 6, shade)
  pair(12, 25, 1, 6, gold)
  band(13, 30, 2, black)
  band(16, 30, 2, gold)
  band(17, 30, 1, 'a1fadb')
  band(13, 23, 2, shine)
  band(15, 25, 2, gold)
  band(17, 26, 2, black)
  // Face
  band(9, 9, 13, ink)
  band(11, 20, 3, ink)
  band(13, 22, 2, ink)
  pair(7, 15, 3, 5, ink)
  pair(8, 16, 2, 3, blush)
  band(10, 12, 8, blush)
  band(11, 13, 8, skin)
  band(12, 20, 2, skin)
  band(14, 21, 2, blush)
  band(12, 14, 5, 'ffda9e')
  pair(10, 12, 2, 4, black)
  pair(12, 14, 4, 1, black)
  pair(13, 16, 2, 3, ink)
  pair(13, 16, 1, 1, 'fff5de')
  pair(11, 19, 3, 1, 'ee815b')
  band(17, 20, 1, bronze)
  if ([1, 2, 3, 5, 7, 8, 10].includes(index)) {
    const hair = [1, 8, 10].includes(index) ? 'b6a9ae' : black
    pair(14, 20, 3, 1, hair)
    pair(13, 21, 3, 1, hair)
    band(15, 22, 2, hair)
    const len = [1, 3, 8, 10].includes(index) ? 4 : 2
    band(16, 23, len, hair)
    band(17, 23 + len, 1, hair)
    rect(16, 23, 1, len - 1, hair === black ? silk : 'e1d5cd')
  }
  // Headgear
  band(8, 8, 5, ink)
  band(9, 8, 3, black)
  band(10, 9, 1, silk)
  if (steward) {
    // Vermilion court cap, dark upturned brim and pearl finial.
    band(16, 0, 4, ink)
    band(17, 0, 3, gold)
    band(17, 0, 1, shine)
    band(13, 3, 5, ink)
    band(10, 5, 4, ink)
    band(8, 7, 4, ink)
    band(13, 4, 4, '9b2631')
    band(11, 6, 3, 'd63e35')
    band(9, 8, 2, '9b2631')
    pair(14, 5, 1, 3, 'fa7660')
    pair(11, 7, 1, 2, 'ff8651')
    band(6, 9, 3, ink)
    band(7, 9, 2, '30263a')
    band(9, 11, 1, gold)
    pair(9, 13, 1, 4, '786175')
    pair(13, 16, 2, 3, 'ffda9e')
    pair(13, 17, 2, 1, ink)
    pair(12, 18, 1, 1, ink)
    pair(16, 20, 1, 1, bronze)
    band(17, 21, 1, bronze)
  } else if (prince) {
    band(11, 5, 5, ink)
    band(13, 1, 6, ink)
    band(14, 2, 4, bronze)
    band(15, 2, 4, gold)
    band(9, 4, 1, shine)
    band(12, 6, 2, gold)
    band(10, 10, 1, gold)
    rect(17, 2, 1, 3, shine)
  } else if (soldier) {
    band(16, 0, 5, ink)
    band(17, 0, 4, 'ef3628')
    band(12, 3, 6, ink)
    band(10, 5, 4, ink)
    band(11, 6, 3, '55556a')
    band(13, 4, 4, '767384')
    band(17, 3, 6, gold)
    band(8, 10, 2, bronze)
    band(8, 10, 1, shine)
    pair(7, 12, 2, 4, gold)
  } else {
    band(11, 4, 5, ink)
    band(13, 3, 4, ink)
    band(12, 5, 4, black)
    band(13, 4, 1, silk)
    rect(12, 5, 2, 3, silk)
    if (astronomer) {
      band(14, 1, 6, ink)
      band(15, 2, 4, base)
      band(17, 2, 3, gold)
      band(6, 7, 3, ink)
      band(7, 8, 1, gold)
    } else {
      pair(1, 8, 7, 3, ink)
      pair(2, 9, 5, 1, silk)
      pair(5, 10, 4, 2, ink)
      if (index < 4) {
        band(11, 7, 1, bronze)
        pair(2, 9, 1, 1, gold)
      }
    }
    band(9, 11, 1, index < 4 ? gold : bronze)
  }
  band(16, 9, 3, bronze)
  band(17, 9, 3, shine)
  band(17, 10, 2, prince || steward ? 'e93524' : '51ddcb')
  // Jade tablet, hands and cuffs
  if (!steward) {
    rect(19, 22, 5, 9, ink)
    rect(20, 23, 3, 7, 'ffedb7')
    rect(22, 23, 1, 7, 'cf9359')
    rect(20, 24, 2, 1, shine)
    rect(18, 28, 4, 3, blush)
    rect(18, 28, 3, 2, skin)
  } else {
    band(12, 25, 4, bronze)
    band(12, 25, 3, shine)
    band(13, 26, 2, gold)
    band(17, 25, 4, 'bd3023')
    pair(11, 24, 2, 5, bronze)
    pair(11, 25, 1, 3, shine)
  }
  pair(11, 28, 4, 4, ink)
  pair(12, 28, 2, 3, shine)
  pair(14, 28, 2, 3, blush)
  pair(14, 28, 2, 2, skin)
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg + '</svg>')
}
export const sprites = robes.map((_, i) => portrait(i))
