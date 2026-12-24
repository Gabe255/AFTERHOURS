import type { AppId, FileKind } from '../core/store'

// Icons are drawn on a 12x12 grid, like everything else in the room.
const INK: Record<string, string> = {
  k: '#241c44', w: '#fbf3e6', a: '#f2b56b', o: '#c97a4c', r: '#e0708a', d: '#9c3f63', b: '#7f9ae8', n: '#40509c',
  p: '#a678dc', u: '#5b4a96', m: '#6fc0a0', g: '#3a7a6c', s: '#b9b0d0', y: '#ffe0a0',
}
const ART: Record<string, string> = {
  wave: '...nnnnnn...|..nbbbbbbn..|.nbbbbbbbbn.|nbbbwwbbbbbn|nbbwwwwbbbbn|nbwwbbwwbbwn|nwwbbbbwwwwn|nwbbmmbbwwbn|nmmmmmmmmmmn|.nmmmggmmmn.|..nggggggn..|...nnnnnn...',
  store: '....kkkk....|...k....k...|...k....k...|.rrrrrrrrrr.|.rrrrrrrrrr.|.rrwwrrwwrr.|.rrwwrrwwrr.|.rrrrrrrrrr.|.rrwwwwwwrr.|.rrrwwwwrrr.|.dddddddddd.|.dddddddddd.',
  files: '............|.ooooo......|.oaaaao.....|.oaaaaooooo.|.oaaaaaaaao.|.yyyyyyyyyy.|.yaaaaaaaay.|.yaaaaaaaay.|.yaaaaaaaay.|.yaaaaaaaay.|.oooooooooo.|............',
  settings: '.....ss.....|.ss.ssss.ss.|.ssssssssss.|..sssuusss..|.sssuuuusss.|sssuukkuusss|sssuukkuusss|.sssuuuusss.|..sssuusss..|.ssssssssss.|.ss.ssss.ss.|.....ss.....',
  calculator: '.uuuuuuuuuu.|.uppppppppu.|.ukkkkkkkku.|.ukkkkkaaku.|.uuuuuuuuuu.|.uwwuwwuaau.|.uwwuwwuaau.|.uuuuuuuuuu.|.uwwuwwurru.|.uwwuwwurru.|.uuuuuuuuuu.|............',
  notes: '.yyyyyyyyyy.|.yaaaaaaaay.|.yyyyyyyyyy.|.yooooooo.y.|.yyyyyyyyyy.|.yoooooyyyy.|.yyyyyyyyyy.|.yooooooyyy.|.yyyyyyyyyo.|.yoooyyyyoo.|.yyyyyyyooo.|............',
  calendar: '...k....k...|.rrkrrrrkrr.|.rrrrrrrrrr.|.wwwwwwwwww.|.wsswsswssw.|.wwwwwwwwww.|.wsswrrwssw.|.wwwwrrwwww.|.wsswsswssw.|.wwwwwwwwww.|.ssssssssss.|............',
  clock: '...uuuuuu...|..uwwwwwwu..|.uwwwkwwwwu.|uwwwwkwwwwwu|uwwwwkwwwwwu|uwwwwkwwwwwu|uwwwwkkkkwwu|uwwwwwwwwwwu|uwwwwwwwwwwu|.uwwwwwwwwu.|..uwwwwwwu..|...uuuuuu...',
  music: '............|....pppppp..|....pppppp..|....pp..pp..|....p....p..|....p....p..|....p....p..|.uup..uup...|uuuu.uuuu...|uuuu.uuuu...|.uu...uu....|............',
  video: '............|dddddddddddd|dwdwdwdwdwdw|drrrrrrrrrrd|drrrwrrrrrrd|drrrwwwrrrrd|drrrwwwwwrrd|drrrwwwrrrrd|drrrwrrrrrrd|dwdwdwdwdwdw|dddddddddddd|............',
  library: '............|............|..uuuuuuuu..|.uppppppppu.|uppkpppprppu|upkkkpppprpu|uppkppprpppu|uppppppppppu|upppuuuupppu|uppu....uppu|.uu......uu.|............',
  designer: '........oo..|.......oaao.|......oaao..|.....oaao...|....oaao....|...skko.....|..ssk.......|.rrs........|rrr.........|rrr..m..b..p|rr..mm.bb.pp|............',
  bin: '....ssss....|.ssssssssss.|............|.ssssssssss.|.sbwbwbwbws.|.sbwbwbwbws.|.sbwbwbwbws.|.sbwbwbwbws.|.sbwbwbwbws.|..swbwbwbs..|..ssssssss..|............',
  skybound: 'uuuuuuuuuuuu|uppppppppppu|uppppppyyppu|upppppyyyypu|rrrrrrryyrrr|rrmmmmrrrrrr|rmmmmmmrrrrr|raakaaarmmmr|aaakkaammmmm|aaaakaaakkka|aaaaaaaakkaa|aaaaaaaaaaaa',
  biscuit: 'mmmmwwwwmmmm|mmmwwwwwwmmm|mmmssssssmmm|mdmoooooomdm|mdoooooooodm|mmoooywwywmm|mmooyywkywkm|mmmoyyyykymm|mmmobbbbbmmm|mmoobbbbbomm|aaaddaaddaaa|oooooooooooo',
  noodle: '............|..yyy.......|.yaaay..rrr.|.yyaay.rwwwr|...aayyyrwwr|rrrrrrrrrrrr|rwrrwrrwrrwr|rrrrrrrrrrrr|.rrrrrrrrrr.|.dddddddddd.|..dddddddd..|....dddd....',
  bricks: 'kkkkkkkkkkkk|krrrkrrrkrrk|krrrkrrrkrrk|kkkkkkkkkkkk|kaakaaakaaak|kaakaaakaaak|kkkkkkkkkkkk|kkkkkkwwkkkk|kkkkkkwwkkkk|kkkkkkkkkkkk|kkkyyyyyyykk|kkkaaaaaaakk',
  comet: 'kkkkkkkkkkkk|kkykkkkkwwwk|kkkkkkkwwwwk|kkkkkkwwnnwk|kkkkkwwwnnwk|kkkddwwwwwkk|kkddwwwwwkkk|kkkkawwwdkkk|kkaaakddddkk|kaayakkddkkk|kaaakkkkkykk|kkkkkkkkkkkk',
  blockshift: 'aaaarrrrbbbb|awwarwwrbwwb|aaaarrrrbbbb|aaaarrrrbbbb|..mmmmppppaa|..mwwmpwwpaw|..mmmmppppaa|..mmmmppppaa|rrrrbbbbmmmm|rwwrbwwbmwwm|rrrrbbbbmmmm|rrrrbbbbmmmm',
  folder: '............|.ooooo......|.oaaaao.....|.oaaaaooooo.|.oaaaaaaaao.|.yyyyyyyyyy.|.yaaaaaaaay.|.yaaaaaaaay.|.yaaaaaaaay.|.yaaaaaaaay.|.oooooooooo.|............',
  text: '..wwwwwww...|..wwwwwwss..|..wwwwwwsss.|..wuuuwwwww.|..wwwwwwwww.|..wuuuuuuww.|..wwwwwwwww.|..wuuuuuuww.|..wwwwwwwww.|..wuuuuwwww.|..wwwwwwwww.|............',
  image: '............|.wwwwwwwwww.|.wbbbbbbbbw.|.wbbbbbyybw.|.wbbbbbyybw.|.wbbmbbbbbw.|.wbmmmbbmbw.|.wmmmmmmmmw.|.wggggggggw.|.wwwwwwwwww.|............|............',
  other: '..sssssss...|..ssssssuu..|..ssssssuuu.|..sssssssss.|..ssskkssss.|..sskssksss.|..ssssksss..|..ssskssss..|..sssssssss.|..ssskssss..|..sssssssss.|............',
}
ART.audio = ART.music

export function Icon({ name, size = 24 }: { name: AppId | FileKind | string; size?: number }) {
  const rows = (ART[name] ?? ART.other).split('|')
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 12 12" shapeRendering="crispEdges" aria-hidden="true">
      {rows.flatMap((row, y) => {
        const out = []
        for (let x = 0; x < row.length; ) {
          let e = x + 1
          while (row[e] === row[x]) e++
          if (INK[row[x]]) out.push(<rect key={`${x},${y}`} x={x} y={y} width={e - x} height={1} fill={INK[row[x]]} />)
          x = e
        }
        return out
      })}
    </svg>
  )
}

const GLYPHS = {
  close: 'M3 3l10 10M13 3L3 13', min: 'M3 8.5h10', max: 'M3.5 3.5h9v9h-9z', restore: 'M3.5 5.5h7v7h-7zM5.5 5.5v-2h7v7h-2',
  back: 'M10 3L5 8l5 5', fwd: 'M6 3l5 5-5 5', up: 'M8 13V3M4 7l4-4 4 4', reload: 'M13 8a5 5 0 1 1-1.5-3.6M12 2v3H9', plus: 'M8 3v10M3 8h10',
  star: 'M8 2l1.8 4 4.2.4-3.2 2.8 1 4.3L8 11.200l-3.800 2.300 1-4.300L2 6.400 6.200 6z', out: 'M9 3h4v4M13 3L7 9M6 4H3v9h9v-3', search: 'M7 11.500A4.500 4.500 0 1 0 7 2.500a4.500 4.500 0 0 0 0 9zM10.500 10.500L14 14',
  bell: 'M4 11V7a4 4 0 0 1 8 0v4l1 1H3zM7 14h2', sound: 'M3 6v4h2l4 3V3L5 6zM11.500 5.500a4 4 0 0 1 0 5', mute: 'M3 6v4h2l4 3V3L5 6zM11 6l3 4M14 6l-3 4',
  door: 'M4 14V2h8v12M2.500 14h11M9.500 8v1', power: 'M8 2v6M4.500 4.500a5 5 0 1 0 7 0', moon: 'M12.500 9.500A5.500 5.500 0 0 1 6.500 3.500a5 5 0 1 0 6 6z', play: 'M5 3l8 5-8 5z', pause: 'M5 3v10M11 3v10',
  prev: 'M12 3L6 8l6 5zM4 3v10', next: 'M4 3l6 5-6 5zM12 3v10', trash: 'M3 4h10M6 4V2.500h4V4M4.500 4l.5 9.500h6l.5-9.500', sun: 'M8 5.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5zM8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2',
}
export type GlyphName = keyof typeof GLYPHS
export const Glyph = ({ name, size = 16, fill }: { name: GlyphName; size?: number; fill?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill={fill ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={GLYPHS[name]} /></svg>
)
