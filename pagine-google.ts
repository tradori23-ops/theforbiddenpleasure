// Edge Function: pagine-google  (v308, le pagine dei fumetti per Google)
// v308: per i fumetti creati con «Crea il PDF», anche «Pagina per pagina»: la descrizione di ogni pagina
//       (tabella lux_descrizioni, file pdf_v308.sql), in italiano sulla pagina italiana e in inglese sulle altre.
// La chiama il sito, solo per chi amministra (Amministra › Statistiche › «Pagine per Google», e da sola dopo
// che salvi un fumetto o un capitolo). Crea nel repository GitHub, in un solo salvataggio:
//   - una pagina vera per ogni fumetto: fumetti/<nome>/ in italiano e fumetti/<lingua>/<nome>/ nelle altre
//     13 lingue del sito (copertina, trama, personaggio, capitoli, il tasto «Leggi» che apre il fumetto sul sito);
//   - l'elenco di tutti i fumetti: fumetti/ (e fumetti/<lingua>/);
//   - la mappa del sito per Google (sitemap.xml): le pagine del sito, i fumetti e gli articoli del blog.
// Le pagine si leggono anche senza JavaScript, così i motori di ricerca le capiscono subito.
// Salva solo se qualcosa è cambiato; le pagine dei fumetti tolti o rinominati si cancellano (solo dentro fumetti/).
// Non entrano: i fumetti 18+, i capitoli in programma o nel cestino, i personaggi nascosti.
//
// Solo l'amministratore la può usare: lo controlla chiedendo al database (is_site_admin) con l'accesso di chi la chiama.
// Il catalogo si legge con la chiave pubblica del sito, cioè si vede quello che vede chiunque.
//
// Variabili d'ambiente (Supabase → Edge Functions → Secrets):
// - GITHUB_TOKEN   la stessa delle altre anteprime (generate-preview-page, generate-blog-preview)
// SUPABASE_URL e SUPABASE_ANON_KEY le mette Supabase da solo.
// «Verify JWT» (verifica JWT): acceso, com'è su Supabase (il sito la chiama con l'accesso di chi amministra;
// il controllo di chi amministra lo fa comunque la funzione).

const SITE_URL = 'https://noxmorningstar.com';
const GITHUB_OWNER = 'tradori23-ops';
const GITHUB_REPO = 'theforbiddenpleasure';
const GITHUB_API = 'https://api.github.com';
const VERSION = 308;
const BRAND = 'LUX COMICS & MEDUSA COMICS';

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const LANGS = ['it', 'en', 'es', 'fr', 'de', 'pt', 'ru', 'zh', 'ja', 'hi', 'bn', 'ar', 'pnb', 'ro'];
const RTL: Record<string, boolean> = { ar: true, pnb: true };
const LOCALE: Record<string, string> = {
  it: 'it-IT', en: 'en-GB', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', ru: 'ru-RU', zh: 'zh-CN', ja: 'ja-JP',
  hi: 'hi-IN', bn: 'bn-BD', ar: 'ar', pnb: 'pa-Arab-PK', ro: 'ro-RO',
};
const OG_LOCALE: Record<string, string> = {
  it: 'it_IT', en: 'en_GB', es: 'es_ES', fr: 'fr_FR', de: 'de_DE', pt: 'pt_BR', ru: 'ru_RU', zh: 'zh_CN', ja: 'ja_JP',
  hi: 'hi_IN', bn: 'bn_BD', ar: 'ar_AR', pnb: 'pa_PK', ro: 'ro_RO',
};
// i codici per Google (hreflang): il panjabi del Pakistan si scrive pa-PK
const HREFLANG: Record<string, string> = {
  it: 'it', en: 'en', es: 'es', fr: 'fr', de: 'de', pt: 'pt-BR', ru: 'ru', zh: 'zh-CN', ja: 'ja', hi: 'hi', bn: 'bn',
  ar: 'ar', pnb: 'pa-PK', ro: 'ro',
};
const LANG_NAME: Record<string, string> = {
  it: 'Italiano', en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', ru: 'Русский', zh: '中文',
  ja: '日本語', hi: 'हिन्दी', bn: 'বাংলা', ar: 'العربية', pnb: 'پنجابی', ro: 'Română',
};

// i testi delle pagine, nelle 14 lingue del sito
const T: Record<string, Record<string, string>> = {
  it: { all: 'Tutti i fumetti', home: 'Home', read: 'Leggi', first: 'Leggi dal primo capitolo', latest: 'Leggi l’ultimo capitolo',
    chapters: 'Capitoli', chapterN: 'Capitolo {n}', story: 'La storia', last: 'Ultima uscita', sale: 'In vendita', donor: 'Solo per chi dona',
    more: 'Altre storie di {name}', english: 'Le tavole sono in inglese; il sito si legge in 14 lingue.',
    intro: 'Le storie di LUX COMICS & MEDUSA COMICS, sigillo per sigillo: Lucifer, Lilith, Lucifera, Lucio e gli altri. Ogni fumetto ha la sua pagina; si legge sul sito.',
    site: 'Vai al sito', lang: 'Lingua', crumbs: 'Percorso', privacy: 'Privacy', terms: 'Regole del sito', library: 'Schedario',
    desc: '{title}: un fumetto di LUX COMICS & MEDUSA COMICS con {name}.', count: 'Capitoli: {n}', collab: 'In collaborazione con {names}',
    collabs: 'Collaboratori', empty: 'I fumetti arrivano presto.' },
  en: { all: 'All comics', home: 'Home', read: 'Read', first: 'Start from chapter 1', latest: 'Read the latest chapter',
    chapters: 'Chapters', chapterN: 'Chapter {n}', story: 'The story', last: 'Latest release', sale: 'On sale', donor: 'Donors only',
    more: 'More stories with {name}', english: 'The comics are in English; the site is available in 14 languages.',
    intro: 'The stories of LUX COMICS & MEDUSA COMICS, seal by seal: Lucifer, Lilith, Lucifera, Lucio and more. Every comic has its own page; you read it on the site.',
    site: 'Go to the site', lang: 'Language', crumbs: 'Breadcrumb', privacy: 'Privacy', terms: 'Site rules', library: 'Index',
    desc: '{title}: a comic by LUX COMICS & MEDUSA COMICS featuring {name}.', count: 'Chapters: {n}', collab: 'In collaboration with {names}',
    collabs: 'Collaborators', empty: 'The comics are coming soon.' },
  es: { all: 'Todos los cómics', home: 'Inicio', read: 'Leer', first: 'Empieza por el capítulo 1', latest: 'Lee el último capítulo',
    chapters: 'Capítulos', chapterN: 'Capítulo {n}', story: 'La historia', last: 'Último lanzamiento', sale: 'A la venta', donor: 'Solo para quien dona',
    more: 'Más historias de {name}', english: 'Los cómics están en inglés; el sitio está en 14 idiomas.',
    intro: 'Las historias de LUX COMICS & MEDUSA COMICS, sello a sello: Lucifer, Lilith, Lucifera, Lucio y más. Cada cómic tiene su página; se lee en el sitio.',
    site: 'Ir al sitio', lang: 'Idioma', crumbs: 'Ruta', privacy: 'Privacidad', terms: 'Normas del sitio', library: 'Índice',
    desc: '{title}: un cómic de LUX COMICS & MEDUSA COMICS con {name}.', count: 'Capítulos: {n}', collab: 'En colaboración con {names}',
    collabs: 'Colaboradores', empty: 'Los cómics llegan pronto.' },
  fr: { all: 'Toutes les BD', home: 'Accueil', read: 'Lire', first: 'Commencer au chapitre 1', latest: 'Lire le dernier chapitre',
    chapters: 'Chapitres', chapterN: 'Chapitre {n}', story: 'L’histoire', last: 'Dernière sortie', sale: 'En vente', donor: 'Réservé aux donateurs',
    more: 'D’autres histoires avec {name}', english: 'Les planches sont en anglais ; le site existe en 14 langues.',
    intro: 'Les histoires de LUX COMICS & MEDUSA COMICS, sceau par sceau : Lucifer, Lilith, Lucifera, Lucio et d’autres. Chaque BD a sa page ; elle se lit sur le site.',
    site: 'Aller sur le site', lang: 'Langue', crumbs: 'Fil d’Ariane', privacy: 'Confidentialité', terms: 'Règles du site', library: 'Index',
    desc: '{title} : une BD de LUX COMICS & MEDUSA COMICS avec {name}.', count: 'Chapitres : {n}', collab: 'En collaboration avec {names}',
    collabs: 'Collaborateurs', empty: 'Les BD arrivent bientôt.' },
  de: { all: 'Alle Comics', home: 'Startseite', read: 'Lesen', first: 'Ab Kapitel 1 lesen', latest: 'Neuestes Kapitel lesen',
    chapters: 'Kapitel', chapterN: 'Kapitel {n}', story: 'Die Geschichte', last: 'Neueste Ausgabe', sale: 'Im Verkauf', donor: 'Nur für Spender',
    more: 'Weitere Geschichten mit {name}', english: 'Die Comics sind auf Englisch; die Website gibt es in 14 Sprachen.',
    intro: 'Die Geschichten von LUX COMICS & MEDUSA COMICS, Siegel für Siegel: Lucifer, Lilith, Lucifera, Lucio und mehr. Jeder Comic hat seine eigene Seite; gelesen wird auf der Website.',
    site: 'Zur Website', lang: 'Sprache', crumbs: 'Navigationspfad', privacy: 'Datenschutz', terms: 'Regeln der Website', library: 'Index',
    desc: '{title}: ein Comic von LUX COMICS & MEDUSA COMICS mit {name}.', count: 'Kapitel: {n}', collab: 'In Zusammenarbeit mit {names}',
    collabs: 'Mitwirkende', empty: 'Die Comics kommen bald.' },
  pt: { all: 'Todos os quadrinhos', home: 'Início', read: 'Ler', first: 'Comece pelo capítulo 1', latest: 'Leia o último capítulo',
    chapters: 'Capítulos', chapterN: 'Capítulo {n}', story: 'A história', last: 'Último lançamento', sale: 'À venda', donor: 'Só para quem doa',
    more: 'Mais histórias com {name}', english: 'Os quadrinhos estão em inglês; o site está em 14 idiomas.',
    intro: 'As histórias da LUX COMICS & MEDUSA COMICS, selo por selo: Lucifer, Lilith, Lucifera, Lucio e outros. Cada quadrinho tem sua página; a leitura é no site.',
    site: 'Ir para o site', lang: 'Idioma', crumbs: 'Caminho', privacy: 'Privacidade', terms: 'Regras do site', library: 'Acervo',
    desc: '{title}: um quadrinho da LUX COMICS & MEDUSA COMICS com {name}.', count: 'Capítulos: {n}', collab: 'Em colaboração com {names}',
    collabs: 'Colaboradores', empty: 'Os quadrinhos chegam em breve.' },
  ru: { all: 'Все комиксы', home: 'Главная', read: 'Читать', first: 'Читать с первой главы', latest: 'Читать последнюю главу',
    chapters: 'Главы', chapterN: 'Глава {n}', story: 'История', last: 'Последний выпуск', sale: 'В продаже', donor: 'Только для поддержавших',
    more: 'Другие истории: {name}', english: 'Комиксы на английском; сайт доступен на 14 языках.',
    intro: 'Истории LUX COMICS & MEDUSA COMICS, печать за печатью: Lucifer, Lilith, Lucifera, Lucio и другие. У каждого комикса своя страница; читать — на сайте.',
    site: 'Перейти на сайт', lang: 'Язык', crumbs: 'Навигация', privacy: 'Конфиденциальность', terms: 'Правила сайта', library: 'Картотека',
    desc: '{title} — комикс LUX COMICS & MEDUSA COMICS. Персонаж: {name}.', count: 'Глав: {n}', collab: 'Совместно с: {names}',
    collabs: 'Соавторы', empty: 'Комиксы скоро появятся.' },
  zh: { all: '全部漫画', home: '首页', read: '阅读', first: '从第 1 章开始读', latest: '阅读最新一章',
    chapters: '章节', chapterN: '第 {n} 章', story: '故事简介', last: '最新更新', sale: '在售', donor: '仅限捐赠者',
    more: '{name} 的更多故事', english: '漫画为英文；网站支持 14 种语言。',
    intro: 'LUX COMICS & MEDUSA COMICS 的故事，一枚印记接一枚：Lucifer、Lilith、Lucifera、Lucio 等。每部漫画都有自己的页面，在网站上阅读。',
    site: '前往网站', lang: '语言', crumbs: '导航路径', privacy: '隐私', terms: '网站规则', library: '作品库',
    desc: '{title}：LUX COMICS & MEDUSA COMICS 出品的漫画，主角 {name}。', count: '章节：{n}', collab: '合作：{names}',
    collabs: '合作者', empty: '漫画即将上线。' },
  ja: { all: 'すべてのコミック', home: 'ホーム', read: '読む', first: '第1話から読む', latest: '最新話を読む',
    chapters: 'エピソード', chapterN: '第{n}話', story: 'あらすじ', last: '最新話', sale: '販売中', donor: '寄付者限定',
    more: '{name}のほかの物語', english: '作品は英語です。サイトは14の言語で読めます。',
    intro: 'LUX COMICS & MEDUSA COMICSの物語を、紋章ごとに。Lucifer、Lilith、Lucifera、Lucioほか。作品ごとにページがあり、サイトで読めます。',
    site: 'サイトへ', lang: '言語', crumbs: 'パンくずリスト', privacy: 'プライバシー', terms: 'サイトのルール', library: '書庫',
    desc: '{title}：{name}が登場するLUX COMICS & MEDUSA COMICSのコミック。', count: '話数：{n}', collab: 'コラボレーション：{names}',
    collabs: 'コラボレーター', empty: 'コミックはまもなく公開されます。' },
  hi: { all: 'सभी कॉमिक्स', home: 'होम', read: 'पढ़ें', first: 'पहले अध्याय से पढ़ें', latest: 'नया अध्याय पढ़ें',
    chapters: 'अध्याय', chapterN: 'अध्याय {n}', story: 'कहानी', last: 'नई रिलीज़', sale: 'बिक्री पर', donor: 'सिर्फ़ दान करने वालों के लिए',
    more: '{name} की और कहानियाँ', english: 'कॉमिक्स अंग्रेज़ी में हैं; साइट 14 भाषाओं में है।',
    intro: 'LUX COMICS & MEDUSA COMICS की कहानियाँ, हर मुहर के साथ: Lucifer, Lilith, Lucifera, Lucio और भी। हर कॉमिक का अपना पेज है; पढ़ना साइट पर होता है।',
    site: 'साइट पर जाएँ', lang: 'भाषा', crumbs: 'रास्ता', privacy: 'प्राइवेसी', terms: 'साइट के नियम', library: 'कैटलॉग',
    desc: '{title}: LUX COMICS & MEDUSA COMICS का कॉमिक, {name} के साथ।', count: 'अध्याय: {n}', collab: 'सहयोग: {names}',
    collabs: 'सहयोगी', empty: 'कॉमिक्स जल्द आ रहे हैं।' },
  bn: { all: 'সব কমিকস', home: 'হোম', read: 'পড়ুন', first: 'প্রথম অধ্যায় থেকে পড়ুন', latest: 'সর্বশেষ অধ্যায় পড়ুন',
    chapters: 'অধ্যায়', chapterN: 'অধ্যায় {n}', story: 'গল্প', last: 'সর্বশেষ প্রকাশ', sale: 'বিক্রি হচ্ছে', donor: 'শুধু দাতাদের জন্য',
    more: '{name}-এর আরও গল্প', english: 'কমিকসগুলো ইংরেজিতে; সাইটটি ১৪টি ভাষায়।',
    intro: 'LUX COMICS & MEDUSA COMICS-এর গল্প, প্রতিটি সিলমোহর ধরে: Lucifer, Lilith, Lucifera, Lucio এবং আরও। প্রতিটি কমিকসের নিজস্ব পাতা আছে; পড়া হয় সাইটে।',
    site: 'সাইটে যান', lang: 'ভাষা', crumbs: 'পথ', privacy: 'গোপনীয়তা', terms: 'সাইটের নিয়ম', library: 'ক্যাটালগ',
    desc: '{title}: LUX COMICS & MEDUSA COMICS-এর কমিকস, {name}-কে নিয়ে।', count: 'অধ্যায়: {n}', collab: 'সহযোগিতায়: {names}',
    collabs: 'সহযোগীরা', empty: 'কমিকস শিগগিরই আসছে।' },
  ar: { all: 'كل القصص المصوّرة', home: 'الرئيسية', read: 'قراءة', first: 'القراءة من الفصل الأول', latest: 'قراءة أحدث فصل',
    chapters: 'الفصول', chapterN: 'الفصل {n}', story: 'القصة', last: 'أحدث إصدار', sale: 'معروض للبيع', donor: 'للمتبرعين فقط',
    more: 'قصص أخرى مع {name}', english: 'القصص المصوّرة باللغة الإنجليزية، والموقع متاح بـ14 لغة.',
    intro: 'قصص LUX COMICS & MEDUSA COMICS، ختمًا بعد ختم: Lucifer وLilith وLucifera وLucio وغيرهم. لكل قصة مصوّرة صفحتها، والقراءة على الموقع.',
    site: 'الانتقال إلى الموقع', lang: 'اللغة', crumbs: 'مسار التنقل', privacy: 'الخصوصية', terms: 'قواعد الموقع', library: 'الفهرس',
    desc: '{title}: قصة مصوّرة من LUX COMICS & MEDUSA COMICS مع {name}.', count: 'الفصول: {n}', collab: 'بالتعاون مع {names}',
    collabs: 'المتعاونون', empty: 'القصص المصوّرة قادمة قريبًا.' },
  pnb: { all: 'سارے کامکس', home: 'مکھ صفحہ', read: 'پڑھو', first: 'پہلے باب توں پڑھو', latest: 'نواں باب پڑھو',
    chapters: 'باب', chapterN: 'باب {n}', story: 'کہانی', last: 'نویں رلیز', sale: 'وکری لئی', donor: 'صرف دان کرن والیاں لئی',
    more: '{name} دیاں ہور کہانیاں', english: 'کامکس انگریزی وچ نیں؛ سائٹ 14 بولیاں وچ اے۔',
    intro: 'LUX COMICS & MEDUSA COMICS دیاں کہانیاں، ہر مہر نال: Lucifer، Lilith، Lucifera، Lucio تے ہور۔ ہر کامک دا اپنا صفحہ اے؛ پڑھائی سائٹ تے ہوندی اے۔',
    site: 'سائٹ تے جاؤ', lang: 'بولی', crumbs: 'راہ', privacy: 'پرائیویسی', terms: 'سائٹ دے اصول', library: 'فہرست',
    desc: '{title}: LUX COMICS & MEDUSA COMICS دا کامک، {name} نال۔', count: 'باب: {n}', collab: 'نال رل کے: {names}',
    collabs: 'شریک کار', empty: 'کامکس چھیتی آ رہے نیں۔' },
  ro: { all: 'Toate benzile desenate', home: 'Acasă', read: 'Citește', first: 'Începe cu capitolul 1', latest: 'Citește ultimul capitol',
    chapters: 'Capitole', chapterN: 'Capitolul {n}', story: 'Povestea', last: 'Cea mai nouă apariție', sale: 'De vânzare', donor: 'Doar pentru donatori',
    more: 'Alte povești cu {name}', english: 'Benzile desenate sunt în engleză; site-ul este în 14 limbi.',
    intro: 'Poveștile LUX COMICS & MEDUSA COMICS, sigiliu cu sigiliu: Lucifer, Lilith, Lucifera, Lucio și alții. Fiecare bandă desenată are pagina ei; se citește pe site.',
    site: 'Mergi pe site', lang: 'Limba', crumbs: 'Traseu', privacy: 'Confidențialitate', terms: 'Regulile site-ului', library: 'Cartotecă',
    desc: '{title}: o bandă desenată LUX COMICS & MEDUSA COMICS cu {name}.', count: 'Capitole: {n}', collab: 'În colaborare cu {names}',
    collabs: 'Colaboratori', empty: 'Benzile desenate vin în curând.' },
};

// i ruoli dei personaggi storici (come nel sito)
const ROLES: Record<string, Record<string, string>> = {
  Lucifer: {"it": "Il Portatore di Luce", "en": "The Light-Bearer", "es": "El Portador de Luz", "fr": "Le Porteur de Lumière", "de": "Der Lichtträger", "pt": "O Portador da Luz", "ru": "Светоносец", "zh": "持光者", "ja": "光を運ぶ者", "hi": "प्रकाश-वाहक", "bn": "আলোর বাহক", "ar": "حامل النور", "pnb": "روشنی دا حامل", "ro": "Purtătorul de Lumină"},
  Lilith: {"it": "La Prima Ribelle", "en": "The First Rebel", "es": "La Primera Rebelde", "fr": "La Première Rebelle", "de": "Die Erste Rebellin", "pt": "A Primeira Rebelde", "ru": "Первая мятежница", "zh": "最初的反叛者", "ja": "最初の反逆者", "hi": "पहली बाग़ी", "bn": "প্রথম বিদ্রোহিণী", "ar": "المتمرّدة الأولى", "pnb": "پہلی باغی", "ro": "Prima Rebelă"},
  Lucifera: {"it": "La Sorella Oscura", "en": "The Dark Sister", "es": "La Hermana Oscura", "fr": "La Sœur Sombre", "de": "Die Dunkle Schwester", "pt": "A Irmã Sombria", "ru": "Тёмная сестра", "zh": "黑暗姐妹", "ja": "闇の妹", "hi": "स्याह बहन", "bn": "আঁধারের বোন", "ar": "الأخت المظلمة", "pnb": "تاریک بھین", "ro": "Sora Întunecată"},
  Lucio: {"it": "Il Volto Umano", "en": "The Human Face", "es": "El Rostro Humano", "fr": "Le Visage Humain", "de": "Das Menschliche Gesicht", "pt": "O Rosto Humano", "ru": "Человеческое лицо", "zh": "人性之面", "ja": "人間の顔", "hi": "इंसानी चेहरा", "bn": "মানুষের মুখ", "ar": "الوجه البشري", "pnb": "انسانی چہرہ", "ro": "Chipul Uman"},
  Nox: {"it": "Il Fondatore", "en": "The Founder", "es": "El Fundador", "fr": "Le Fondateur", "de": "Der Gründer", "pt": "O Fundador", "ru": "Основатель", "zh": "创始人", "ja": "創設者", "hi": "संस्थापक", "bn": "প্রতিষ্ঠাতা", "ar": "المؤسس", "pnb": "بانی", "ro": "Fondatorul"},
};
// i colori dei sigilli (come nel sito: Amministra › Personaggi)
const COLORS: Record<string, [string, string, string]> = {
  vino: ['#7a1a2b', '#2a080e', '#f0d690'], verderame: ['#2b5a4c', '#0c1f1c', '#9fd3b9'], prugna: ['#4b2660', '#160a1d', '#d9b3ee'],
  bronzo: ['#6b4718', '#231505', '#f0d690'], notte: ['#2c3f5c', '#0b1220', '#b9cdf0'], ossidiana: ['#3a3a3a', '#111111', '#e3c273'],
};
const DEFAULT_CHARS = [
  { id: 'Lucifer', color: 'vino' }, { id: 'Lilith', color: 'verderame' }, { id: 'Lucifera', color: 'prugna' },
  { id: 'Lucio', color: 'bronzo' }, { id: 'Nox', color: 'ossidiana' },
];
// le pagine del sito che c'erano già nella mappa
const BASE_PAGES = ['', 'schedario.html', 'blog.html', 'novita.html', 'community.html', 'luxtify.html', 'founder.html', 'dossier.html',
  'guida.html', 'faq.html', 'status.html', 'privacy.html', 'termini.html', 'accessibilita.html', 'smallnox-privacy.html', 'smallnox-terms.html'];

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'usa POST' }, 405);
  try {
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL');
    const auth = req.headers.get('Authorization') || '';
    const apikey = req.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '';
    const GITHUB_TOKEN = Deno.env.get('GITHUB_TOKEN');
    if (!SUPABASE_URL) return json({ error: 'SUPABASE_URL mancante' }, 500);
    if (!auth.startsWith('Bearer ')) return json({ error: 'accesso mancante' }, 401);

    // solo l'amministratore
    const adm = await fetch(`${SUPABASE_URL}/rest/v1/rpc/is_site_admin`, {
      method: 'POST',
      headers: { apikey, Authorization: auth, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!adm.ok || (await adm.json().catch(() => false)) !== true) return json({ error: 'solo l\'amministratore' }, 403);
    if (!GITHUB_TOKEN) return json({ error: 'GITHUB_TOKEN mancante tra i secret', code: 'token' }, 500);

    const input = await req.json().catch(() => ({}));
    const dry = !!(input && input.dry);

    // quello che vede chiunque: con la chiave pubblica del sito
    const pub = { apikey, Authorization: 'Bearer ' + apikey };
    const getJson = async (path: string, need: boolean) => {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, { headers: pub });
      if (!r.ok) { if (need) throw new Error(`lettura ${path.split('?')[0]}: ${r.status}`); return []; }
      const j = await r.json().catch(() => []);
      return Array.isArray(j) ? j : [];
    };
    const [catalog, chars, posts, descr] = await Promise.all([
      getJson('catalog?select=*&order=date.desc', true),
      getJson('characters?select=*&order=sort_order.asc', false),
      getJson('blog_posts?published=eq.true&select=id,published_at&order=published_at.desc&limit=2000', false),
      getJson('lux_descrizioni?select=catalog_id,lingue,pagine', false), // v308 (senza il file SQL: nessuna)
    ]);
    const dmap = new Map<string, Any>();
    descr.forEach((d: Any) => { if (d && d.catalog_id) dmap.set(String(d.catalog_id), d); });
    catalog.forEach((x: Any) => { const d = x && dmap.get(String(x.id)); if (d) x._descr = d; });

    const ctx = buildContext(chars);
    const works = groupWorks(catalog, ctx, Date.now());
    const files = buildFiles(works, posts, ctx);

    const gh = new GitHub(GITHUB_TOKEN);
    const result = await gh.save(files, dry, `Pagine per Google: ${works.length} fumetti (v${VERSION})`);
    return json({ ok: true, version: VERSION, works: works.length, pages: files.size, posts: posts.length, dry, ...result });
  } catch (e) {
    console.error(e);
    return json({ error: String((e as Error).message || e) }, 500);
  }
}

// v308: «Pagina per pagina» nelle 14 lingue
const PAGES_T: Record<string, { h: string; note: string; cover: string; back: string; ded: string; page: string }> = {
  it: { h: 'Pagina per pagina', note: 'Cosa succede in ogni pagina, descritto per chi non può vederla.', cover: 'Copertina', back: 'Copertina finale', ded: 'Conclusioni o dediche', page: 'Pagina {n}' },
  en: { h: 'Page by page', note: 'What happens on each page, described for readers who cannot see it.', cover: 'Cover', back: 'Back cover', ded: 'Closing page or dedications', page: 'Page {n}' },
  es: { h: 'Página a página', note: 'Lo que pasa en cada página, descrito para quien no puede verla.', cover: 'Portada', back: 'Contraportada', ded: 'Cierre o dedicatorias', page: 'Página {n}' },
  fr: { h: 'Page par page', note: 'Ce qui se passe à chaque page, décrit pour qui ne peut pas la voir.', cover: 'Couverture', back: 'Quatrième de couverture', ded: 'Conclusion ou dédicaces', page: 'Page {n}' },
  de: { h: 'Seite für Seite', note: 'Was auf jeder Seite passiert, beschrieben für alle, die sie nicht sehen können.', cover: 'Cover', back: 'Rückseite', ded: 'Schluss oder Widmungen', page: 'Seite {n}' },
  pt: { h: 'Página por página', note: 'O que acontece em cada página, descrito para quem não pode vê-la.', cover: 'Capa', back: 'Contracapa', ded: 'Encerramento ou dedicatórias', page: 'Página {n}' },
  ro: { h: 'Pagină cu pagină', note: 'Ce se întâmplă pe fiecare pagină, descris pentru cine nu o poate vedea.', cover: 'Copertă', back: 'Coperta a patra', ded: 'Încheiere sau dedicații', page: 'Pagina {n}' },
  ru: { h: 'Страница за страницей', note: 'Что происходит на каждой странице — описание для тех, кто не может её видеть.', cover: 'Обложка', back: 'Задняя обложка', ded: 'Заключение или посвящения', page: 'Страница {n}' },
  zh: { h: '逐页内容', note: '每一页发生了什么，为无法看到画面的读者而写。', cover: '封面', back: '封底', ded: '结语或献词', page: '第 {n} 页' },
  ja: { h: '1ページずつ', note: '各ページで起きていることを、見ることのできない読者のために説明しています。', cover: '表紙', back: '裏表紙', ded: 'あとがき・献辞', page: '{n}ページ' },
  hi: { h: 'पेज दर पेज', note: 'हर पेज पर क्या होता है, उन पाठकों के लिए लिखा गया जो उसे देख नहीं सकते।', cover: 'आवरण', back: 'पिछला आवरण', ded: 'समापन या समर्पण', page: 'पेज {n}' },
  bn: { h: 'পাতায় পাতায়', note: 'প্রতিটি পাতায় কী ঘটে, যাঁরা দেখতে পান না তাঁদের জন্য বর্ণনা।', cover: 'প্রচ্ছদ', back: 'পেছনের প্রচ্ছদ', ded: 'সমাপ্তি বা উৎসর্গ', page: 'পাতা {n}' },
  ar: { h: 'صفحة بصفحة', note: 'ما يحدث في كل صفحة، موصوفًا لمن لا يستطيع رؤيتها.', cover: 'الغلاف', back: 'الغلاف الخلفي', ded: 'خاتمة أو إهداءات', page: 'الصفحة {n}' },
  pnb: { h: 'صفحہ صفحہ', note: 'ہر صفحے تے کی ہوندا اے، اوہناں لئی لکھیا جیہڑے ویکھ نہیں سکدے۔', cover: 'سرورق', back: 'پچھلا سرورق', ded: 'اخیر یا انتساب', page: 'صفحہ {n}' },
};
// la descrizione di una pagina nella lingua della pagina per Google (o in inglese, o nella lingua in cui è stata scritta)
function descrText(pg: Any, lang: string, row: Any): string {
  const t = (pg && pg.testi) || {};
  return String(t[lang] || t.en || t[((row && row.lingue) || [])[0]] || '').trim();
}
function pagesHtml(w: Work, lang: string): string {
  const P = PAGES_T[lang] || PAGES_T.en;
  const withD = w.chapters.filter((x: Any) => x._descr && Array.isArray(x._descr.pagine) && x._descr.pagine.length);
  if (!withD.length) return '';
  const one = (x: Any) => {
    let tav = 0;
    const li = x._descr.pagine.map((pg: Any) => {
      const txt = descrText(pg, lang, x._descr);
      if (!txt) return '';
      const r = String((pg && pg.ruolo) || 'tavola');
      const name = r === 'copertina' ? P.cover : r === 'retro' ? P.back : r === 'dediche' ? P.ded : fill(P.page, { n: fmtNum(++tav, lang) });
      return `<li><b>${esc(name)}</b> <span dir="auto">${esc(txt)}</span></li>`;
    }).join('');
    return li ? `<ol class="pp">${li}</ol>` : '';
  };
  const body = withD.length === 1 && !w.series ? one(withD[0])
    : withD.map((x: Any) => `<details><summary>${esc(chapterLabel(lang, x, w.chapters.indexOf(x)))} · <span dir="auto">${esc(x.title)}</span></summary>${one(x)}</details>`).join('');
  return body ? `<section class="pages"><h2>${esc(P.h)}</h2><p class="note">${esc(P.note)}</p>${body}</section>` : '';
}

// ---------------------------------------------------------------------------------------------------------------
// i personaggi: nome, ruolo nella lingua, colore del sigillo, se si vedono
// deno-lint-ignore no-explicit-any
type Any = any;
interface Ctx { chars: Map<string, Any>; order: Map<string, number>; }
function buildContext(rows: Any[]): Ctx {
  const list = rows && rows.length ? rows : DEFAULT_CHARS.map((c, i) => ({ id: c.id, name: c.id, color: c.color, sort_order: i + 1, visible: true }));
  const chars = new Map<string, Any>(), order = new Map<string, number>();
  list.forEach((c: Any, i: number) => { if (c && c.id) { chars.set(String(c.id), c); order.set(String(c.id), Number(c.sort_order) || i + 1); } });
  return { chars, order };
}
function charName(ctx: Ctx, id: string, lang: string): string {
  if (id === 'Collaboratori') return T[lang].collabs;
  const c = ctx.chars.get(id);
  const x = c && lang !== 'it' && c.i18n && c.i18n[lang];
  return (x && x.name) || (c && c.name) || id || '';
}
function charRole(ctx: Ctx, id: string, lang: string): string {
  const c = ctx.chars.get(id), m = ROLES[id];
  if (m && m[lang] && (!c || !c.role || c.role === m.it)) return m[lang];
  const x = c && lang !== 'it' && c.i18n && c.i18n[lang];
  if (x && x.role) return x.role;
  return (c && c.role) || (m && m.it) || '';
}
function charColor(ctx: Ctx, id: string): [string, string, string] {
  const c = ctx.chars.get(id);
  return COLORS[(c && c.color) || ''] || COLORS.vino;
}

// ---------------------------------------------------------------------------------------------------------------
// i fumetti: i capitoli della stessa serie insieme (series_key), gli altri da soli
interface Work { key: string; slug: string; title: string; character: string; chapters: Any[]; cover: string; genres: string[]; lastmod: string; firstTs: number; series: boolean; }
function schedMs(i: Any): number | null {
  const v = i && i.publish_at;
  if (!v) return null;
  const t = Date.parse(v);
  return isNaN(t) ? null : t;
}
function dayOf(v: Any): string {
  const s = String(v || '');
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const t = Date.parse(s);
  return isNaN(t) ? '' : new Date(t).toISOString().slice(0, 10);
}
function httpsUrl(u: Any): string {
  const s = String(u || '').trim();
  return /^https:\/\/[^\s"'<>]+$/i.test(s) ? s : '';
}
export function slugify(s: string): string {
  const t = String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/['’`´]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  if (t.length <= 70) return t;
  const cut = t.slice(0, 70), i = cut.lastIndexOf('-');
  return (i > 30 ? cut.slice(0, i) : cut).replace(/-+$/, '');
}
function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}
export function groupWorks(items: Any[], ctx: Ctx, now: number): Work[] {
  const visible = (items || []).filter((i: Any) => {
    if (!i || !i.id || !i.title) return false;
    if (i.mature) return false;                               // 18+: mai
    if (i.deleted_at) return false;                           // nel cestino
    const t = schedMs(i); if (t !== null && t > now) return false; // in programma
    const c = ctx.chars.get(String(i.character || ''));
    if (c && c.visible === false) return false;               // personaggio nascosto
    return true;
  });
  const groups = new Map<string, Any[]>();
  for (const i of visible) {
    const sk = String(i.series_key || '').trim();
    const key = sk ? 's:' + sk.toLowerCase() : 'i:' + String(i.id);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  }
  const works: Work[] = [];
  for (const [key, list] of groups) {
    list.sort((a: Any, b: Any) => {
      const na = a.chapter_number == null ? 1e9 : Number(a.chapter_number), nb = b.chapter_number == null ? 1e9 : Number(b.chapter_number);
      if (na !== nb) return na - nb;
      return String(a.date || '').localeCompare(String(b.date || '')) || String(a.id).localeCompare(String(b.id));
    });
    const first = list[0];
    const series = key.startsWith('s:');
    const title = series ? String(first.series_key).trim() : String(first.title);
    const cover = httpsUrl((list.find((x: Any) => httpsUrl(x.cover_url)) || {}).cover_url);
    const genres: string[] = [];
    list.forEach((x: Any) => (Array.isArray(x.genres) ? x.genres : []).forEach((g: Any) => { g = String(g || '').trim(); if (g && genres.indexOf(g) < 0) genres.push(g); }));
    let lastmod = '', firstTs = Infinity;
    list.forEach((x: Any) => {
      const d = dayOf(x.updated_at) || dayOf(x.created_at) || dayOf(x.date);
      if (d > lastmod) lastmod = d;
      const f = Date.parse(dayOf(x.date) || dayOf(x.created_at) || '2100-01-01');
      if (f < firstTs) firstTs = f;
    });
    works.push({ key, slug: '', title, character: String(first.character || ''), chapters: list, cover, genres, lastmod, firstTs, series });
  }
  // i nomi delle pagine: dal titolo, sempre uguali (in caso di nomi uguali vince il fumetto più vecchio)
  works.sort((a, b) => a.firstTs - b.firstTs || a.key.localeCompare(b.key));
  const used = new Set<string>(LANGS);
  for (const w of works) {
    let base = slugify(w.title) || 'fumetto-' + shortHash(w.key);
    if (LANGS.indexOf(base) >= 0) base = base + '-fumetto'; // (un nome come «en» o «ja» sarebbe la cartella di una lingua)
    let s = base, n = 2;
    while (used.has(s)) s = base + '-' + (n++);
    used.add(s);
    w.slug = s;
  }
  // in ordine: il personaggio (come nel sito), poi le uscite più recenti
  works.sort((a, b) => (ctx.order.get(a.character) ?? 999) - (ctx.order.get(b.character) ?? 999) || b.lastmod.localeCompare(a.lastmod) || a.slug.localeCompare(b.slug));
  return works;
}

// ---------------------------------------------------------------------------------------------------------------
// le pagine
function esc(s: Any): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
}
function fill(s: string, v: Record<string, string>): string { return s.replace(/\{(\w+)\}/g, (_m, k) => (k in v ? v[k] : '')); }
function cut(s: string, n: number): string {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  if (t.length <= n) return t;
  const c = t.slice(0, n - 1), sp = c.lastIndexOf(' ');
  return (sp > n * 0.6 ? c.slice(0, sp) : c).replace(/[\s,.;:—-]+$/, '') + '…';
}
function synopsisFor(item: Any, lang: string): string {
  const own = item && item['synopsis_' + lang];
  if (own) return String(own);
  if (lang !== 'it' && item && item.synopsis_en) return String(item.synopsis_en);
  return String((item && item.synopsis) || '');
}
function fmtDate(day: string, lang: string): string {
  if (!day) return '';
  try { return new Intl.DateTimeFormat(LOCALE[lang] || lang, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z')); }
  catch (_e) { return day; }
}
function fmtNum(n: number, lang: string): string {
  try { return new Intl.NumberFormat(LOCALE[lang] || lang).format(n); } catch (_e) { return String(n); }
}
function thumb(url: string): string {
  const m = /^(.*\/storage\/v1\/object\/public\/comic-pages\/[^/?#]+\/cover-\d+)-lx\.jpg((?:[?#].*)?)$/i.exec(url || '');
  return m ? m[1] + '-lx-sm.jpg' + m[2] : url;
}
const pathIndex = (lang: string) => 'fumetti/' + (lang === 'it' ? '' : lang + '/');
const pathWork = (lang: string, slug: string) => pathIndex(lang) + slug + '/';
const abs = (p: string) => SITE_URL + '/' + p;
const readUrl = (id: string) => SITE_URL + '/?title=' + encodeURIComponent(String(id));
function paras(text: string): string {
  return String(text || '').split(/\n\s*\n|\r\n\s*\r\n/).map((p) => p.trim()).filter(Boolean)
    .map((p) => '<p>' + esc(p).replace(/\r?\n/g, '<br>') + '</p>').join('');
}
function jsonLd(o: unknown): string { return JSON.stringify(o).replace(/</g, '\\u003c'); }

const FONTS = [
  ['Cinzel', 'normal', 700, 'cinzel-latin-700-normal', 'cinzel-latin-ext-700-normal'],
  ['Crimson Pro', 'normal', 400, 'crimson-pro-latin-400-normal', 'crimson-pro-latin-ext-400-normal'],
  ['Crimson Pro', 'normal', 600, 'crimson-pro-latin-600-normal', 'crimson-pro-latin-ext-600-normal'],
  ['Crimson Pro', 'italic', 400, 'crimson-pro-latin-400-italic', 'crimson-pro-latin-ext-400-italic'],
].map(([fam, st, w, lat, ext]) =>
  `@font-face{font-family:'${fam}';font-style:${st};font-weight:${w};font-display:swap;src:url(/${ext}.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}` +
  `@font-face{font-family:'${fam}';font-style:${st};font-weight:${w};font-display:swap;src:url(/${lat}.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}`).join('');

const CSS = FONTS + `
:root{--bg:#0b0607;--panel:#170d0f;--panel2:#1f1215;--ink:#ece2c6;--dim:#b8ac8e;--gold:#c9a24d;--gold2:#e3c273;--wine:#6e1423;--on-wine:#f6ead0;--line:rgba(201,162,77,.28);--shadow:rgba(0,0,0,.5);color-scheme:dark}
@media (prefers-color-scheme:light){:root{--bg:#f4ecdc;--panel:#fffaf0;--panel2:#f7efdf;--ink:#2a1d12;--dim:#5e4c36;--gold:#8a6a1f;--gold2:#6f5313;--wine:#6e1423;--on-wine:#fff7e6;--line:rgba(138,106,31,.32);--shadow:rgba(80,60,40,.18);color-scheme:light}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.55 'Crimson Pro',Georgia,'Noto Serif',serif}
a{color:var(--gold2)}
a:focus-visible,summary:focus-visible{outline:2px solid var(--gold2);outline-offset:2px}
img{max-width:100%}
.wrap{max-width:1040px;margin:0 auto;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px))}
.top{border-bottom:1px solid var(--line);background:var(--panel)}
.top .wrap{display:flex;align-items:center;gap:12px;padding-block:10px}
.brand{display:flex;align-items:center;gap:10px;min-width:0;color:var(--ink);text-decoration:none;font:700 15px/1.2 'Cinzel',Georgia,serif;letter-spacing:.06em}
.brand img{flex:none;width:36px;height:36px;border-radius:50%}
.brand span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.langs{flex:none;margin-inline-start:auto;position:relative}
.langs summary{cursor:pointer;list-style:none;padding:6px 12px;border:1px solid var(--line);border-radius:999px;font-size:16px;color:var(--dim)}
.langs summary::-webkit-details-marker{display:none}
.langs ul{position:absolute;inset-inline-end:0;top:calc(100% + 6px);z-index:5;margin:0;padding:6px;list-style:none;min-width:170px;background:var(--panel);border:1px solid var(--line);border-radius:12px;box-shadow:0 14px 40px var(--shadow)}
.langs li a{display:block;padding:6px 10px;border-radius:8px;color:var(--ink);text-decoration:none}
.langs li a:hover,.langs li a[aria-current]{background:var(--panel2);color:var(--gold2)}
main{padding-block:18px 40px}
.crumbs{font-size:15px;color:var(--dim);margin:0 0 18px}
.crumbs a{color:var(--dim)}
.crumbs span[aria-current]{color:var(--ink)}
.work{display:grid;grid-template-columns:minmax(0,280px) minmax(0,1fr);gap:28px;align-items:start}
.cover{margin:0;border-radius:10px;overflow:hidden;background:var(--panel);box-shadow:0 0 0 1px var(--line),0 18px 50px var(--shadow);aspect-ratio:2/3}
.cover img{display:block;width:100%;height:100%;object-fit:cover}
.cover .ph{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font:700 64px/1 'Cinzel',Georgia,serif}
.who{display:flex;align-items:center;gap:10px;margin:0 0 6px;color:var(--dim);font-size:17px}
.seal{flex:none;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;font:700 16px/1 'Cinzel',Georgia,serif;box-shadow:inset 0 0 0 1px rgba(227,194,115,.5)}
.who em{font-style:italic}
h1{margin:0 0 10px;font:700 clamp(28px,5vw,44px)/1.12 'Cinzel',Georgia,'Noto Serif',serif;letter-spacing:.02em;text-wrap:balance}
h2{margin:34px 0 12px;font:700 22px/1.25 'Cinzel',Georgia,'Noto Serif',serif;letter-spacing:.03em;color:var(--gold2);text-wrap:balance}
.meta{margin:0 0 12px;color:var(--dim)}
.badges{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 16px;padding:0;list-style:none}
.badges li{padding:3px 12px;border:1px solid var(--line);border-radius:999px;font-size:15px;color:var(--gold2)}
.cta{display:flex;flex-wrap:wrap;gap:10px}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:46px;padding:0 20px;border-radius:999px;border:1px solid var(--line);color:var(--ink);text-decoration:none;font-weight:600;font-size:17px}
.btn.primary{background:var(--wine);border-color:var(--wine);color:var(--on-wine)}
.btn:hover{border-color:var(--gold2)}
.story p{margin:0 0 12px;max-width:68ch}
.note{color:var(--dim);font-style:italic;font-size:16px}
.pp{margin:0;padding:0 0 0 1.4em;max-width:72ch}.pp li{margin:0 0 10px;line-height:1.55}.pp b{color:var(--gold2);font-weight:700}
.pages details{border-top:1px solid var(--line);padding:10px 0}.pages summary{cursor:pointer;font-weight:600;color:var(--gold2)}.pages details .pp{margin-top:10px}
.chs{margin:0;padding:0;list-style:none;border-top:1px solid var(--line)}
.chs li{border-bottom:1px solid var(--line)}
.chs a{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:4px 14px;align-items:baseline;padding:12px 4px;color:var(--ink);text-decoration:none}
.chs a:hover{background:var(--panel)}
.chs .n{min-width:7.2em;color:var(--gold2);font:700 14px/1.4 'Cinzel',Georgia,serif;white-space:nowrap}
.chs .t{min-width:0;overflow-wrap:anywhere}
.chs time{color:var(--dim);font-size:15px;white-space:nowrap}
.chs .x{grid-column:2/4;color:var(--dim);font-size:16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:18px;margin:0;padding:0;list-style:none}
.card a{display:flex;flex-direction:column;gap:8px;color:var(--ink);text-decoration:none}
.card .cv{display:block;aspect-ratio:2/3;border-radius:8px;overflow:hidden;background:var(--panel);box-shadow:0 0 0 1px var(--line)}
.card img{display:block;width:100%;height:100%;object-fit:cover}
.card .ph{display:flex;align-items:center;justify-content:center;width:100%;height:100%;font:700 40px/1 'Cinzel',Georgia,serif}
.card b{font:700 15px/1.3 'Cinzel',Georgia,'Noto Serif',serif;letter-spacing:.02em;overflow-wrap:anywhere}
.card small{color:var(--dim);font-size:15px}
.card a:hover b{color:var(--gold2)}
.group h2{display:flex;align-items:center;gap:10px}
.group h2 em{font:italic 400 18px/1.3 'Crimson Pro',Georgia,serif;color:var(--dim);letter-spacing:0}
.lede{max-width:68ch;margin:0 0 8px}
footer{border-top:1px solid var(--line);background:var(--panel);color:var(--dim);font-size:15px}
footer .wrap{display:flex;flex-wrap:wrap;gap:6px 16px;padding-block:18px calc(18px + env(safe-area-inset-bottom,0px))}
footer a{color:var(--dim)}
@media (max-width:640px){.work{grid-template-columns:1fr}.cover{max-width:240px}.chs a{grid-template-columns:auto minmax(0,1fr)}.chs .n{min-width:6.6em}.chs time{grid-column:2}}
@media (max-width:480px){.langs .ln{display:none}.brand{font-size:13px;letter-spacing:.03em}}
[dir=rtl] .chs .x{grid-column:2/4}
`;

function head(lang: string, title: string, desc: string, self: string, alts: string[], image: string, ld: unknown[], ogType: string): string {
  const links = alts.map((h) => h).join('\n');
  return `<!DOCTYPE html>
<html lang="${esc(lang === 'pnb' ? 'pa-Arab' : lang)}"${RTL[lang] ? ' dir="rtl"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${esc(self)}">
${links}
<meta property="og:type" content="${ogType}">
<meta property="og:site_name" content="${esc(BRAND)}">
<meta property="og:locale" content="${OG_LOCALE[lang]}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:url" content="${esc(self)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#6e1423">
<link rel="icon" href="/icon-192.png">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<style>${CSS}</style>
${ld.map((o) => `<script type="application/ld+json">${jsonLd(o)}</script>`).join('\n')}
</head>
<body>`;
}
function topBar(lang: string, others: { lang: string; href: string }[]): string {
  return `<header class="top"><div class="wrap">
<a class="brand" href="/"><img src="/logo-sm.webp" alt="" width="36" height="36"><span>${esc(BRAND)}</span></a>
<details class="langs"><summary aria-label="${esc(T[lang].lang)}">🌐 <span class="ln">${esc(LANG_NAME[lang])}</span></summary><ul>${others.map((o) =>
    `<li><a href="${esc(o.href)}" hreflang="${HREFLANG[o.lang]}" lang="${esc(o.lang === 'pnb' ? 'pa-Arab' : o.lang)}"${o.lang === lang ? ' aria-current="page"' : ''}>${esc(LANG_NAME[o.lang])}</a></li>`).join('')}</ul></details>
</div></header>`;
}
function footer(lang: string): string {
  const t = T[lang];
  return `<footer><div class="wrap">
<a href="/">${esc(BRAND)}</a><a href="/schedario.html">${esc(t.library)}</a><a href="/${pathIndex(lang)}">${esc(t.all)}</a><a href="/blog.html">Blog</a><a href="/privacy.html">${esc(t.privacy)}</a><a href="/termini.html">${esc(t.terms)}</a><span>© 2026 TRAD.CLAB WORKS</span>
</div></footer>
</body>
</html>
`;
}
function alternates(pathFor: (l: string) => string): string[] {
  return LANGS.map((l) => `<link rel="alternate" hreflang="${HREFLANG[l]}" href="${esc(abs(pathFor(l)))}">`)
    .concat([`<link rel="alternate" hreflang="x-default" href="${esc(abs(pathFor('en')))}">`]);
}
function sealHtml(ctx: Ctx, id: string, name: string): string {
  const [a, b, ink] = charColor(ctx, id);
  return `<span class="seal" style="background:radial-gradient(circle at 35% 30%,${a},${b});color:${ink}" aria-hidden="true">${esc((name || '?').charAt(0).toUpperCase())}</span>`;
}
function coverHtml(ctx: Ctx, w: Work, alt: string, big: boolean): string {
  if (w.cover) {
    const src = big ? w.cover : thumb(w.cover);
    return big ? `<img src="${esc(src)}" alt="${esc(alt)}" width="560" height="840" fetchpriority="high">`
      : `<img src="${esc(src)}" alt="" width="300" height="450" loading="lazy" decoding="async">`;
  }
  const [a, b, ink] = charColor(ctx, w.character);
  return `<span class="ph" style="background:linear-gradient(160deg,${a},${b});color:${ink}" aria-hidden="true">${esc((w.title || '?').charAt(0).toUpperCase())}</span>`;
}
function chapterLabel(lang: string, x: Any, idx: number): string {
  const n = x.chapter_number != null && x.chapter_number !== '' ? Number(x.chapter_number) : idx + 1;
  return fill(T[lang].chapterN, { n: fmtNum(n, lang) });
}
function collabNames(w: Work): string {
  const names: string[] = [];
  w.chapters.forEach((x: Any) => {
    const arr = Array.isArray(x.collaborators) && x.collaborators.length ? x.collaborators : (x.collaborator_name ? [{ name: x.collaborator_name }] : []);
    arr.forEach((c: Any) => { const n = String((c && c.name) || '').trim(); if (n && names.indexOf(n) < 0) names.push(n); });
  });
  return names.slice(0, 6).join(', ');
}

export function workPage(w: Work, lang: string, ctx: Ctx, all: Work[]): string {
  const t = T[lang];
  const first = w.chapters[0], last = w.chapters[w.chapters.length - 1];
  const name = charName(ctx, w.character, lang), role = w.character === 'Collaboratori' ? '' : charRole(ctx, w.character, lang);
  const story = synopsisFor(first, lang);
  const desc = cut(story, 158) || fill(t.desc, { title: w.title, name });
  const self = abs(pathWork(lang, w.slug));
  const image = w.cover || SITE_URL + '/og-image.jpg';
  const lastDay = dayOf(last.date) || dayOf(last.created_at);
  const collab = collabNames(w);
  const sale = w.chapters.some((x: Any) => x.price != null && Number(x.price) > 0);
  const donor = w.chapters.some((x: Any) => !!x.donor_lock);
  const metaBits = [fill(t.count, { n: fmtNum(w.chapters.length, lang) })];
  if (w.genres.length) metaBits.push(w.genres.slice(0, 4).join(', '));
  if (lastDay) metaBits.push(t.last + ': ' + fmtDate(lastDay, lang));
  const ld: unknown[] = [{
    '@context': 'https://schema.org', '@type': w.series ? 'ComicSeries' : 'ComicIssue', name: w.title, url: self, image,
    description: story ? cut(story, 600) : desc, inLanguage: 'en', genre: w.genres.length ? w.genres : undefined,
    accessibilityFeature: w.chapters.some((x: Any) => x._descr) ? ['alternativeText', 'longDescription'] : undefined,
    datePublished: dayOf(first.date) || undefined, character: name ? { '@type': 'Person', name } : undefined,
    publisher: { '@type': 'Organization', name: BRAND, url: SITE_URL + '/' },
    hasPart: w.series ? w.chapters.map((x: Any, i: number) => ({ '@type': 'ComicIssue', name: String(x.title), issueNumber: String(x.chapter_number ?? i + 1), datePublished: dayOf(x.date) || undefined, url: readUrl(x.id) })) : undefined,
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.home, item: SITE_URL + '/' },
      { '@type': 'ListItem', position: 2, name: t.all, item: abs(pathIndex(lang)) },
      { '@type': 'ListItem', position: 3, name: w.title, item: self },
    ],
  }];
  const others = all.filter((o) => o !== w && o.character === w.character).slice(0, 6);
  const chs = w.chapters.map((x: Any, i: number) => {
    const d = dayOf(x.date);
    const syn = w.series ? cut(synopsisFor(x, lang), 180) : '';
    return `<li><a href="${esc(readUrl(x.id))}"><span class="n">${esc(chapterLabel(lang, x, i))}</span><span class="t" dir="auto">${esc(x.title)}</span>${d ? `<time datetime="${d}">${esc(fmtDate(d, lang))}</time>` : '<span></span>'}${syn ? `<span class="x" dir="auto">${esc(syn)}</span>` : ''}</a></li>`;
  }).join('');
  return head(lang, `${w.title} — ${name} · ${BRAND}`, desc, self, alternates((l) => pathWork(l, w.slug)), image, ld, 'book') +
    topBar(lang, LANGS.map((l) => ({ lang: l, href: '/' + pathWork(l, w.slug) }))) +
    `<main class="wrap">
<nav class="crumbs" aria-label="${esc(t.crumbs)}"><a href="/">${esc(t.home)}</a> › <a href="/${pathIndex(lang)}">${esc(t.all)}</a> › <span aria-current="page" dir="auto">${esc(w.title)}</span></nav>
<article class="work">
<figure class="cover">${coverHtml(ctx, w, w.title, true)}</figure>
<div class="info">
<p class="who">${sealHtml(ctx, w.character, name)}<span><span dir="auto">${esc(name)}</span>${role ? ` · <em>${esc(role)}</em>` : ''}</span></p>
<h1 dir="auto">${esc(w.title)}</h1>
<p class="meta">${metaBits.map(esc).join(' · ')}</p>
${collab ? `<p class="meta">${esc(fill(t.collab, { names: collab }))}</p>` : ''}
${sale || donor ? `<ul class="badges">${sale ? `<li>${esc(t.sale)}</li>` : ''}${donor ? `<li>${esc(t.donor)}</li>` : ''}</ul>` : ''}
<div class="cta"><a class="btn primary" href="${esc(readUrl(first.id))}">${esc(w.chapters.length > 1 ? t.first : t.read)}</a>${w.chapters.length > 1 ? `<a class="btn" href="${esc(readUrl(last.id))}">${esc(t.latest)}</a>` : ''}</div>
</div>
</article>
<section class="story"><h2>${esc(t.story)}</h2>${paras(story) || `<p>${esc(desc)}</p>`}<p class="note">${esc(t.english)}</p></section>
${pagesHtml(w, lang)}
${w.series || w.chapters.length > 1 ? `<section><h2>${esc(t.chapters)}</h2><ol class="chs">${chs}</ol></section>` : ''}
${others.length ? `<section><h2>${esc(fill(t.more, { name }))}</h2><ul class="grid">${others.map((o) => cardHtml(o, lang, ctx)).join('')}</ul></section>` : ''}
</main>
` + footer(lang);
}
function cardHtml(w: Work, lang: string, ctx: Ctx): string {
  const t = T[lang];
  return `<li class="card"><a href="/${pathWork(lang, w.slug)}"><span class="cv">${coverHtml(ctx, w, '', false)}</span><b dir="auto">${esc(w.title)}</b><small>${esc(fill(t.count, { n: fmtNum(w.chapters.length, lang) }))}</small></a></li>`;
}
export function indexPage(works: Work[], lang: string, ctx: Ctx): string {
  const t = T[lang];
  const self = abs(pathIndex(lang));
  const groups: { id: string; list: Work[] }[] = [];
  works.forEach((w) => {
    let g = groups.find((x) => x.id === w.character);
    if (!g) { g = { id: w.character, list: [] }; groups.push(g); }
    g.list.push(w);
  });
  const ld: unknown[] = [{
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: t.all + ' — ' + BRAND, url: self, inLanguage: HREFLANG[lang],
    mainEntity: { '@type': 'ItemList', itemListElement: works.map((w, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(pathWork(lang, w.slug)), name: w.title })) },
  }, {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: t.home, item: SITE_URL + '/' },
      { '@type': 'ListItem', position: 2, name: t.all, item: self },
    ],
  }];
  const body = groups.map((g) => {
    const name = charName(ctx, g.id, lang), role = g.id === 'Collaboratori' ? '' : charRole(ctx, g.id, lang);
    return `<section class="group"><h2>${sealHtml(ctx, g.id, name)}<span dir="auto">${esc(name)}</span>${role ? `<em>${esc(role)}</em>` : ''}</h2><ul class="grid">${g.list.map((w) => cardHtml(w, lang, ctx)).join('')}</ul></section>`;
  }).join('\n');
  return head(lang, `${t.all} — ${BRAND}`, cut(t.intro, 158), self, alternates(pathIndex), SITE_URL + '/og-image.jpg', ld, 'website') +
    topBar(lang, LANGS.map((l) => ({ lang: l, href: '/' + pathIndex(l) }))) +
    `<main class="wrap">
<nav class="crumbs" aria-label="${esc(t.crumbs)}"><a href="/">${esc(t.home)}</a> › <span aria-current="page">${esc(t.all)}</span></nav>
<h1>${esc(t.all)}</h1>
<p class="lede">${esc(t.intro)}</p>
<p class="note">${esc(t.english)}</p>
<p class="cta"><a class="btn primary" href="/">${esc(t.site)}</a></p>
${body || `<p>${esc(t.empty)}</p>`}
</main>
` + footer(lang);
}
export function sitemap(works: Work[], posts: Any[]): string {
  const urls: string[] = [];
  const add = (loc: string, lastmod?: string) => urls.push(`  <url><loc>${esc(loc)}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`);
  BASE_PAGES.forEach((p) => add(SITE_URL + '/' + p));
  const newest = works.reduce((m, w) => (w.lastmod > m ? w.lastmod : m), '');
  LANGS.forEach((l) => add(abs(pathIndex(l)), newest || undefined));
  works.forEach((w) => LANGS.forEach((l) => add(abs(pathWork(l, w.slug)), w.lastmod || undefined)));
  (posts || []).forEach((p: Any) => {
    const id = String((p && p.id) || '').replace(/[^0-9a-zA-Z-]/g, '');
    if (id) add(SITE_URL + '/blog.html?post=' + id, dayOf(p.published_at) || undefined);
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
}
export function buildFiles(works: Work[], posts: Any[], ctx: Ctx): Map<string, string> {
  const files = new Map<string, string>();
  for (const lang of LANGS) {
    files.set(pathIndex(lang) + 'index.html', indexPage(works, lang, ctx));
    for (const w of works) files.set(pathWork(lang, w.slug) + 'index.html', workPage(w, lang, ctx, works));
  }
  files.set('sitemap.xml', sitemap(works, posts));
  return files;
}

// ---------------------------------------------------------------------------------------------------------------
// GitHub: tutto in un solo salvataggio («commit»), e solo i file cambiati
const enc = new TextEncoder();
async function blobSha(content: string): Promise<string> {
  const body = enc.encode(content);
  const headr = enc.encode('blob ' + body.length + '\0');
  const all = new Uint8Array(headr.length + body.length);
  all.set(headr, 0); all.set(body, headr.length);
  const d = new Uint8Array(await crypto.subtle.digest('SHA-1', all));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}
class GitHub {
  token: string;
  constructor(token: string) { this.token = token; }
  async call(method: string, path: string, body?: unknown): Promise<Any> {
    const r = await fetch(`${GITHUB_API}/repos/${GITHUB_OWNER}/${GITHUB_REPO}${path}`, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'Content-Type': 'application/json', 'User-Agent': 'lux-pagine-google' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await r.text();
    let j: Any = null; try { j = text ? JSON.parse(text) : null; } catch (_e) { j = null; }
    if (!r.ok) { const e = new Error(`GitHub ${method} ${path.split('?')[0]}: ${r.status} ${(j && j.message) || text.slice(0, 200)}`); (e as Any).status = r.status; throw e; }
    return j;
  }
  async save(files: Map<string, string>, dry: boolean, message: string): Promise<Any> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const repo = await this.call('GET', '');
      const branch = repo.default_branch || 'main';
      const ref = await this.call('GET', `/git/ref/heads/${encodeURIComponent(branch)}`);
      const headSha = ref.object.sha;
      const commit = await this.call('GET', `/git/commits/${headSha}`);
      const rootSha = commit.tree.sha;
      // quello che c'è adesso: sitemap.xml e la cartella fumetti/
      const root = await this.call('GET', `/git/trees/${rootSha}`);
      const have = new Map<string, string>();
      for (const e of root.tree || []) if (e.type === 'blob' && e.path === 'sitemap.xml') have.set('sitemap.xml', e.sha);
      const ft = (root.tree || []).find((e: Any) => e.type === 'tree' && e.path === 'fumetti');
      if (ft) {
        const sub = await this.call('GET', `/git/trees/${ft.sha}?recursive=1`);
        for (const e of sub.tree || []) if (e.type === 'blob') have.set('fumetti/' + e.path, e.sha);
      }
      const changes: Any[] = [];
      for (const [path, content] of files) {
        if (have.get(path) !== await blobSha(content)) changes.push({ path, mode: '100644', type: 'blob', content });
      }
      const deleted: string[] = [];
      for (const path of have.keys()) if (path.startsWith('fumetti/') && !files.has(path)) deleted.push(path);
      deleted.sort();
      const summary = { branch, changed: changes.length, deleted: deleted.length, sample: changes.slice(0, 12).map((c) => c.path).concat(deleted.slice(0, 6).map((p) => '− ' + p)) };
      if (dry || (!changes.length && !deleted.length)) return { ...summary, commit: null };
      // a pezzi, così anche il primo salvataggio (tante pagine) passa
      const entries = changes.concat(deleted.map((path) => ({ path, mode: '100644', type: 'blob', sha: null })));
      let base = rootSha, chunk: Any[] = [], size = 0;
      const flush = async () => { if (!chunk.length) return; const tr = await this.call('POST', '/git/trees', { base_tree: base, tree: chunk }); base = tr.sha; chunk = []; size = 0; };
      for (const e of entries) {
        const s = (e.content ? e.content.length : 0) + 200;
        if (size + s > 1500000) await flush();
        chunk.push(e); size += s;
      }
      await flush();
      const nc = await this.call('POST', '/git/commits', { message, tree: base, parents: [headSha] });
      try {
        await this.call('PATCH', `/git/refs/heads/${encodeURIComponent(branch)}`, { sha: nc.sha, force: false });
      } catch (e) {
        if (attempt === 0 && ((e as Any).status === 422 || (e as Any).status === 409)) continue; // qualcuno ha salvato nel frattempo: si rifà da capo
        throw e;
      }
      return { ...summary, commit: nc.sha };
    }
    throw new Error('GitHub: il salvataggio non è riuscito');
  }
}

Deno.serve(handle);
