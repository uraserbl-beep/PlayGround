'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function loadChronoPulse() {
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
  const window = { addEventListener() {} };
  const context = {
    document,
    window,
    setInterval(callback, delay) { intervals.push({ callback, delay }); return intervals.length; },
  };
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const script = scripts.find((candidate) => candidate.includes('const AGENDA_CATEGORIES'));
  assert.ok(script, 'the ChronoPulse inline script should be present');
  vm.runInNewContext(`${script}\nthis.appState = state; this.runQuery = runQuery; this.shouldSearch = shouldSearch;`, context);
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

test('shouldSearch is defined, exported and triggers live search on weak archive matches or live news', () => {
  const { context } = loadChronoPulse();
  const shouldSearch = context.window.shouldSearch;
  assert.equal(typeof shouldSearch, 'function');
  assert.equal(shouldSearch(''), false);
  assert.equal(shouldSearch('   <b></b>  '), false);
  assert.equal(shouldSearch('merhaba nasılsın'), false);
  assert.equal(shouldSearch('Sanayi Devrimi tarihi'), false);
  assert.equal(shouldSearch('penisilin'), false);
  assert.equal(shouldSearch('Zorgonya imparatorluğu tarihi'), true);
  assert.equal(shouldSearch('bugün son dakika haberleri'), true);
  assert.equal(shouldSearch('latest gaming news'), true);
  assert.match(context.window.historyArchiveContext('penisilin'), /LOCAL HISTORY ARCHIVE CONTEXT[\s\S]*Penisilinin Keşfi/);
  assert.equal(context.window.historyArchiveContext('xqzv'), '');

  context.window.foverseLiveSearchIntent = (query) => /kur/i.test(query);
  assert.equal(shouldSearch('dolar kuru'), true);
  assert.equal(shouldSearch('Sanayi Devrimi tarihi'), false);
});

test('chat flow: cleanup, archive scan, live /api/search fallback and context merge are wired', () => {
  assert.match(html, /window\.foverseLiveSearchIntent=shouldSearch;/);
  assert.match(html, /\(numberedAgenda\|\|!shouldSearch\(q\)\)/);
  assert.match(html, /const needsSearch=!!resolvedNews\|\|shouldSearch\(effectiveQuery\)/);
  assert.match(html, /fetch\('\/api\/search'/);
  assert.match(html, /searchContext\+=window\.historyArchiveContext\(effectiveQuery\);try\{answer=await callGemini\(/);
  const mainIndex = html.indexOf('window.foverseLiveSearchIntent=shouldSearch;');
  const archiveIndex = html.indexOf('function shouldSearch(rawText)');
  assert.ok(mainIndex > 0 && archiveIndex > mainIndex, 'archive-aware shouldSearch must load after the live intent export');
});
