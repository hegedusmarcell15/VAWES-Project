// App version and the "What's new" log.
//
// Versioning is MAJOR.MINOR.PATCH:
//   - PATCH (1.0.0 -> 1.0.1): bug fixes only. No popup, so don't add a release entry.
//   - MINOR (1.0 -> 1.1): a batch of 5+ new features. Add a release entry at the top.
//   - MAJOR (1.x -> 2.0): a huge change, like a redesign. Add a release entry at the top.
// Keep APP_VERSION in sync with "version" in package.json.

export const APP_VERSION = '2.2.3'

const L = (hu, en, zh) => ({ hu, en, zh })

/** Newest first. Each entry is one feature release; users see the newest one once. */
export const RELEASES = [
  {
    version: '2.2.0',
    date: '2026-12-24',
    title: L('VAWES 2.2', 'VAWES 2.2', 'VAWES 2.2'),
    intro: L(
      'Egyszerűbb listakészítés, és rendbe tettük az oldalakat.',
      'Making playlists is simpler, and every page got a clean-up.',
      '制作歌单更简单，各个页面也焕然一新。',
    ),
    features: [
      {
        icon: 'plus',
        title: L('Listakészítés egy helyen', 'Make a playlist in one place', '一处完成歌单制作'),
        text: L(
          'Keress rá egy dalra, és a plusszal már a listádban is van. Ajánlunk is hozzá illő számokat.',
          'Search for a song and press plus to add it. We also suggest songs that fit.',
          '搜索歌曲，点加号即可加入，还会推荐合适的歌曲。',
        ),
      },
      {
        icon: 'edit',
        title: L('Nincs többé szerkesztés mód', 'No more edit mode', '不再需要编辑模式'),
        text: L(
          'Húzd a számokat a helyükre, írd át a nevet, vagy vegyél ki egy dalt. Minden azonnal mentődik, és visszavonható.',
          'Drag songs into place, rename, or remove a song. Everything saves at once and can be undone.',
          '直接拖动歌曲、重命名或移除歌曲，立即保存，并可撤销。',
        ),
      },
      {
        icon: 'library',
        title: L('Minden listád oldalt', 'All your playlists on the side', '所有歌单都在侧边栏'),
        text: L(
          'Elöl a rögzítettek, és rájuk is húzhatsz számokat.',
          'Pinned ones come first, and you can drop songs on them.',
          '置顶歌单排在最前，也可以把歌曲拖到上面。',
        ),
      },
      {
        icon: 'search',
        title: L('Áttekinthetőbb keresés', 'Clearer search', '更清晰的搜索'),
        text: L(
          'Előadók, albumok és listák már gépelés előtt is, a kedvenceidben és a listáidban pedig külön kereső van.',
          'Artists, albums and playlists before you even type, plus a search inside your favorites and playlists.',
          '输入前即可浏览歌手、专辑和歌单，收藏和歌单内也能搜索。',
        ),
      },
      {
        icon: 'users',
        title: L('Hallgassátok együtt egy linkkel', 'Listen together with a link', '通过链接一起听'),
        text: L(
          'Az asztali appból a Discord-profilodra kerül egy gomb, amellyel a barátaid csatlakozhatnak hozzád.',
          'The desktop app puts a button on your Discord profile that lets friends join you.',
          '桌面应用会在你的 Discord 资料上显示按钮，好友可以加入你。',
        ),
      },
    ],
  },
  {
    version: '2.0.0',
    date: '2026-12-24',
    title: L('Itt a VAWES 2.0', 'VAWES 2.0 is here', 'VAWES 2.0 来了'),
    intro: L(
      'A legnagyobb frissítésünk eddig. Ezek a legfontosabb újdonságok:',
      'Our biggest update so far. Here are the highlights:',
      '迄今为止最大的一次更新。以下是重点内容：',
    ),
    features: [
      {
        icon: 'sparkle',
        title: L('Itt az éves összefoglalód', 'Your Wrapped is here', '你的年度回顾来了'),
        text: L(
          'A legtöbbet hallgatott dalaid és előadóid, a perceid és a szokásaid, egy megosztható képpel a végén. A profilodról nyílik.',
          'Your top songs and artists, your minutes and your habits, with a card to share at the end. Open it from your profile.',
          '你最常听的歌曲和歌手、收听时长与习惯，最后还有可分享的卡片。从个人主页打开。',
        ),
      },
      {
        icon: 'globe',
        title: L('Folytasd másik eszközön', 'Pick up on another device', '在另一台设备上继续'),
        text: L(
          'Küldd át a szóló dalt a telefonodra vagy a gépedre, és ugyanonnan megy tovább.',
          'Send the playing song to your phone or computer and it carries on from the same spot.',
          '把正在播放的歌曲发送到手机或电脑，从同一位置继续播放。',
        ),
      },
      {
        icon: 'settings',
        title: L('Remix élőben', 'Remix it live', '实时混音'),
        text: L(
          'Lassítsd, gyorsítsd, adj hozzá visszhangot vagy basszust. Mentsd el a saját verziódat, vagy küldd el egy barátodnak.',
          'Slow it down, speed it up, add reverb or bass. Save your own version or send it to a friend.',
          '放慢、加速、添加混响或低音。保存你自己的版本，或发送给朋友。',
        ),
      },
      {
        icon: 'search',
        title: L('Gyorskereső és jobb klikk', 'Quick search and right-click', '快速搜索与右键菜单'),
        text: L(
          'A Ctrl+K bárhonnan megnyitja a keresőt, a jobb klikk pedig minden dalon, albumon és listán működik.',
          'Ctrl+K opens search from anywhere, and right-click works on every song, album and playlist.',
          '按 Ctrl+K 可随处打开搜索，右键菜单适用于每首歌曲、专辑和歌单。',
        ),
      },
      {
        icon: 'library',
        title: L('Listák, könnyebben', 'Playlists made easier', '歌单管理更轻松'),
        text: L(
          'Új könyvtár, két lista egymás mellett, és költözés a Spotifyról egy fájllal. A lista előzményeiben bármikor visszaléphetsz egy korábbi változatra.',
          'A new library, two playlists side by side, and moving in from Spotify with a file. A playlist’s history lets you go back to an earlier version.',
          '全新音乐库、两个歌单并排显示，还能通过文件从 Spotify 迁移。歌单历史可让你恢复到早期版本。',
        ),
      },
      {
        icon: 'shuffle',
        title: L('Őszinte keverés', 'Honest shuffle', '真正公平的随机播放'),
        text: L(
          'Minden dal egyszer szól, mielőtt bármelyik ismétlődne. A sor alján beállíthatod, meddig szóljon a zene.',
          'Every song plays once before any of them repeats. At the bottom of the queue you can set how long the music should last.',
          '每首歌播放一次后才会重复。在队列底部可以设置音乐播放多久。',
        ),
      },
      {
        icon: 'eyeOff',
        title: L('Te döntöd el, mi szól', 'You decide what plays', '播放什么由你决定'),
        text: L(
          'Tilts le egy dalt vagy előadót, ugord át az introkat, rejtsd el az MI-vel készültként megjelölt zenét, vagy hallgass nyom nélkül.',
          'Block a song or an artist, skip intros, hide music marked as made with AI, or listen off the record.',
          '屏蔽歌曲或歌手、跳过前奏、隐藏标记为 AI 制作的音乐，或无痕收听。',
        ),
      },
      {
        icon: 'check',
        title: L('Visszavonás és több dal egyszerre', 'Undo, and many songs at once', '撤销与多选'),
        text: L(
          'A Ctrl+Z visszahozza a kitörölt sort vagy a listából kivett dalt. A Ctrl és a Shift több dalt jelöl ki egyszerre.',
          'Ctrl+Z brings back a cleared queue or a song you took off a playlist. Ctrl and Shift select many songs at once.',
          'Ctrl+Z 可恢复已清空的队列或从歌单移除的歌曲。按住 Ctrl 或 Shift 可一次选择多首歌曲。',
        ),
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-21',
    title: L('Újdonságok a VAWES 1.7-ben', 'What’s new in VAWES 1.7', 'VAWES 1.7 新功能'),
    intro: L(
      'Új külső a lejátszónak, a belépésnek és a beállításoknak. Íme, mi változott:',
      'A new look for the player, sign-in and settings. Here’s what changed:',
      '播放器、登录页和设置焕然一新。以下是更新内容：',
    ),
    features: [
      {
        icon: 'disc',
        title: L('Új lejátszó', 'New player', '全新播放器'),
        text: L(
          'A szóló dal betölti a képernyőt, mellette ott állnak a következő borítók. Kattints egyre, vagy telefonon húzd el, és már szól is.',
          'The playing song fills the screen and the next covers stand beside it. Click one, or swipe on your phone, to play it.',
          '正在播放的歌曲铺满屏幕，后面的封面排在旁边。点击封面，或在手机上滑动，即可播放。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Folyékony üveg a belépésnél is', 'Liquid glass sign-in', '液态玻璃登录页'),
        text: L(
          'A belépés és a regisztráció új, üveg kinézetet kapott, mozgó hullámokkal a háttérben.',
          'Signing in and signing up have a new glass look, with waves moving behind it.',
          '登录和注册页面换上了全新的玻璃外观，背景中有流动的波浪。',
        ),
      },
      {
        icon: 'settings',
        title: L('Átlátható beállítások', 'Clearer settings', '更清晰的设置'),
        text: L(
          'A megjelenés, a lejátszás és a billentyűparancsok külön lapra kerültek, és előre látod, milyen lesz egy téma.',
          'Appearance, playback and shortcuts each have their own tab, and you can see what a theme looks like before you pick it.',
          '外观、播放和快捷键各有独立页面，选择主题前即可预览效果。',
        ),
      },
      {
        icon: 'music',
        title: L('Borító minden dalhoz', 'A cover for every song', '每首歌都有封面'),
        text: L(
          'Az új lejátszóban a borító nélküli dalok saját színt és hullámos borítót kapnak a címükkel.',
          'In the new player, songs without a cover get their own colour and a wavy sleeve with the title on it.',
          '在新播放器中，没有封面的歌曲会获得专属颜色和带有歌名的波浪封面。',
        ),
      },
      {
        icon: 'heart',
        title: L('Új karácsonyi hangulat', 'New Christmas mood', '全新圣诞氛围'),
        text: L(
          'Újrarajzolt téli táj, telefonra is. Mostantól te döntöd el, mikor kapcsolod be a beállításokban.',
          'A redrawn winter look, on phones too. It’s now up to you when to turn it on in Preferences.',
          '重新绘制的冬日景色，手机上也适用。现在由你决定何时在设置中开启。',
        ),
      },
      {
        icon: 'check',
        title: L('Simább működés', 'Smoother everywhere', '更流畅的体验'),
        text: L(
          'Kevesebb akadás zenehallgatás közben, telefonon és számítógépen is.',
          'Less stutter while music plays, on phones and computers.',
          '播放音乐时更少卡顿，手机和电脑均有改善。',
        ),
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-06',
    title: L('Újdonságok a VAWES 1.6-ban', 'What’s new in VAWES 1.6', 'VAWES 1.6 新功能'),
    intro: L(
      'Ez a frissítés a közösséget védi: csak valódi emberek hozhatnak létre fiókot.',
      'This update protects the community: only real people can create accounts now.',
      '本次更新保护社区：现在只有真人才能创建账户。',
    ),
    features: [
      {
        icon: 'lock',
        title: L('Megerősítő kód e-mailben', 'Email confirmation code', '邮箱验证码'),
        text: L(
          'Regisztráció után egy 6 jegyű kódot küldünk az e-mail-címedre. Írd be, és már bent is vagy.',
          'After signing up we email you a 6-digit code. Type it in and you’re in.',
          '注册后，我们会向你的邮箱发送一个 6 位验证码。输入后即可登录。',
        ),
      },
      {
        icon: 'shield',
        title: L('Védelem a botok ellen', 'Protection against bots', '防机器人保护'),
        text: L(
          'Egy gyors ellenőrzés a regisztrációnál kiszűri a botokat, a legtöbb embernek ez csak egy pipa.',
          'A quick check on signup keeps bots out. For most people it’s just a tick.',
          '注册时的快速验证可以拦截机器人，对大多数人来说只需打个勾。',
        ),
      },
      {
        icon: 'user',
        title: L('Csak valódi e-mail-címek', 'Real email addresses only', '仅限真实邮箱'),
        text: L(
          'Eldobható postafiókokkal már nem lehet regisztrálni, és a meg nem erősített fiókok egy nap után törlődnek.',
          'Throwaway inboxes can no longer sign up, and accounts that never confirm are removed after a day.',
          '一次性邮箱无法再注册，未验证的账户会在一天后被删除。',
        ),
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-04',
    title: L('Újdonságok a VAWES 1.5-ben', 'What’s new in VAWES 1.5', 'VAWES 1.5 新功能'),
    intro: L(
      'Öltöztesd fel a profilképed! A Profilkép fülön új Kiegészítők csoport várja:',
      'Dress up your avatar! There’s a new Extras group on the Avatar tab:',
      '装扮你的头像！“头像”标签页里新增了“装饰”分组：',
    ),
    features: [
      {
        icon: 'sparkle',
        title: L('Bolyhos cicafülek', 'Fluffy cat ears', '毛茸茸猫耳'),
        text: L(
          'Puha, szőrös fülek a kiemelő színedben, amelyek néha megrebbennek és a zenére ringanak.',
          'Soft, furry ears in your accent colour that twitch now and then and bob to the music.',
          '以你的强调色呈现的柔软毛茸耳朵，时不时抖动，并随音乐轻轻摆动。',
        ),
      },
      {
        icon: 'music',
        title: L('Fejhallgató', 'Headphones', '耳机'),
        text: L(
          'A párnák a kiemelő színedben világítanak, és a fülhallgatók együtt lüktetnek a ritmussal.',
          'The cushions glow in your accent colour and the cups pump along with the beat.',
          '耳垫以你的强调色发光，耳罩随节拍一起律动。',
        ),
      },
      {
        icon: 'heart',
        title: L('Mikulássapka', 'Santa hat', '圣诞帽'),
        text: L(
          'Piros sapka bolyhos karimával és pomponnal, épp az ünnepekre.',
          'A red hat with a fluffy brim and a pom-pom, just in time for the holidays.',
          '带有毛绒帽檐和绒球的红色圣诞帽，正好赶上节日。',
        ),
      },
      {
        icon: 'user',
        title: L('Nyuszifülek', 'Bunny ears', '兔耳朵'),
        text: L(
          'Hosszú, puha fülek, amelyek a zenére ugrálnak, és az egyik néha lekonyul.',
          'Tall, soft ears that bounce to the music, and one of them flops over now and then.',
          '长长的柔软耳朵随音乐跳动，其中一只还会时不时耷拉下来。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Angyalglória és ördögszarvak', 'Angel halo and devil horns', '天使光环和恶魔角'),
        text: L(
          'Egy lebegő arany glória, amely a ritmusra felragyog, vagy apró piros szarvak izzó parázsfénnyel.',
          'A floating golden halo that shines brighter on the beat, or small red horns with a glowing ember light.',
          '一个随节拍更加闪耀的漂浮金色光环，或带有余烬般光芒的红色小角。',
        ),
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-04',
    title: L('Újdonságok a VAWES 1.4-ben', 'What’s new in VAWES 1.4', 'VAWES 1.4 新功能'),
    intro: L(
      'A számok mostantól bárhonnan áthúzhatók, simán és gördülékenyen. Íme, mi változott:',
      'Songs now drag from anywhere, smoothly and fluidly. Here’s what changed:',
      '现在可以从任何地方流畅地拖动歌曲。以下是更新内容：',
    ),
    features: [
      {
        icon: 'music',
        title: L('Húzd bárhonnan', 'Drag from anywhere', '随处拖动'),
        text: L(
          'Az Összes szám, a Keresés, az albumok, előadók, kedvencek, listák, a Főoldal és a profilok számai mind áthúzhatók egy listába.',
          'Songs in All tracks, Search, albums, artists, favourites, playlists, Home and profiles all drag straight into a playlist.',
          '“全部歌曲”、搜索、专辑、艺人、收藏、播放列表、首页和个人主页中的歌曲都可以直接拖入播放列表。',
        ),
      },
      {
        icon: 'library',
        title: L('Minden listád kéznél', 'Every playlist in reach', '所有播放列表触手可及'),
        text: L(
          'Húzás közben kicsúszik egy sáv az összes saját listáddal, nem csak az első néggyel.',
          'While you drag, a tray slides out with all your playlists, not just the first four.',
          '拖动时会滑出一个面板，显示你的所有播放列表，而不只是前四个。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Sima, folyékony mozgás', 'Smooth, fluid motion', '流畅自然的动画'),
        text: L(
          'A kártya lágyan követi a mozdulatot, berepül a listába, és a lista felvillan. Telefonon tartsd egy pillanatig az ujjad a számon.',
          'The card glides after you, flies into the playlist and the playlist lights up. On a phone, hold a song for a moment to pick it up.',
          '卡片会轻柔地跟随你，飞入播放列表并让它亮起。在手机上，按住歌曲片刻即可拿起。',
        ),
      },
      {
        icon: 'edit',
        title: L('Rendezés húzással', 'Sort by dragging', '拖动排序'),
        text: L(
          'Szerkesztéskor a sorok szétnyílnak, hogy lásd, hová kerül a szám, és az új sorrend azonnal megjelenik.',
          'In edit mode the rows slide apart to show where the song will land, and the new order shows up instantly.',
          '编辑时，各行会向两侧滑开，显示歌曲将放置的位置，新顺序会立即显示。',
        ),
      },
      {
        icon: 'queue',
        title: L('Okosabb lejátszási sor', 'A smarter queue', '更智能的播放队列'),
        text: L(
          'A sor ugyanígy rendezhető, és ha egy számot balra húzol, listához is adhatod.',
          'Reorder the queue the same way, and drag a song to the left to add it to a playlist.',
          '播放队列也能这样排序，把歌曲向左拖即可加入播放列表。',
        ),
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-04',
    title: L('Újdonságok a VAWES 1.3-ban', 'What’s new in VAWES 1.3', 'VAWES 1.3 新功能'),
    intro: L(
      'Teljesen új profilok és címkék. Íme, mi változott:',
      'All-new profiles and tags. Here’s what changed:',
      '全新的个人主页与标签。以下是更新内容：',
    ),
    features: [
      {
        icon: 'sparkle',
        title: L('Újrarajzolt profilok', 'Redrawn profiles', '重新设计的个人主页'),
        text: L(
          'Minden keret, aura, szegély és effekt új, prémium kinézetet kapott. A korábbi választásaid megmaradnak.',
          'Every frame, aura, border and effect has a new, premium look. Your earlier picks carry over.',
          '所有头像框、光环、边框和特效都焕然一新。你之前的选择会保留。',
        ),
      },
      {
        icon: 'plus',
        title: L('Sokkal több választék', 'Lots more to choose from', '更多选择'),
        text: L(
          'Minden csoport 10 új lehetőséget kapott: alakok, keretek, nevek, hátterek és színek.',
          'Every group has 10 new options: shapes, frames, names, backgrounds and colours.',
          '每个分类新增 10 个选项：形状、头像框、名字、背景和颜色。',
        ),
      },
      {
        icon: 'music',
        title: L('Zenére mozduló profil', 'Profiles that move to the music', '随音乐律动的主页'),
        text: L(
          'Sok effekt a zene ütemére lüktet, amit éppen hallgatsz.',
          'Many effects pulse with whatever you’re listening to.',
          '许多特效会随你正在听的音乐律动。',
        ),
      },
      {
        icon: 'shield',
        title: L('Profilcímkék', 'Profile tags', '个人主页标签'),
        text: L(
          'Tíz új, animált címke a neved mellett, mint a VIP, az ELŐADÓ vagy a TÁMOGATÓ.',
          'Ten new animated tags beside your name, like VIP, ARTIST and SUPPORTER.',
          '名字旁新增十个动态标签，如 VIP、艺术家和支持者。',
        ),
      },
      {
        icon: 'heart',
        title: L('Kiérdemelhető címkék', 'Tags you can earn', '可解锁的标签'),
        text: L(
          'Egy év után VETERÁN, 25 követővel FELTÖRŐ, 1000 lejátszás után ISMÉTLÉSEN, és még több.',
          'VETERAN after a year, RISING STAR at 25 followers, ON REPEAT after 1000 plays, and more.',
          '注册满一年获得“资深”，25 位关注者获得“新星”，播放 1000 次获得“循环中”，还有更多。',
        ),
      },
      {
        icon: 'check',
        title: L('Te döntöd el, mi látszik', 'You choose what shows', '由你决定显示哪些'),
        text: L(
          'Válaszd ki, melyik legfeljebb 3 címke látszódjon, a testreszabás Név lapján.',
          'Pick up to 3 tags to show, in the Name tab of the customizer.',
          '在自定义的“名称”页中，最多选择 3 个要显示的标签。',
        ),
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-03',
    title: L('Újdonságok a VAWES 1.2-ben', 'What’s new in VAWES 1.2', 'VAWES 1.2 新功能'),
    intro: L(
      'Még szebb hang, még szebb látvány. Íme, mi változott:',
      'Better sound, better looks. Here’s what changed:',
      '更好的音质，更美的界面。以下是更新内容：',
    ),
    features: [
      {
        icon: 'disc',
        title: L('Borító a háttérben', 'Cover art background', '封面背景'),
        text: L(
          'A szóló dal borítója átlátszik az üvegen. A beállításokban kikapcsolható.',
          'The playing song’s cover glows through the glass. Turn it off in Settings.',
          '正在播放歌曲的封面透过玻璃显现，可在设置中关闭。',
        ),
      },
      {
        icon: 'music',
        title: L('Átúsztatás', 'Crossfade', '淡入淡出'),
        text: L(
          'A dalok egymásba úsznak, 0–12 másodpercig.',
          'Songs blend into each other, from 0 to 12 seconds.',
          '歌曲之间平滑过渡，0–12 秒可调。',
        ),
      },
      {
        icon: 'queue',
        title: L('Hasonló dalok automatikusan', 'Autoplay similar songs', '自动播放相似歌曲'),
        text: L(
          'Ha elfogy a lista, a zene nem áll le: hasonló dalokkal folytatja.',
          'When the queue ends, the music keeps going with similar songs.',
          '播放列表结束后，自动继续播放相似歌曲。',
        ),
      },
      {
        icon: 'settings',
        title: L('Hangszínszabályzó', 'Equalizer', '均衡器'),
        text: L(
          'Mély, közép, magas, és kész beállítások, mint a Basszus vagy az Ének.',
          'Bass, mid and treble, plus presets like Bass boost and Vocal.',
          '低音、中音、高音调节，以及低音增强、人声等预设。',
        ),
      },
      {
        icon: 'miniPlayer',
        title: L('Mini lejátszó', 'Mini player', '迷你播放器'),
        text: L(
          'Kis, mindig felül lévő ablak, amíg mást csinálsz (Chrome, Edge).',
          'A small always-on-top window while you do other things (Chrome, Edge).',
          '置顶小窗口，边做别的边听（Chrome、Edge）。',
        ),
      },
      {
        icon: 'text',
        title: L('Szebb dalszövegek', 'Better lyrics', '更美的歌词'),
        text: L(
          'Nagyobb sorok, sodró kiemelés, és kattints egy sorra, hogy odaugorj.',
          'Bigger lines, a sweeping highlight, and click a line to jump there.',
          '更大的歌词、流动高亮，点击任意一行即可跳转。',
        ),
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-03',
    title: L('Újdonságok a VAWES 1.1-ben', 'What’s new in VAWES 1.1', 'VAWES 1.1 新功能'),
    intro: L(
      'Zenélj együtt a barátaiddal. Íme, mi változott:',
      'Music is better with friends. Here’s what changed:',
      '和好友一起听音乐。以下是更新内容：',
    ),
    features: [
      {
        icon: 'users',
        title: L('Barátok', 'Friends', '好友'),
        text: L(
          'Ha valaki visszakövet, barátok lesztek.',
          'Follow someone and when they follow back, you’re friends.',
          '互相关注即成为好友。',
        ),
      },
      {
        icon: 'music',
        title: L('Hallgasd vele', 'Listen along', '一起听'),
        text: L(
          'Csatlakozz egy barátodhoz, és ugyanazt halljátok, ugyanott.',
          'Join a friend and hear the same song at the same moment.',
          '加入好友，同步收听同一首歌。',
        ),
      },
      {
        icon: 'home',
        title: L('Barátok most', 'Friends listening now', '好友正在听'),
        text: L(
          'A főoldalon látod, ki mit hallgat épp.',
          'See on Home what your friends are playing right now.',
          '在首页查看好友正在播放的歌曲。',
        ),
      },
      {
        icon: 'search',
        title: L('Emberek a keresőben', 'People in Search', '搜索用户'),
        text: L(
          'Felhasználókat is találsz a keresésben.',
          'Search now finds people too, not just music.',
          '搜索现在也能找到用户。',
        ),
      },
      {
        icon: 'library',
        title: L('Összes szám', 'All songs', '全部歌曲'),
        text: L(
          'Minden dal egy helyen, rendezve és szűrhetően.',
          'Every song in one place, sortable and filterable.',
          '所有歌曲集中一处，可排序和筛选。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Folyékony üveg', 'Liquid glass', '液态玻璃'),
        text: L(
          'Fénytörő, élénkebb üveg mindenhol.',
          'A brighter, refractive glass look everywhere.',
          '更通透、带折射效果的全新玻璃外观。',
        ),
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-03',
    title: L('Üdv a VAWES 1.0-ban', 'Welcome to VAWES 1.0', '欢迎使用 VAWES 1.0'),
    intro: L(
      'Az első teljes kiadás. Íme, mi vár rád:',
      'Our first full release. Here’s what’s waiting for you:',
      '我们的首个正式版本。来看看有什么新内容：',
    ),
    features: [
      {
        icon: 'user',
        title: L('A profilod, a stílusod', 'Your profile, your style', '你的资料，你的风格'),
        text: L(
          'Keretek, kiegészítők, animált borítók és név effektek.',
          'Frames, accessories, animated banners and name effects.',
          '头像边框、配饰、动态横幅和名称特效。',
        ),
      },
      {
        icon: 'users',
        title: L('Kövess másokat', 'Follow people', '关注他人'),
        text: L(
          'Fedezd fel mások profilját és nyilvános lejátszási listáit.',
          'Discover other listeners’ profiles and public playlists.',
          '发现其他听众的个人资料和公开歌单。',
        ),
      },
      {
        icon: 'library',
        title: L('Közös lejátszási listák', 'Collaborative playlists', '协作歌单'),
        text: L(
          'Hívd meg a barátaidat, és szerkesszétek együtt.',
          'Invite friends and build playlists together.',
          '邀请好友一起编辑歌单。',
        ),
      },
      {
        icon: 'text',
        title: L('Dalszövegek', 'Lyrics', '歌词'),
        text: L(
          'Énekelj együtt a zenével, miközben szól.',
          'Sing along while the song plays.',
          '边听边跟着唱。',
        ),
      },
      {
        icon: 'edit',
        title: L('Témák és saját színek', 'Themes and custom colors', '主题与自定义颜色'),
        text: L(
          'Válassz témát, vagy keverd ki a saját színeidet.',
          'Pick a theme or mix your own colors.',
          '选择主题，或调出你自己的配色。',
        ),
      },
      {
        icon: 'sparkle',
        title: L('Karácsonyi hangulat', 'Christmas mood', '圣诞氛围'),
        text: L(
          'Hóesés, fényfüzér és ünnepi téma decemberben.',
          'Snowfall, string lights and a festive theme every December.',
          '每年十二月的飘雪、彩灯和节日主题。',
        ),
      },
    ],
  },
]

export const LATEST_RELEASE = RELEASES[0]

/** Compares "1.2.3"-style versions. Missing or bad values count as 0.0.0. */
export function compareVersions(a, b) {
  const parts = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(value ?? ''))
    return match ? match.slice(1).map(Number) : [0, 0, 0]
  }
  const [left, right] = [parts(a), parts(b)]
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] < right[index] ? -1 : 1
  }
  return 0
}

/** The release to show this user, or null if they've already seen the newest one. */
export function releaseToShow(lastSeenVersion, release = LATEST_RELEASE) {
  if (!release) return null
  return compareVersions(lastSeenVersion, release.version) < 0 ? release : null
}

export const pick = (text, language) => text?.[language] ?? text?.en ?? ''
