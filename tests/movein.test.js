import assert from 'node:assert/strict'
import test from 'node:test'
import { decodeText, nameFromFile, parseCsv, parseMoveFile } from '../src/movein/parseFiles.js'
import { buildIndex, chosenIds, matchRow, matchRows, missingText, titleKeys } from '../src/movein/matchSongs.js'

test('CSV: quotes, commas and new lines in quotes, BOM and Windows line ends', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, ""y""","1\n2"\r\n\r\nlast,'), [['a', 'b'], ['x, "y"', '1\n2'], ['last', '']])
})

test('CSV: semicolon and tab separators, and the "sep=" line of Excel', () => {
  assert.deepEqual(parseCsv('a;b;"c,d,e,f"\n1;2;3'), [['a', 'b', 'c,d,e,f'], ['1', '2', '3']])
  assert.deepEqual(parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']])
  assert.deepEqual(parseCsv('sep=;\r\na;b\r\n1,5;2'), [['a', 'b'], ['1,5', '2']])
})

test('Exportify file: one playlist named after the file', () => {
  const [playlist, ...rest] = parseMoveFile(
    '"Track URI","Track Name","Artist URI(s)","Artist Name(s)","Album Name","Track Duration (ms)"\n'
    + '"uri:1","Hello, World","uri:a","Nova, Echo","First ""LP""","215000"\n"uri:2","","","","",""', 'road_trip.csv')
  assert.equal(rest.length, 0)
  assert.equal(playlist.name, 'road trip')
  assert.deepEqual(playlist.rows, [{ title: 'Hello, World', artist: 'Nova, Echo', album: 'First "LP"', durationSec: 215, id: '' }])
})

test('TuneMyMusic file: several playlists in one file', () => {
  const lists = parseMoveFile('Track name,Artist name,Album,Playlist name,Type,ISRC\nA,X,,Gym,Playlist,1\nB,Y,,Chill,Playlist,2\nC,X,,Gym,Playlist,3', 'My Spotify Library.csv')
  assert.deepEqual(lists.map((list) => [list.name, list.rows.map((row) => row.title)]), [['Gym', ['A', 'C']], ['Chill', ['B']]])
})

test('account data: playlists, without podcast episodes and empty lists', () => {
  const lists = parseMoveFile(JSON.stringify({ playlists: [
    { name: 'Nyár', items: [{ track: { trackName: 'Balaton', artistName: 'Nova', albumName: 'Tó' } }, { track: null, episode: {} }] },
    { name: 'Üres', items: [] },
  ] }), 'Playlist1.json')
  assert.deepEqual(lists, [{ name: 'Nyár', liked: false, rows: [{ title: 'Balaton', artist: 'Nova', album: 'Tó', durationSec: 0, id: '' }] }])
})

test('account data: liked songs, and our own export', () => {
  const [liked] = parseMoveFile('{"tracks":[{"artist":"Nova","album":"Tó","track":"Balaton"}]}', 'YourLibrary.json')
  assert.equal(liked.liked, true)
  assert.equal(liked.rows[0].title, 'Balaton')
  const [own] = parseMoveFile('{"version":1,"name":"Mix","songs":[{"id":"s1","title":"Echo","artist":"Nova","duration_sec":100}]}', 'mix.vawes.json')
  assert.deepEqual([own.name, own.rows[0].id, own.rows[0].durationSec], ['Mix', 's1', 100])
})

test('files that cannot be read say why', () => {
  assert.throws(() => parseMoveFile('PK\u0003\u0004...', 'my_spotify_data.zip'), /^Error: zip$/)
  assert.throws(() => parseMoveFile('', 'a.csv'), /^Error: empty$/)
  assert.throws(() => parseMoveFile('Track name,Artist name\n', 'a.csv'), /^Error: empty$/)
  assert.throws(() => parseMoveFile('colour,size\nred,1', 'a.csv'), /^Error: unknown$/)
  assert.throws(() => parseMoveFile('{broken', 'a.json'), /^Error: unknown$/)
  assert.throws(() => parseMoveFile('[{"msPlayed":1}]', 'StreamingHistory0.json'), /^Error: unknown$/)
})

test('file names and old Windows encoding', () => {
  assert.equal(nameFromFile('my_summer__mix.csv'), 'my summer mix')
  assert.equal(decodeText(new TextEncoder().encode('Őszi szél')), 'Őszi szél')
  assert.equal(decodeText(Uint8Array.from([0xd5, 0x73, 0x7a, 0x69])), 'Őszi')
})

const catalog = [
  { id: 1, title: 'Tavaszi szél', artist: 'Árva Nóra', album: 'Út', duration_sec: 200 },
  { id: 2, title: 'Night Drive', artist: 'Nova & Echo', album: '', duration_sec: 210 },
  { id: 3, title: 'Night Drive', artist: 'Someone Else', album: '', duration_sec: 180 },
  { id: 4, title: 'Glass Rain (Live)', artist: 'Nova', album: '', duration_sec: 300 },
  { id: 5, title: "Don't Stop", artist: 'The Runners', album: '', duration_sec: 240 },
  { id: 6, title: 'Part (1)', artist: 'Nova', album: '', duration_sec: 100 },
  { id: 7, title: 'が', artist: 'ネコ', album: '', duration_sec: 0 },
  { id: 8, title: 'Hold On', artist: 'Mira, Zed', album: '', duration_sec: 190 },
  { id: 9, title: '???', artist: 'Nova', album: '', duration_sec: 100 },
  { id: 10, title: 'Fire Song', artist: 'Fire', album: '', duration_sec: 100 },
]
const index = buildIndex(catalog)
const match = (title, artist, more = {}) => {
  const result = matchRow(index, { title, artist, album: '', durationSec: 0, id: '', ...more })
  return [result.status, result.song?.id ?? result.options.map((song) => song.id)]
}

test('the same song written differently is found', () => {
  assert.deepEqual(match('TAVASZI SZEL', 'arva nora'), ['found', 1])
  assert.deepEqual(match('Night Drive (feat. Someone) - Remastered 2011', 'Nova'), ['found', 2])
  assert.deepEqual(match('Night Drive - 2011 Remaster', 'Echo, Nova'), ['found', 2])
  assert.deepEqual(match('Night Drive ft. Zed', 'Nova;Echo'), ['found', 2])
  assert.deepEqual(match('Night Drive [Digitally Remastered]', 'Nova and Echo'), ['found', 2])
  assert.deepEqual(match('Dont Stop', 'Runners'), ['found', 5])
  assert.deepEqual(match('が', 'ネコ'), ['found', 7])
  assert.deepEqual(match('???', 'Nova'), ['found', 9])
})

test('a different song is never matched silently', () => {
  assert.deepEqual(match('Night Drive', 'Totally Unknown'), ['missing', []])
  assert.deepEqual(match('Glass Rain', 'Nova'), ['maybe', [4]])
  assert.deepEqual(match('Glass Rain - Radio Edit', 'Nova'), ['maybe', [4]])
  assert.deepEqual(match('Part (2)', 'Nova'), ['maybe', [6]])
  assert.deepEqual(match('か', 'ネコ'), ['missing', []])
  assert.deepEqual(match('!!!', 'Nova'), ['missing', []])
  assert.deepEqual(match('Night Drive', 'Nova', { durationSec: 420 }), ['maybe', [2]])
  assert.deepEqual(match('Fire Song', 'Earth, Wind & Fire'), ['maybe', [10]])
  assert.deepEqual(match('Night', 'Nova'), ['missing', []])
})

test('an artist that differs a bit is offered, not chosen', () => {
  assert.deepEqual(match('Hold On', 'Zed'), ['maybe', [8]])
  assert.deepEqual(match('Tavaszi szél', 'Árva Nora Band'), ['maybe', [1]])
  assert.deepEqual(match("Don't Stop", 'The Runers'), ['maybe', [5]])
  assert.deepEqual(match("Don't Stop", ''), ['maybe', [5]])
})

test('a VAWES id only counts when the title fits too', () => {
  assert.deepEqual(match('Hold On', 'renamed artist', { id: '8' }), ['found', 8])
  assert.deepEqual(match('Other', 'x', { id: '8' }), ['missing', []])
})

test('the title keeps its own words', () => {
  assert.equal(titleKeys('Great Feat of Strength').key, 'great feat of strength')
  assert.equal(titleKeys('Remastered').key, 'remastered')
  assert.equal(titleKeys('(Remastered)').key, 'remastered')
  assert.equal(titleKeys('One - Two - Remastered').key, 'one two')
  assert.equal(titleKeys('Song - Live - 2011 Remaster').loose, 'song')
})

test('chosen ids keep the order without duplicates; the rest is the missing list', () => {
  const rows = ['Hold On', 'Glass Rain', 'Nope', 'Hold On'].map((title) => ({ title, artist: title === 'Hold On' ? 'Mira' : 'Nova' }))
  const results = matchRows(index, rows)
  assert.deepEqual(chosenIds(results), ['8'])
  assert.deepEqual(chosenIds(results, { 1: 4 }), ['8', '4'])
  assert.equal(missingText(results), 'Glass Rain - Nova\nNope - Nova')
  assert.equal(missingText(results, { 1: 4 }), 'Nope - Nova')
})

test('5000 songs and 2000 rows are fast', () => {
  const songs = Array.from({ length: 5000 }, (_, i) => ({ id: i, title: `Song ${i} (feat. Guest)`, artist: `Artist ${i % 300}`, album: '', duration_sec: 200 }))
  const rows = Array.from({ length: 2000 }, (_, i) => ({ title: `song ${i * 2} - Remastered 2011`, artist: `Artist ${(i * 2) % 300}`, album: '', durationSec: 200 }))
  const start = performance.now()
  const results = matchRows(buildIndex(songs), rows)
  assert.ok(performance.now() - start < 1500)
  assert.ok(results.every((result, i) => result.song?.id === i * 2))
})
