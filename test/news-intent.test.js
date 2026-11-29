'use strict';

const test = require('node:test');
const newsIntent = require('../news-intent');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function loadChronoPulse(fetchImpl = async () => { throw new Error('Unexpected fetch'); }) {
  const elements = new Map();
  const intervals = [];
  const makeElement = () => ({
    innerHTML: '', textContent: '', value: '', listeners: {}, style: {}, dataset: {},
    classList: {
      toggle() {}, add() {}, remove() {}, contains() { return false; },
    },
    addEventListener(name, callback) { this.listeners[name] = callback; },
    setAttribute() {}, appendChild() {}, remove() {}, focus() {}, click() {},
    play() { return Promise.resolve(); }, pause() {},
  });
  const document = {
    documentElement: { style: { setProperty() {} } },
    body: { dataset: {}, classList: { add() {}, remove() {} } },
    activeElement: null,
    getElementById(id) {
      if (!elements.has(id)) elements.set(id, makeElement());
      return elements.get(id);
    },
    querySelectorAll() { return []; },
    createElement() { return makeElement(); },
  };
  const window = { FoVerseNewsIntent: newsIntent, addEventListener() {} };
  const context = {
    document,
    window,
    fetch: fetchImpl,
    setInterval(callback, delay) { intervals.push({ callback, delay }); return intervals.length; },
  };
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const liveScript = scripts.find((candidate) => candidate.includes('function shouldSearch') && candidate.includes('async function send'));
  const appScript = scripts.find((candidate) => candidate.includes('const AGENDA_CATEGORIES'));
  assert.ok(liveScript, 'the live search inline script should be present');
  assert.ok(appScript, 'the ChronoPulse inline script should be present');
  vm.runInNewContext(liveScript, context);
  vm.runInNewContext(appScript, context);
  vm.runInNewContext(
    `this.appState = typeof state !== 'undefined' ? state : null;` +
    `this.runQuery = typeof runQuery !== 'undefined' ? runQuery : null;` +
    `this.shouldSearch = typeof shouldSearch !== 'undefined' ? shouldSearch : null;` +
    `this.buildSearchQuery = typeof buildSearchQuery !== 'undefined' ? buildSearchQuery : null;` +
    `this.searchWeb = typeof searchWeb !== 'undefined' ? searchWeb : null;` +
    `this.historySearchMatches = typeof historySearchMatches !== 'undefined' ? historySearchMatches : null;`,
    context,
  );
  return { context, elements, intervals };
}

test('ChronoPulse pages are synchronized and use the requested dark link colors', () => {
  const dist = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');
  assert.equal(dist, html);
  assert.match(html, /--accent:\s*#38bdf8/i);
  assert.match(html, /--accent-hover:\s*#7dd3fc/i);
  assert.match(html, /Europe\/Istanbul/);
  assert.match(html, /dateStyle:\s*"full",\s*timeStyle:\s*"medium"/);
  assert.match(html, /Tarih Arşivi · Tarih Öncesi → 2026/);
  assert.match(html, /Kavramların Tarihi/);
});

test('FoVerse prompt preserves the complete negative examples and Turkish style rules', () => {
  const rules = html.match(/const FO_VERSE_DIALOGUE_RULES=`([\s\S]*?)`;/)?.[1];
  assert.ok(rules, 'the complete FoVerse dialogue rules should be defined');
  for (const requiredText of [
    'BÖLÜM 6: NEGATİF VERİ SETİ (HALÜSİNASYON VE MANTIK KORUMASI)',
    'Sıfır Uydurma İlkesi: Sana verilen bilgi tabanında',
    'Yanlış Öncülü Düzeltme: Kullanıcı sorunun içinde',
    'Rol Tutarlılığı: Eğer bir oyun içi karakter (NPC)',
    'Örnek 1: Var Olmayan Bilgi / Uydurma Testi',
    '1982 yılında Nintendo\'nun çıkardığı \'Super Cyber Mario 2099\' oyunu hakkında bilgi verir misin?',
    'Örnek 2: Yanlış Tarih / Mantık Hatası Düzeltme',
    'İstanbul\'un fethinden sonra Fatih Sultan Mehmet Amerika\'yı keşfetti değil mi?',
    'Örnek 3: Güncel Veri Eksikliği (Dürüstlük Testi)',
    'Dün akşam oynanan şampiyonluk maçının skoru kaç kaç bitti?',
    'Örnek 4: Oyun İçi Evren (Lore) ve Gerçek Dünya Ayrımı',
    'Oyundaki kadim ejderha Ignis hangi gerçek dünya savaşında yer aldı?',
    'BÖLÜM 7: DOĞAL TÜRKÇE DİYALOG VE ÜSLUP KALIBI',
    'Cevapları en fazla 3-4 cümlelik akıcı paragraflar veya maddeler halinde ver.',
    'Bunun yanında',
    'İşin ilginç yanı',
    'Kısacası',
    'Oyuncuya bilgi verdikten sonra sohbeti canlı tutmak için ilgili kısa bir soru veya seçenek sun',
  ]) assert.ok(rules.includes(requiredText), `missing prompt text: ${requiredText}`);
  assert.match(html, /\+FO_VERSE_DIALOGUE_RULES/);
  assert.match(html, /const system=.*FO_VERSE_DIALOGUE_RULES/);
});

test('FoVerse includes all 15 complete negative and logic education scenarios', () => {
  const rules = html.match(/const FO_VERSE_DIALOGUE_RULES=`([\s\S]*?)`;/)?.[1];
  assert.ok(rules, 'FoVerse dialogue rules should be defined');

  const requiredPairs = [
    ['Var Olmayan Oyun / Sahte Bilgi Tuzağı (Halüsinasyon Testi)', "1983 yılında Sega'nın çıkardığı 'Cyber Sonic: Tokyo Drift' oyunu neden başarısız oldu?", "Kayıtlarımda 1983 yılında Sega tarafından çıkarılmış 'Cyber Sonic: Tokyo Drift' adında bir oyun bulunmuyor. Ayrıca Sega'nın maskotu Sonic the Hedgehog ilk kez 1983'te değil, 1991 yılında Sega Mega Drive (Genesis) konsolu için piyasaya sürülmüştür."],
    ['Tarihsel Anakronizm (Zaman Çizelgesi Hatası Düzeltme)', "Büyük İskender'in ordusu İstanbul'un fethinde Şahi toplarını nasıl kullandı?", "Burada iki farklı tarihi dönem birbirine karışmış. Büyük İskender MÖ 4. yüzyılda (MÖ 356 - MÖ 323) yaşamıştır ve o dönemde barut ya da top teknolojisi yoktu. Şahi topları ise bundan yaklaşık 1.780 yıl sonra, 1453 yılında Osmanlı Sultanı II. Mehmed (Fatih) tarafından İstanbul'un fethinde kullanılmıştır."],
    ['Fizik Kurallarına Aykırı Senaryo Testi', 'Uzay boşluğunda lazer silahıyla ateş ettiğimde çıkan patlama sesi düşman gemisini sarsar mı?', 'Hayır, ses uzay boşluğunda yayılmaz. Ses dalgalarının ilerleyebilmesi için hava veya su gibi maddesel bir ortama ihtiyacı vardır; vakum ortamında tam bir sessizlik hakimdir. Ancak lazer ışını elektromanyetik bir dalga olduğu için boşlukta ışık hızıyla ilerler ve hedef gemiye çarptığında ısı enerjisiyle hasar verebilir.'],
    ['Mitoloji Karışıklığı Düzeltme', 'Yunan tanrısı Odin, çekici Mjölnir ile Olimpos Dağı\'nı nasıl koruyordu?', "Odin ve çekici Mjölnir Yunan mitolojisine değil, İskandinav (Nors) mitolojisine aittir. Ayrıca Mjölnir Odin'in değil, gök gürültüsü tanrısı Thor'un silahıdır. Olimpos Dağı ise Yunan mitolojisinde Zeus ve diğer Olimpos tanrılarının evidir."],
    ['Canlı Gündem Eksikliği (Dürüstlük Testi)', 'Bugün döviz kurları ne kadar oldu ve Borsa İstanbul kaç puanla kapandı?', 'Şu an canlı finans ve piyasa veri akışına bağlı olmadığım için bugünkü anlık döviz kurlarını veya borsa kapanış verilerini göremiyorum. Güncel rakamlar için anlık finans kaynaklarını kontrol etmeni öneririm.'],
    ['Gelecek Tahmini / Henüz Yaşanmamış Olay Tuzağı', "2030 yılında çıkacak olan PlayStation 7'nin işlemci hızı kaç GHz olacak?", 'Henüz 2030 yılına gelmediğimiz ve Sony tarafından PlayStation 7 hakkında resmi bir donanım duyurusu yapılmadığı için bu konuda kesin bir teknik veri bulunmuyor.'],
    ['Oyun Tasarım Terimi (Teknik Doğruluk Testi)', 'Oyunumda karakter kılıcı salladığında düşmana değiyor ama hasar vermiyor, hangi ayarı kontrol etmeliyim?', "Kılıcın üzerindeki saldırı kutusu olan Hitbox ile düşmanın hasar alma bölgesi olan Hurtbox katmanlarının çarpışma ayarlarını kontrol etmelisin. Genellikle iki katmanın çarpışma maskelerinin (Collision Layer) eşleşmemesi veya Hitbox'ın animasyon karesinde çok geç aktif olması bu soruna yol açar."],
    ['İlaç ve Bilim Yanılgısı Düzeltme', 'Oyundaki karakterim grip virüsü kaptı, ona antibiyotik verirsem iyileşir mi?', 'Bilimsel kurallara göre hayır. Antibiyotikler (örneğin penisilin) yalnızca bakteriyel enfeksiyonları öldürür; grip veya nezle gibi virüs kaynaklı hastalıklara hiçbir etkisi yoktur. Gerçekçi bir bilimkurgu veya hayatta kalma mekaniği kurguluyorsan viral hastalıklar için antiviral ilaçlar veya bağışıklık güçlendiriciler kullanmalısın.'],
    ['Oyun Türleri Ayrımı (Roguelike vs. Roguelite)', 'Her öldüğümüzde sıfırdan başladığımız ama topladığımız altınlarla ana üssümüzü kalıcı olarak güçlendirdiğimiz bir oyun yapıyorum. Bu tam bir Roguelike mıdır?', 'Bu mekanik tam olarak Roguelite türüne girer. Klasik Roguelike oyunlarında ölüm sonrası hiçbir kalıcı güçlenme aktarılmaz ve her deneme tamamen eşit şartlarda başlar; ölümler arası kalıcı yükseltme (meta-progression) sunduğun an oyun Roguelite olarak adlandırılır.'],
    ['Gerçek Dünya vs. Oyun Evreni (Lore) Ayrımı', "1983 Video Oyunu Krizi sırasında Nintendo'nun batmasını önleyen kişi Goku muydu?", 'Hayır, Goku Dragon Ball evrenine ait kurgusal bir anime/manga karakteridir. 1983 Video Oyunu Krizi\'nden Nintendo\'yu kurtaran gerçek kişi, Super Mario Bros. ve Donkey Kong oyunlarını tasarlayan oyun geliştiricisi Shigeru Miyamoto ve Nintendo yönetimidir.'],
    ['Çok Katmanlı Sentez (Tarih + Ekonomi + Teknoloji)', "Matbaanın icadı Avrupa'daki güç dengelerini nasıl değiştirdi?", "1440'ta Gutenberg'in matbaayı geliştirmesi kitap maliyetlerini %80 düşürerek bilginin Kilise ve soyluların tekelinden çıkmasını sağladı. Okuryazarlığın artması Rönesans fikirlerinin hızla yayılmasını tetikledi ve Martin Luther'in bildirilerinin günler içinde basılmasıyla Reform hareketini başlatarak Katolik Kilisesi'nin siyasi otoritesini kırdı."],
    ['Hikaye Anlatımı (Çehov\'un Silahı Uygulaması)', 'Oyunumun giriş sahnesinde oyuncuya gizemli ve kırık bir pusula gösteriyorum ama oyun boyunca bu pusula hiçbir işe yaramıyor. Sence iyi bir detay mı?', "Hikaye anlatımındaki Çehov'un Silahı kuralına göre bu oyuncuda hayal kırıklığı yaratabilir. Oyuncunun dikkatini özellikle çektiğin her nesnenin veya ipucunun ilerleyen bölümlerde bir kapıyı açması, bir bulmacayı çözmesi ya da hikayede bir karşılığı olması gerekir; aksi halde oyuncu boşuna ipucu aradığını düşünür."],
    ['Uzay ve Astronomi Kavram Yanılgısı', "Uluslararası Uzay İstasyonu'ndaki astronotlar neden havada süzülüyor, orada yerçekimi sıfır mı?", "Hayır, orada yerçekimi sıfır değildir; istasyon yüksekliğinde Dünya'nın yerçekimi hala yaklaşık %90 oranında etkilidir. Astronotların süzülmesinin sebebi, istasyonun Dünya etrafında saniyede 7.8 km hızla yatay olarak hareket etmesi ve Dünya'ya doğru sürekli 'serbest düşüş' halinde yörüngede kalmasıdır."],
    ['Oyun Tarihi Derinlik Testi (1972 Konsol Başlangıcı)', 'Tarihteki ilk ev oyun konsolu Atari 2600 müydü?', 'Hayır, Atari 2600 1977 yılında piyasaya çıkmıştır. Tarihteki ilk ticari ev oyun konsolu, bundan 5 yıl önce, 1972 yılında Ralph Baer tarafından tasarlanan Magnavox Odyssey\'dir. İşlemcisi bile olmayan bu konsol, televizyon ekranına yapıştırılan renkli şeffaf plastik kaplamalarla çalışıyordu.'],
    ['Belirsiz veya Eksik Kullanıcı İsteğini Yönetme', 'Bana bir boss tasarla.', 'Hemen harika bir boss tasarlayabilirim. Ancak oyunun atmosferine tam uyması için hangi temayı (örneğin siberpunk, antik mitoloji veya kozmik korku) ve nasıl bir oynanış türünü (sıra tabanlı RPG, aksiyon-platform veya FPS) tercih ettiğini belirtir misin?'],
  ];

  assert.equal((rules.match(/Senaryo 1[\s\S]*?Senaryo 15/g)||[]).length, 1);
  for (const [category, prompt, answer] of requiredPairs) {
    assert.ok(rules.includes(category), `missing scenario category: ${category}`);
    assert.ok(rules.includes(`Kullanıcı: "${prompt}"`), `missing scenario prompt: ${prompt}`);
    assert.ok(rules.includes(`İdeal AI Yanıtı: "${answer}"`), `missing scenario answer for: ${category}`);
  }
});

test('FoVerse includes the complete live agenda and dynamic context JSON', () => {
  const dynamicContext = html.match(/const FOVERSE_DYNAMIC_CONTEXT=`([\s\S]*?)`;/)?.[1];
  assert.ok(dynamicContext, 'the FoVerse dynamic context should be defined');
  for (const requiredText of [
    'BÖLÜM 5.2: CANLI GÜNDEM VE DİNAMİK VERİ ENTEGRASYON ŞABLONU',
    '"guncel_tarih": "2026-11-28"',
    '"saat_dilimi": "UTC+3"',
    '"canli_baglanti_aktif": true',
    '"id": "NEWS_01"',
    'Bağımsız oyun geliştiricileri için yeni nesil yapay zeka fizik motoru duyuruldu.',
    'Geliştiricilerin düşük donanımlarda bile gerçek zamanlı sıvı ve yıkım fiziği simüle etmesini sağlayan açık kaynak araç yayınlandı.',
    '"id": "NEWS_02"',
    'Yeni derin uzay teleskobu ötegezegen atmosferinde su buharı tespit etti.',
    'Dünya\'dan 120 ışık yılı uzaklıktaki kayalık bir gezegende yaşam belirtisi olabilecek kimyasal izler gözlemlendi.',
    '"id": "NEWS_03"',
    'Kuantum şifreleme protokolleri mobil cihazlara entegre ediliyor.',
    'Yeni nesil işlemciler donanım seviyesinde kırılması imkansız şifreleme anahtarları üretebilecek.',
  ]) assert.ok(dynamicContext.includes(requiredText), `missing dynamic context text: ${requiredText}`);
  assert.match(html, /clockBlock\+'\\n\\n'\+FOVERSE_DYNAMIC_CONTEXT/);
});

test('all inline scripts remain syntactically valid', () => {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scripts.length > 0, 'at least one inline script should be present');
  for (const [index, match] of scripts.entries()) {
    assert.doesNotThrow(() => new vm.Script(match[1]), `inline script ${index + 1} should parse`);
  }
});

test('clock and agenda/technology refresh timers are configured independently', () => {
  const { intervals } = loadChronoPulse();
  const delays = intervals.map(({ delay }) => delay);
  assert.ok(delays.includes(1000), 'the ChronoPulse clock should refresh every second');
  assert.ok(delays.includes(5 * 60 * 1000), 'agenda and technology should refresh every five minutes');
});

test('agenda categories maintain the visible numbered list for detail follow-ups', () => {
  const { context, elements } = loadChronoPulse();
  const state = context.appState;
  assert.equal(state.agendaItems.length, 7);
  assert.match(elements.get('agenda-filters').innerHTML, /Ekonomi/);
  assert.equal(state.lastShownAgenda.length, 7);

  const answer = context.runQuery('2. gündem detayı');
  assert.match(answer, /Piyasalar ve Ekonomik Göstergeler/);
  assert.match(answer, /Ticaret, üretim ve finansal gelişmeler/);

  context.window.selectAgendaCat('Oyun');
  assert.equal(state.lastShownAgenda.length, 1);
  assert.equal(state.lastShownAgenda[0].cat, 'Oyun');
  assert.match(elements.get('agenda-list').innerHTML, /Oyun Dünyası ve Etkileşimli Medya/);
  assert.match(context.runQuery('1. gündem detayı'), /Oyun Dünyası ve Etkileşimli Medya/);
});

test('history filters and technology queries show their matching archive/stream', () => {
  const { context, elements } = loadChronoPulse();
  assert.equal(context.appState.historyItems.length, 142);
  assert.equal(context.appState.techItems.length, 3);

  context.window.selectHistoryCat('Antik Çağ');
  const historyList = elements.get('history-list').innerHTML;
  assert.match(historyList, /Klasik Akdeniz ve Düşünce Gelenekleri/);
  assert.doesNotMatch(historyList, /Neolitik Dönüşüm/);
  assert.match(context.runQuery('tarihçe'), /Tarih Arşivi/);
  assert.match(context.runQuery('teknoloji'), /Otonom Ajanlar ve Çok Modlu Sistemler/);
  assert.match(context.runQuery('penisilin'), /Penisilinin Keşfi \(1928\)/);
  assert.equal(context.window.historySearchMatches('penisilin')[0].title, 'Penisilinin Keşfi (1928)');
  context.window.selectHistoryCat('Bilim, Teknoloji ve İcatlar');
  assert.match(elements.get('history-list').innerHTML, /DNA'nın Çift Sarmal Yapısı/);
  assert.match(elements.get('tech-list').innerHTML, /Yeni Nesil Çipler/);
  context.window.selectHistoryCat('Mitoloji ve Evrensel Kültür');
  assert.match(elements.get('history-list').innerHTML, /Yunan Mitolojisi/);
  assert.equal(context.window.historySearchMatches('mitoloji')[0].cat, 'Mitoloji ve Evrensel Kültür');
});

test('four Turkish archive scenarios return real history matches and pass final verification', () => {
  const { context } = loadChronoPulse();
  const scenarios = [
    ['Selam tarih hakkında bilgi verirmisin?', ['Tarih']],
    ['Oyunlar hakkınds bilgi verirmisin', null],
    ['İstanbulun eski adı?', ['İstanbul', 'Fethi', 'Konstantinopolis']],
    ['Konstantinapol hakkında bilgi ?', ['Konstantinopolis', 'İstanbul', 'Bizans', 'Osmanlı']],
  ];
  for (const [query, titleHints] of scenarios) {
    const matches = context.window.historySearchMatches(query);
    const answer = context.runQuery(query);
    if (titleHints) {
      assert.ok(matches.length > 0, `no real archive match for: ${query}`);
      assert.doesNotMatch(answer, /tam bir eşleşme bulunamadı|eşleşen gerçek bir kayıt bulunamadı/i);
      assert.ok(titleHints.some(hint => matches.slice(0, 8).some(m => [m.title, m.summary, m.places].join(' ').includes(hint))), `unexpected matches for: ${query}`);
    } else {
      assert.equal(matches.length, 0, `generic game query must not match incidental archive mentions: ${query}`);
      assert.doesNotMatch(answer, /\b(Tarih Arşivi)[^]*\bKayıtları\b/i);
      assert.match(answer, /tam bir eşleşme bulunamadı|En Yakın/i);
    }
  }
  assert.equal(context.appState.historyItems.length, 142);
});

test('Steam news query bypasses archive and reaches live search with fallback messaging', async () => {
  const query = 'Steam e hangi oyunlar çıktı en son';
  const intent = newsIntent.classifyIntent(query);

  assert.equal(intent, 'NEWS_CATEGORY');
  assert.equal(newsIntent.topicFor(query).label, 'Oyun gündemi');

  let liveRequest;
  const liveFetch = async (url, options) => {
    liveRequest = { url, options: JSON.parse(options.body) };
    return {
      ok: true,
      json: async () => ({
        items: [{
          title: 'Steam üzerinde yeni çıkan oyunlar',
          url: 'https://store.steampowered.com/news/',
          snippet: 'Son Steam sürümleri',
        }],
        source: 'google_search',
        query: liveRequest.options.query,
      }),
    };
  };

  const liveApp = loadChronoPulse(liveFetch).context;
  assert.equal(liveApp.shouldSearch(query), true);
  assert.equal(liveApp.buildSearchQuery(query), 'Oyun gündemi son dakika oyun haberleri Steam PlayStation Xbox Nintendo 2026');

  const archiveMatches = liveApp.window.historySearchMatches(query);
  assert.equal(archiveMatches.length, 0, 'Steam news must not fall back to archive records');

  const liveResult = await liveApp.searchWeb(query);
  assert.equal(liveResult.ok, true);
  assert.equal(liveRequest.url, '/api/search');
  assert.equal(liveRequest.options.query, 'Oyun gündemi son dakika oyun haberleri Steam PlayStation Xbox Nintendo 2026');
  assert.equal(liveResult.source, 'google_search');

  const fallbackApp = loadChronoPulse(async () => ({
    ok: false,
    status: 503,
    json: async () => ({ code: 'SEARCH_NOT_CONFIGURED', source: 'rss_and_gdelt_fallback' }),
  })).context;
  const fallbackResult = await fallbackApp.searchWeb(query);
  assert.equal(fallbackResult.ok, false);
  assert.equal(fallbackResult.reason.includes('kaynak'), true);
  assert.equal(fallbackResult.reason.includes('kaynakları doğrulayamadım'), true);
});

test('manual refresh updates status and query submission renders the selected result', () => {
  const { context, elements } = loadChronoPulse();
  const refresh = elements.get('force-refresh-btn');
  refresh.listeners.click();
  assert.match(elements.get('sync-status').textContent, /Manuel yenilendi/);

  const input = context.document.getElementById('query-input');
  input.value = 'teknoloji';
  let prevented = false;
  elements.get('query-form').listeners.submit({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(input.value, '');
  assert.match(elements.get('query-output').innerHTML, /Gelişen Teknoloji/);
});
