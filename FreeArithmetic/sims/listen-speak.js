// FreeArithmetic simulation: Listen & speak lab (listening, dictation and speaking practice in nine
// languages with the browser's own speech voices and, where offered, speech recognition). Pure at import time.
import { makeRng } from "../engine/rng.js";

/* ---- sim kit: shared helpers, copied into every sim so each module stands alone.
   Nothing here touches the DOM until mount() calls makeKit(). ---- */
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const round = (x, d = 2) => { const p = 10 ** d; return Math.round(x * p) / p; };
// Short human number: up to d decimals, trailing zeros trimmed, never "-0".
const fmt = (x, d = 2) => { if (!Number.isFinite(x)) return "—"; let s = round(x, d).toFixed(d); if (s.includes(".")) s = s.replace(/\.?0+$/, ""); return s === "-0" ? "0" : s; };

// ---- quiz helpers (pure) ----
function numP({ q, value, tol, unit, hints, steps, data, prompt }) {
  const a = { kind: "num", value };
  if (tol != null) a.tol = tol;
  if (unit) a.unit = unit;
  const p = { q, a, hints, steps, data };
  if (unit) p.unit = unit;
  if (prompt) p.prompt = prompt;
  return p;
}
// Multiple choice: `correct` is the right markup, `wrong` the distractors (deduped, never equal to correct).
function choiceP(r, { q, correct, wrong, hints, steps, data }) {
  const seen = new Set([correct]);
  const ds = [];
  for (const w of wrong) if (!seen.has(w)) { seen.add(w); ds.push(w); }
  const choices = r.shuffle([correct, ...ds.slice(0, 3)]);
  return { q, a: { kind: "choice", index: choices.indexOf(correct) }, choices, hints, steps, data };
}

// ---- DOM kit (only inside mount) ----
function kitCss(id) {
  const p = `.sim-${id}-`;
  return `
${p}wrap{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start;color:var(--text);max-width:100%}
${p}stage{flex:3 1 340px;min-width:0;display:flex;flex-direction:column;gap:8px}
${p}view{position:relative;width:100%;background:var(--panel-2);border:1px solid var(--line);border-radius:12px;overflow:hidden;user-select:none}
${p}panel{flex:1 1 250px;min-width:0;display:flex;flex-direction:column;gap:10px;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px;box-sizing:border-box}
${p}ctl{display:grid;grid-template-columns:1fr auto;gap:2px 8px;font-size:.92em;align-items:center}
${p}ctl input[type=range]{grid-column:1/-1;width:100%;margin:0;accent-color:var(--accent);min-height:30px}
${p}ctl output{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
${p}btns{display:flex;flex-wrap:wrap;gap:6px}
${p}btn{appearance:none;border:1px solid var(--line);background:var(--panel-2);color:var(--text);border-radius:999px;padding:8px 14px;font:inherit;font-size:.92em;cursor:pointer;min-height:40px;line-height:1.1}
${p}btn:hover{border-color:var(--accent)}
${p}btn[aria-pressed=true]{background:var(--accent);color:var(--accent-text,#fff);border-color:var(--accent)}
${p}btn:disabled{opacity:.5;cursor:default}
${p}wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
${p}tog{display:flex;align-items:center;gap:8px;cursor:pointer;min-height:32px;font-size:.92em}
${p}tog input{width:20px;height:20px;margin:0;accent-color:var(--accent)}
${p}sel{display:grid;gap:3px;font-size:.92em}
${p}sel select,${p}inp{font:inherit;color:var(--text);background:var(--panel-2);border:1px solid var(--line);border-radius:8px;padding:7px 8px;min-height:38px;max-width:100%;box-sizing:border-box}
${p}out{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}
${p}out div{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 8px;min-width:0}
${p}out b{display:block;font-size:1.05em;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
${p}out span{display:block;font-size:.78em;color:var(--muted)}
${p}h{font-weight:700;font-size:.9em;margin:2px 0 0;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
${p}msg{min-height:1.3em;color:var(--accent);font-weight:600;font-size:.92em}
${p}note{font-size:.85em;color:var(--muted);margin:0}
:root[data-form="tv"] ${p}btn{min-height:52px;padding:10px 20px}
:root[data-form="tv"] ${p}sel select{min-height:48px}
`;
}

const SVGNS = "http://www.w3.org/2000/svg";
// h("div", attrs, ...kids); tag "svg:path" makes an SVG element.
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === "class") { if (svg) e.setAttribute("class", v); else e.className = v; }
    else if (k === "text") e.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : String(c));
  return e;
}

function makeKit(id, root, ctx, extraCss = "") {
  ctx = ctx || {};
  const P = `sim-${id}-`;
  if (!document.querySelector(`style[data-sim="${id}"]`)) {
    const s = document.createElement("style");
    s.dataset.sim = id;
    s.textContent = kitCss(id) + extraCss;
    document.head.appendChild(s);
  }
  const cleanups = [];
  let uid = 0;
  const nextId = () => `${P}${++uid}-${Math.random().toString(36).slice(2, 7)}`;
  const K = {
    P, h, nextId,
    reduced: !!ctx.reducedMotion,
    lowEnd: !!ctx.lowEnd,
    changed() { try { ctx.onChange && ctx.onChange(); } catch (e) { /* host errors are not ours */ } },
    say(t) { try { ctx.say && ctx.say(t); } catch (e) { /* optional */ } },
    on(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); },
    cleanup(fn) { cleanups.push(fn); },
    // Labelled range. fmt(v) -> readout text. onInput(v) fires on learner input.
    slider({ label, min, max, step = 1, value, fmt: f = (x) => String(x), onInput }) {
      const iid = nextId();
      const out = h("output", { for: iid });
      const input = h("input", { type: "range", id: iid, min, max, step, value });
      const wrap = h("div", { class: P + "ctl" }, h("label", { for: iid, text: label }), out, input);
      const show = () => { out.textContent = f(Number(input.value)); input.setAttribute("aria-valuetext", out.textContent); };
      show();
      input.addEventListener("input", () => { show(); onInput && onInput(Number(input.value)); K.changed(); });
      return { el: wrap, input, get: () => Number(input.value), set(v) { input.value = v; show(); } };
    },
    toggle({ label, checked = false, onChange }) {
      const input = h("input", { type: "checkbox" });
      input.checked = checked;
      input.addEventListener("change", () => { onChange && onChange(input.checked); K.changed(); });
      return { el: h("label", { class: P + "tog" }, input, h("span", { text: label })), input, get: () => input.checked, set(v) { input.checked = !!v; } };
    },
    select({ label, options, value, onChange }) {
      const iid = nextId();
      const sel = h("select", { id: iid }, options.map(([v, t]) => h("option", { value: v, text: t })));
      sel.value = value;
      sel.addEventListener("change", () => { onChange && onChange(sel.value); K.changed(); });
      return { el: h("div", { class: P + "sel" }, h("label", { for: iid, text: label }), sel), input: sel, get: () => sel.value, set(v) { sel.value = v; } };
    },
    button(label, onClick, attrs = {}) {
      return h("button", Object.assign({ type: "button", class: P + "btn", text: label, onclick: onClick }, attrs));
    },
    heading(t) { return h("div", { class: P + "h", text: t }); },
    // Readout tiles: list of [key, label]. set(key, text).
    readouts(list) {
      const map = {};
      const el = h("div", { class: P + "out", "aria-live": "polite" }, list.map(([key, lab]) => { const b = h("b", { text: "—" }); map[key] = b; return h("div", null, b, h("span", { text: lab })); }));
      return { el, set(key, t) { if (map[key] && map[key].textContent !== t) map[key].textContent = t; } };
    },
    layout(stageKids, panelKids) {
      const wrap = h("div", { class: P + "wrap" }, h("div", { class: P + "stage" }, stageKids), h("div", { class: P + "panel" }, panelKids));
      root.append(wrap);
      cleanups.push(() => wrap.remove());
      return wrap;
    },
    destroy() { while (cleanups.length) { try { cleanups.pop()(); } catch (e) { /* keep going */ } } },
  };
  return K;
}
/* ---- end sim kit ---- */

/* =========================== listen-speak: phrase lists =========================== */
// Small original lists of everyday phrases. Each phrase: [text, English meaning, romanization (for ja/zh/ko)].
// Picture words: [text, English, emoji, romanization].
const PICS = ["💧", "🍎", "🐱", "🐶", "🏠", "📖", "☀️", "🍞", "🚗", "🌳"];
const PIC_EN = ["water", "apple", "cat", "dog", "house", "book", "sun", "bread", "car", "tree"];
const mkWords = (list, roms) => list.map((t, i) => [t, PIC_EN[i], PICS[i], roms ? roms[i] : null]);
const LANGS = {
  es: { name: "Spanish", tag: "es-ES", phrases: [
    ["Hola.", "Hello."], ["Buenos días.", "Good morning."], ["Buenas noches.", "Good night."], ["Gracias.", "Thank you."], ["Por favor.", "Please."],
    ["Sí.", "Yes."], ["No.", "No."], ["Perdón.", "Excuse me."], ["Lo siento.", "I'm sorry."], ["Adiós.", "Goodbye."],
    ["Hasta mañana.", "See you tomorrow."], ["¿Cómo estás?", "How are you?"], ["Estoy bien, gracias.", "I'm fine, thanks."], ["¿Cómo te llamas?", "What is your name?"], ["Me llamo Ana.", "My name is Ana."],
    ["Mucho gusto.", "Nice to meet you."], ["¿Dónde está el baño?", "Where is the bathroom?"], ["¿Cuánto cuesta?", "How much does it cost?"], ["No entiendo.", "I don't understand."], ["¿Hablas inglés?", "Do you speak English?"],
    ["Tengo hambre.", "I'm hungry."], ["Uno, dos, tres.", "One, two, three."], ["De nada.", "You're welcome."]],
    words: mkWords(["agua", "manzana", "gato", "perro", "casa", "libro", "sol", "pan", "coche", "árbol"]) },
  fr: { name: "French", tag: "fr-FR", phrases: [
    ["Bonjour.", "Hello."], ["Bonsoir.", "Good evening."], ["Bonne nuit.", "Good night."], ["Merci.", "Thank you."], ["S'il vous plaît.", "Please."],
    ["Oui.", "Yes."], ["Non.", "No."], ["Excusez-moi.", "Excuse me."], ["Je suis désolé.", "I'm sorry."], ["Au revoir.", "Goodbye."],
    ["À demain.", "See you tomorrow."], ["Comment ça va ?", "How are you?"], ["Ça va bien, merci.", "I'm fine, thanks."], ["Comment tu t'appelles ?", "What is your name?"], ["Je m'appelle Ana.", "My name is Ana."],
    ["Enchanté.", "Nice to meet you."], ["Où sont les toilettes ?", "Where is the bathroom?"], ["Combien ça coûte ?", "How much does it cost?"], ["Je ne comprends pas.", "I don't understand."], ["Tu parles anglais ?", "Do you speak English?"],
    ["J'ai faim.", "I'm hungry."], ["Un, deux, trois.", "One, two, three."], ["De rien.", "You're welcome."]],
    words: mkWords(["eau", "pomme", "chat", "chien", "maison", "livre", "soleil", "pain", "voiture", "arbre"]) },
  de: { name: "German", tag: "de-DE", phrases: [
    ["Hallo.", "Hello."], ["Guten Morgen.", "Good morning."], ["Gute Nacht.", "Good night."], ["Danke.", "Thank you."], ["Bitte.", "Please."],
    ["Ja.", "Yes."], ["Nein.", "No."], ["Entschuldigung.", "Excuse me."], ["Es tut mir leid.", "I'm sorry."], ["Auf Wiedersehen.", "Goodbye."],
    ["Bis morgen.", "See you tomorrow."], ["Wie geht es dir?", "How are you?"], ["Mir geht es gut, danke.", "I'm fine, thanks."], ["Wie heißt du?", "What is your name?"], ["Ich heiße Ana.", "My name is Ana."],
    ["Freut mich.", "Nice to meet you."], ["Wo ist die Toilette?", "Where is the bathroom?"], ["Wie viel kostet das?", "How much does it cost?"], ["Ich verstehe nicht.", "I don't understand."], ["Sprichst du Englisch?", "Do you speak English?"],
    ["Ich habe Hunger.", "I'm hungry."], ["Eins, zwei, drei.", "One, two, three."], ["Gern geschehen.", "You're welcome."]],
    words: mkWords(["Wasser", "Apfel", "Katze", "Hund", "Haus", "Buch", "Sonne", "Brot", "Auto", "Baum"]) },
  it: { name: "Italian", tag: "it-IT", phrases: [
    ["Ciao.", "Hello."], ["Buongiorno.", "Good morning."], ["Buonanotte.", "Good night."], ["Grazie.", "Thank you."], ["Per favore.", "Please."],
    ["Sì.", "Yes."], ["No.", "No."], ["Scusi.", "Excuse me."], ["Mi dispiace.", "I'm sorry."], ["Arrivederci.", "Goodbye."],
    ["A domani.", "See you tomorrow."], ["Come stai?", "How are you?"], ["Sto bene, grazie.", "I'm fine, thanks."], ["Come ti chiami?", "What is your name?"], ["Mi chiamo Ana.", "My name is Ana."],
    ["Piacere.", "Nice to meet you."], ["Dov'è il bagno?", "Where is the bathroom?"], ["Quanto costa?", "How much does it cost?"], ["Non capisco.", "I don't understand."], ["Parli inglese?", "Do you speak English?"],
    ["Ho fame.", "I'm hungry."], ["Uno, due, tre.", "One, two, three."], ["Prego.", "You're welcome."]],
    words: mkWords(["acqua", "mela", "gatto", "cane", "casa", "libro", "sole", "pane", "macchina", "albero"]) },
  pt: { name: "Portuguese", tag: "pt-BR", phrases: [
    ["Olá.", "Hello."], ["Bom dia.", "Good morning."], ["Boa noite.", "Good night."], ["Obrigado.", "Thank you."], ["Por favor.", "Please."],
    ["Sim.", "Yes."], ["Não.", "No."], ["Com licença.", "Excuse me."], ["Desculpe.", "I'm sorry."], ["Tchau.", "Goodbye."],
    ["Até amanhã.", "See you tomorrow."], ["Como você está?", "How are you?"], ["Estou bem, obrigado.", "I'm fine, thanks."], ["Qual é o seu nome?", "What is your name?"], ["Meu nome é Ana.", "My name is Ana."],
    ["Muito prazer.", "Nice to meet you."], ["Onde fica o banheiro?", "Where is the bathroom?"], ["Quanto custa?", "How much does it cost?"], ["Não entendo.", "I don't understand."], ["Você fala inglês?", "Do you speak English?"],
    ["Estou com fome.", "I'm hungry."], ["Um, dois, três.", "One, two, three."], ["De nada.", "You're welcome."]],
    words: mkWords(["água", "maçã", "gato", "cachorro", "casa", "livro", "sol", "pão", "carro", "árvore"]) },
  ja: { name: "Japanese", tag: "ja-JP", cjk: true, phrases: [
    ["こんにちは", "Hello.", "konnichiwa"], ["おはようございます", "Good morning.", "ohayō gozaimasu"], ["おやすみなさい", "Good night.", "oyasumi nasai"], ["ありがとう", "Thank you.", "arigatō"], ["お願いします", "Please.", "onegaishimasu"],
    ["はい", "Yes.", "hai"], ["いいえ", "No.", "iie"], ["すみません", "Excuse me.", "sumimasen"], ["ごめんなさい", "I'm sorry.", "gomen nasai"], ["さようなら", "Goodbye.", "sayōnara"],
    ["また明日", "See you tomorrow.", "mata ashita"], ["お元気ですか", "How are you?", "o-genki desu ka"], ["元気です、ありがとう", "I'm fine, thanks.", "genki desu, arigatō"], ["お名前は何ですか", "What is your name?", "o-namae wa nan desu ka"], ["私はアナです", "My name is Ana.", "watashi wa Ana desu"],
    ["はじめまして", "Nice to meet you.", "hajimemashite"], ["トイレはどこですか", "Where is the bathroom?", "toire wa doko desu ka"], ["いくらですか", "How much does it cost?", "ikura desu ka"], ["わかりません", "I don't understand.", "wakarimasen"], ["英語を話せますか", "Can you speak English?", "eigo o hanasemasu ka"],
    ["お腹がすきました", "I'm hungry.", "onaka ga sukimashita"], ["いち、に、さん", "One, two, three.", "ichi, ni, san"], ["どういたしまして", "You're welcome.", "dō itashimashite"]],
    words: mkWords(["水", "りんご", "猫", "犬", "家", "本", "太陽", "パン", "車", "木"], ["mizu", "ringo", "neko", "inu", "ie", "hon", "taiyō", "pan", "kuruma", "ki"]) },
  zh: { name: "Chinese (Mandarin)", tag: "zh-CN", cjk: true, phrases: [
    ["你好", "Hello.", "nǐ hǎo"], ["早上好", "Good morning.", "zǎoshang hǎo"], ["晚安", "Good night.", "wǎn'ān"], ["谢谢", "Thank you.", "xièxie"], ["请", "Please.", "qǐng"],
    ["是的", "Yes.", "shì de"], ["不是", "No (it isn't).", "bú shì"], ["不好意思", "Excuse me.", "bù hǎoyìsi"], ["对不起", "I'm sorry.", "duìbuqǐ"], ["再见", "Goodbye.", "zàijiàn"],
    ["明天见", "See you tomorrow.", "míngtiān jiàn"], ["你好吗？", "How are you?", "nǐ hǎo ma"], ["我很好，谢谢。", "I'm fine, thanks.", "wǒ hěn hǎo, xièxie"], ["你叫什么名字？", "What is your name?", "nǐ jiào shénme míngzi"], ["我叫安娜。", "My name is Anna.", "wǒ jiào Ānnà"],
    ["很高兴认识你。", "Nice to meet you.", "hěn gāoxìng rènshi nǐ"], ["洗手间在哪里？", "Where is the bathroom?", "xǐshǒujiān zài nǎlǐ"], ["多少钱？", "How much does it cost?", "duōshao qián"], ["我不明白。", "I don't understand.", "wǒ bù míngbai"], ["你会说英语吗？", "Can you speak English?", "nǐ huì shuō Yīngyǔ ma"],
    ["我饿了。", "I'm hungry.", "wǒ è le"], ["一、二、三", "One, two, three.", "yī, èr, sān"], ["不客气", "You're welcome.", "bú kèqi"]],
    words: mkWords(["水", "苹果", "猫", "狗", "房子", "书", "太阳", "面包", "汽车", "树"], ["shuǐ", "píngguǒ", "māo", "gǒu", "fángzi", "shū", "tàiyáng", "miànbāo", "qìchē", "shù"]) },
  ko: { name: "Korean", tag: "ko-KR", cjk: true, phrases: [
    ["안녕하세요", "Hello.", "annyeonghaseyo"], ["좋은 아침이에요", "Good morning.", "joeun achimieyo"], ["안녕히 주무세요", "Good night.", "annyeonghi jumuseyo"], ["감사합니다", "Thank you.", "gamsahamnida"], ["주세요", "Please (give me).", "juseyo"],
    ["네", "Yes.", "ne"], ["아니요", "No.", "aniyo"], ["실례합니다", "Excuse me.", "sillyehamnida"], ["죄송합니다", "I'm sorry.", "joesonghamnida"], ["안녕히 계세요", "Goodbye (to someone staying).", "annyeonghi gyeseyo"],
    ["내일 봐요", "See you tomorrow.", "naeil bwayo"], ["잘 지내요?", "How are you?", "jal jinaeyo"], ["잘 지내요, 고마워요.", "I'm fine, thanks.", "jal jinaeyo, gomawoyo"], ["이름이 뭐예요?", "What is your name?", "ireumi mwoyeyo"], ["제 이름은 아나예요.", "My name is Ana.", "je ireumeun Anayeyo"],
    ["만나서 반가워요.", "Nice to meet you.", "mannaseo bangawoyo"], ["화장실이 어디예요?", "Where is the bathroom?", "hwajangsiri eodiyeyo"], ["얼마예요?", "How much does it cost?", "eolmayeyo"], ["이해가 안 돼요.", "I don't understand.", "ihaega an dwaeyo"], ["영어 할 줄 아세요?", "Can you speak English?", "yeongeo hal jul aseyo"],
    ["배고파요.", "I'm hungry.", "baegopayo"], ["하나, 둘, 셋", "One, two, three.", "hana, dul, set"], ["천만에요.", "You're welcome.", "cheonmaneyo"]],
    words: mkWords(["물", "사과", "고양이", "개", "집", "책", "해", "빵", "자동차", "나무"], ["mul", "sagwa", "goyangi", "gae", "jip", "chaek", "hae", "ppang", "jadongcha", "namu"]) },
  en: { name: "English (ESL)", tag: "en-US", phrases: [
    ["Hello.", "a greeting for any time"], ["Good morning.", "a greeting before noon"], ["Good night.", "said before bed"], ["Thank you.", "thanks"], ["Please.", "a polite request word"],
    ["Yes.", "agreeing"], ["No.", "disagreeing"], ["Excuse me.", "getting attention politely"], ["I'm sorry.", "an apology"], ["Goodbye.", "leaving"],
    ["See you tomorrow.", "goodbye until the next day"], ["How are you?", "asking about someone's day"], ["I'm fine, thanks.", "answering How are you?"], ["What is your name?", "asking a name"], ["My name is Ana.", "giving your name"],
    ["Nice to meet you.", "said when you first meet"], ["Where is the bathroom?", "asking for the toilet"], ["How much does it cost?", "asking a price"], ["I don't understand.", "asking for help with meaning"], ["Can you help me?", "asking for help"],
    ["I'm hungry.", "you want food"], ["One, two, three.", "counting"], ["You're welcome.", "a reply to Thank you"]],
    words: mkWords(["water", "apple", "cat", "dog", "house", "book", "sun", "bread", "car", "tree"]) },
};
const LANG_CODES = Object.keys(LANGS);

/* =========================== listen-speak: pure model =========================== */
// Accent-insensitive normal form: lower case, accents stripped (Latin-script letters only), punctuation removed.
function normalize(s, cjk = false) {
  let t = String(s || "").toLowerCase().replace(/ß/g, "ss").replace(/œ/g, "oe").replace(/æ/g, "ae");
  if (!cjk || /[a-zÀ-ɏ]/.test(t)) t = t.normalize("NFD").replace(/[̀-ͯ]/g, ""); // keep Japanese voicing marks and Hangul intact
  t = t.normalize("NFC").replace(/['’`]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return cjk ? t.replace(/\s+/g, "") : t.replace(/\s+/g, " ");
}
// Collapse long vowels in romanized Japanese so "arigatou", "arigatoo" and "arigatō" agree.
const roma = (t) => t.replace(/ou/g, "o").replace(/oo/g, "o").replace(/uu/g, "u");
function lev(a, b) {
  a = [...a]; b = [...b];
  const m = a.length, n = b.length;
  if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function similarity(a, b) {
  const la = [...a].length, lb = [...b].length;
  if (!la && !lb) return 1;
  return 1 - lev(a, b) / Math.max(la, lb);
}
// Best similarity of an answer to an item (text, and romanization for ja/zh/ko). Returns 0..1.
function score(code, item, typed) {
  const L = LANGS[code], cjk = !!L.cjk;
  const said = normalize(typed, cjk);
  let best = similarity(said, normalize(item[0], cjk));
  const rom = item.length > 3 ? item[3] : item[2];
  if (cjk && rom) {
    let a = said, b = normalize(rom, true);
    if (code === "ja") { a = roma(a); b = roma(b); }
    best = Math.max(best, similarity(a, b));
  }
  return best;
}
const TOL = { strict: 0.95, normal: 0.8, relaxed: 0.65 };
// Pick the best installed voice for a BCP-47 tag from a list of {lang, name} (pure, so it can be tested).
function pickVoice(voices, tag) {
  const norm = (x) => String(x || "").replace(/_/g, "-").toLowerCase();
  const t = norm(tag), primary = t.split("-")[0];
  const list = Array.from(voices || []);
  return list.find((v) => norm(v.lang) === t) || list.find((v) => norm(v.lang).split("-")[0] === primary) || null;
}
const label = (code, item) => (LANGS[code].cjk && (item.length > 3 ? item[3] : item[2]) ? `${item[0]} (${item.length > 3 ? item[3] : item[2]})` : item[0]);
// A listening round: target + 4 options. kind "pics" uses picture words, "phrase" uses phrases.
function makeRound(r, code, kind) {
  const L = LANGS[code];
  const pool = kind === "pics" ? L.words : L.phrases;
  const idx = r.sample(pool.map((_, i) => i), 4);
  return { code, kind, target: idx[0], options: r.shuffle(idx.slice()) };
}

export const model = {
  LANGS, LANG_CODES, TOL, normalize, lev, similarity, score, pickVoice, makeRound, label, roma,
  passes: (code, item, typed, tol = "normal") => score(code, item, typed) >= (TOL[tol] || TOL.normal) - 1e-9,
  initialState: () => ({ lang: "es", mode: "pics", rate: 0.9, tol: "normal", score: 0, tries: 0, streak: 0, best: 0, correct: { pick: 0, dict: 0, speak: 0 }, langsRight: [], slowDict: 0, lastSim: null, plays: 0 }),
  // Record a result (pure). kind: "pick" | "dict" | "speak".
  record(S, kind, ok, sim = null) {
    const correct = { ...S.correct };
    if (ok) correct[kind] = (correct[kind] || 0) + 1;
    const streak = ok ? S.streak + 1 : 0;
    const langsRight = ok && !S.langsRight.includes(S.lang) ? [...S.langsRight, S.lang].sort() : S.langsRight.slice();
    return { ...S, correct, streak, best: Math.max(S.best, streak), score: S.score + (ok ? 1 : 0), tries: S.tries + 1, langsRight,
      slowDict: S.slowDict + (ok && kind === "dict" && S.rate < 0.8 ? 1 : 0), lastSim: sim == null ? S.lastSim : Math.round(sim * 100) };
  },
  snapshot(S) {
    return { lang: S.lang, langName: LANGS[S.lang].name, tag: LANGS[S.lang].tag, mode: S.mode, rate: S.rate, slow: S.rate < 0.8, tol: S.tol, score: S.score, tries: S.tries,
      streak: S.streak, best: S.best, correct: { ...S.correct }, langsRight: S.langsRight.slice(), slowDict: S.slowDict, lastSim: S.lastSim, plays: S.plays };
  },
};

/* =========================== listen-speak: sim =========================== */
const ID = "listen-speak";
export default {
  id: ID,
  title: "Listen & speak lab",
  area: "languages",
  category: "spanish",
  grades: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12", "college"],
  icon: "🗣️",
  desc: "Hear everyday phrases in nine languages, pick the picture or phrase, type what you hear, and practise saying it aloud with a similarity score.",
  topics: ["listening", "speaking", "pronunciation", "dictation", "spanish", "french", "german", "italian", "portuguese", "japanese", "chinese", "mandarin", "korean", "english", "esl", "greetings", "common phrases", "vocabulary"],
  lesson: `# Learn by ear
Listening and speaking go together: the more clearly you hear a phrase, the better you can say it. This lab uses your device's built-in **speech voices** to read short everyday phrases in Spanish, French, German, Italian, Portuguese, Japanese, Chinese (Mandarin), Korean and English.

# What to try
- **Hear it, pick the picture** and **Hear it, pick the phrase**: press **Play**, listen, then choose. Play it as often as you like.
- **Dictation**: listen and type exactly what you hear. Accents and capital letters do not count against you, and small slips are allowed (set the tolerance). For Japanese, Chinese and Korean you may type the romanized form, such as *arigato*, *xiexie* or *gamsahamnida*.
- **Speak**: play the model, then press **Speak** and say it. Where the browser offers speech recognition, the lab compares what it heard with the target and gives a similarity score. If it does not, say the phrase aloud and rate yourself honestly.

Use the **speed** slider to slow the voice down; slow listening is a great way to notice sounds. Voices are installed on most devices and work offline; if a language has no voice installed, your device may read it with the wrong accent. Speech recognition in some browsers sends audio to an online service and needs a network connection and microphone permission. Nothing plays until you press a button.`,

  mount(root, ctx) {
    const extra = `
.sim-${ID}-big{font-size:1.15em;font-weight:700;min-height:52px;padding:10px 22px}
.sim-${ID}-opts{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
.sim-${ID}-opt{min-height:56px;border:2px solid var(--line);border-radius:12px;background:var(--panel);color:var(--text);font:600 1em system-ui,sans-serif;cursor:pointer;padding:8px;text-align:center}
.sim-${ID}-opt.pic{font-size:2.4em;min-height:84px}
.sim-${ID}-opt.ok{border-color:#16a34a;border-width:3px}.sim-${ID}-opt.bad{border-color:#dc2626;border-width:3px;border-style:dashed}
.sim-${ID}-target{font-size:1.3em;font-weight:700}
.sim-${ID}-warn{font-size:.88em;color:#b45309;background:color-mix(in srgb,#f59e0b 14%,transparent);border-radius:8px;padding:6px 8px}
.sim-${ID}-meter{height:12px;border-radius:6px;background:var(--panel-2);border:1px solid var(--line);overflow:hidden}
.sim-${ID}-meter i{display:block;height:100%;background:var(--accent);width:0}
`;
    const K = makeKit(ID, root, ctx, extra);
    let S = model.initialState();
    const rng = makeRng((Math.random() * 4294967296) >>> 0);
    const W = typeof window !== "undefined" ? window : {};
    const synth = W.speechSynthesis && typeof W.SpeechSynthesisUtterance === "function" ? W.speechSynthesis : null;
    const SR = W.SpeechRecognition || W.webkitSpeechRecognition || null;
    let voices = [], round = null, done = false, rec = null, listening = false;
    const loadVoices = () => { try { voices = synth ? synth.getVoices() : []; } catch (e) { voices = []; } showVoice(); };
    if (synth) {
      try { synth.addEventListener ? K.on(synth, "voiceschanged", loadVoices) : (synth.onvoiceschanged = loadVoices); } catch (e) { /* ok */ }
      K.cleanup(() => { try { synth.cancel(); } catch (e) { /* ok */ } });
    }
    K.cleanup(() => { try { if (rec) rec.abort(); } catch (e) { /* ok */ } rec = null; });

    const round1 = (v) => Math.round(v * 10) / 10;
    const langSel = K.select({ label: "Language", options: LANG_CODES.map((c) => [c, LANGS[c].name]), value: S.lang, onChange: (v) => { S = { ...S, lang: v }; loadVoices(); newRound(); } });
    const modeSel = K.select({ label: "Activity", options: [["pics", "Hear it, pick the picture"], ["phrase", "Hear it, pick the phrase"], ["dict", "Dictation (type what you hear)"], ["speak", "Speak"]], value: S.mode, onChange: (v) => { S = { ...S, mode: v }; newRound(); } });
    const rateS = K.slider({ label: "Speed", min: 0.5, max: 1.2, step: 0.1, value: S.rate, fmt: (v) => `${fmt(v, 1)}× ${v < 0.8 ? "(slow)" : v <= 1.05 ? "(normal)" : "(fast)"}`, onInput: (v) => { S = { ...S, rate: round1(v) }; } });
    const tolSel = K.select({ label: "Dictation tolerance", options: [["strict", "Strict (95%)"], ["normal", "Normal (80%)"], ["relaxed", "Relaxed (65%)"]], value: S.tol, onChange: (v) => { S = { ...S, tol: v }; } });
    const voiceNote = h("p", { class: K.P + "note" });
    const support = h("div", { class: K.P + "warn", role: "note" });
    const playB = K.button("▶ Play", () => play(), { class: `${K.P}btn ${K.P}big` });
    const nextB = K.button("Next", () => newRound());
    const prompt = h("div", { class: K.P + "target", "aria-live": "polite" });
    const opts = h("div", { class: K.P + "opts", role: "group", "aria-label": "Answer choices" });
    const typeIn = h("input", { type: "text", class: K.P + "inp", "aria-label": "Type what you hear", autocomplete: "off", autocapitalize: "off", spellcheck: "false", style: "flex:1 1 220px" });
    const checkB = K.button("Check", () => checkDict());
    K.on(typeIn, "keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); checkDict(); } });
    const dictRow = h("div", { class: K.P + "btns" }, typeIn, checkB);
    const speakB = K.button("🎤 Speak", () => speak(), { class: `${K.P}btn ${K.P}big` });
    const selfRow = h("div", { class: K.P + "btns", role: "group", "aria-label": "Rate yourself" },
      K.button("✓ I said it well", () => selfRate(true)), K.button("~ Almost", () => selfRate(false)), K.button("↻ Try again", () => { msg.textContent = "Play the model again and copy its rhythm."; }));
    const meter = h("div", { class: K.P + "meter", role: "img", "aria-label": "similarity" }, h("i"));
    const msg = h("div", { class: K.P + "msg", "aria-live": "polite" });
    const out = K.readouts([["score", "Mastery score"], ["streak", "Streak"], ["best", "Best streak"], ["sim", "Last similarity"], ["langs", "Languages right"]]);

    function item() { const L = LANGS[S.lang]; return round ? (round.kind === "pics" ? L.words : L.phrases)[round.target] : null; }
    function showVoice() {
      const v = pickVoice(voices, LANGS[S.lang].tag);
      voiceNote.textContent = !synth ? "" : v ? `Voice: ${v.name} (${v.lang}).` : voices.length ? `No ${LANGS[S.lang].name} voice is installed, so your device may use a different accent. You can add voices in your system's speech settings.` : "Voices load when your device is ready.";
    }
    function play() {
      const it = item();
      if (!it) return;
      if (!synth) { msg.textContent = S.mode === "dict" ? `Speech is not available in this browser. The phrase was: ${label(S.lang, it)}` : "Speech is not available in this browser: read the words instead."; if (S.mode === "pics" || S.mode === "phrase") prompt.textContent = label(S.lang, it); return; }
      try {
        synth.cancel();
        const u = new W.SpeechSynthesisUtterance(it[0]);
        u.lang = LANGS[S.lang].tag; u.rate = S.rate;
        const v = pickVoice(voices.length ? voices : synth.getVoices(), u.lang);
        if (v) u.voice = v;
        synth.speak(u);
        S = { ...S, plays: S.plays + 1 };
      } catch (e) { msg.textContent = "The voice could not start."; }
    }
    function newRound() {
      try { if (synth) synth.cancel(); } catch (e) { /* ok */ }
      const kind = S.mode === "pics" ? "pics" : "phrase";
      round = makeRound(rng, S.lang, kind); done = false;
      msg.textContent = ""; typeIn.value = ""; meter.firstChild.style.width = "0";
      const L = LANGS[S.lang], it = item();
      opts.replaceChildren();
      dictRow.style.display = S.mode === "dict" ? "" : "none";
      speakB.style.display = S.mode === "speak" && SR ? "" : "none";
      selfRow.style.display = S.mode === "speak" && !SR ? "" : "none";
      meter.style.display = S.mode === "speak" || S.mode === "dict" ? "" : "none";
      if (S.mode === "pics" || S.mode === "phrase") {
        prompt.textContent = "Press Play and choose what you hear.";
        for (const k of round.options) {
          const o = (kind === "pics" ? L.words : L.phrases)[k];
          opts.append(h("button", { type: "button", class: `${K.P}opt ${kind === "pics" ? "pic" : ""}`, "aria-label": kind === "pics" ? o[1] : label(S.lang, o), onclick: (e) => pick(k, e.currentTarget) }, kind === "pics" ? o[2] : label(S.lang, o)));
        }
      } else if (S.mode === "dict") prompt.textContent = "Press Play, then type what you hear.";
      else prompt.textContent = `Say: ${label(S.lang, it)} — “${it[1]}”`;
      support.textContent = [!synth ? "Speech synthesis isn't available in this browser, so phrases are shown as text." : "", S.mode === "speak" && !SR ? "Speech recognition isn't available in this browser — say the phrase aloud, then use the self-check buttons." : ""].filter(Boolean).join(" ");
      support.style.display = support.textContent ? "" : "none";
      showVoice(); update(); K.changed();
    }
    function finish(kind, ok, sim, text) {
      done = true;
      S = model.record(S, kind, ok, sim);
      msg.textContent = text;
      K.say(ok ? "Correct" : "Not quite");
      update(); K.changed();
    }
    function pick(k, btn) {
      if (done) return;
      const ok = k === round.target, it = item();
      [...opts.children].forEach((b, i) => { if (round.options[i] === round.target) b.classList.add("ok"); });
      if (!ok) btn.classList.add("bad");
      finish("pick", ok, null, ok ? `✓ Yes: ${label(S.lang, it)} = ${it[1]}` : `✗ It was ${label(S.lang, it)} (${it[1]}).`);
    }
    function checkDict() {
      if (done || !typeIn.value.trim()) return;
      const it = item(), sim = score(S.lang, it, typeIn.value), ok = sim >= TOL[S.tol] - 1e-9;
      meter.firstChild.style.width = Math.round(sim * 100) + "%";
      finish("dict", ok, sim, `${ok ? "✓" : "✗"} ${Math.round(sim * 100)}% match. The phrase: ${label(S.lang, it)} — “${it[1]}”`);
    }
    function selfRate(good) {
      if (done) return;
      const it = item();
      finish("speak", good, null, good ? `✓ Great! ${label(S.lang, it)}` : "Keep practising: play the model again, then try once more.");
    }
    function speak() {
      if (done || !SR) return;
      if (listening) { try { rec.stop(); } catch (e) { /* ok */ } return; }
      try {
        rec = new SR();
        rec.lang = LANGS[S.lang].tag; rec.interimResults = false; rec.maxAlternatives = 3;
        rec.onresult = (e) => {
          const it = item();
          let best = 0, heard = "";
          const res = e.results && e.results[0];
          for (let i = 0; res && i < res.length; i++) { const s = score(S.lang, it, res[i].transcript); if (s > best) { best = s; heard = res[i].transcript; } }
          meter.firstChild.style.width = Math.round(best * 100) + "%";
          finish("speak", best >= 0.8, best, `Heard: “${heard}” — ${Math.round(best * 100)}% similar. ${best >= 0.8 ? "✓ Well said!" : "Try again, a little slower."}`);
        };
        rec.onerror = (e) => { msg.textContent = e && e.error === "not-allowed" ? "Microphone permission was refused. Use the self-check instead." : e && e.error === "network" ? "Speech recognition needs a network connection in this browser." : "Nothing was recognised. Try again."; if (e && (e.error === "not-allowed" || e.error === "network")) selfRow.style.display = ""; };
        rec.onend = () => { listening = false; speakB.textContent = "🎤 Speak"; };
        rec.start(); listening = true; speakB.textContent = "■ Stop listening"; msg.textContent = "Listening…";
      } catch (e) { msg.textContent = "Speech recognition could not start. Use the self-check instead."; selfRow.style.display = ""; }
    }
    function update() {
      const st = model.snapshot(S);
      out.set("score", `${st.score} / ${st.tries}`); out.set("streak", String(st.streak)); out.set("best", String(st.best));
      out.set("sim", st.lastSim == null ? "—" : st.lastSim + "%");
      out.set("langs", st.langsRight.length ? st.langsRight.map((c) => LANGS[c].name.split(" ")[0]).join(", ") : "none yet");
    }

    K.layout(
      [h("div", { class: K.P + "btns" }, playB, nextB), prompt, support, opts, dictRow, h("div", { class: K.P + "btns" }, speakB), selfRow, meter, msg],
      [K.heading("Settings"), langSel.el, modeSel.el, rateS.el, tolSel.el, voiceNote, out.el,
        h("p", { class: K.P + "note", text: "Audio plays only when you press Play. Recognition, where available, may need a network connection and microphone permission." })]
    );
    loadVoices();
    newRound();
    return { destroy() { K.destroy(); }, state() { return model.snapshot(S); } };
  },

  challenges: [
    { text: "Get **5** listening answers right (pick the picture or the phrase).", check: (s) => s.correct.pick >= 5, hint: "Play each one as many times as you need before choosing." },
    { text: "Pass **3** dictations.", check: (s) => s.correct.dict >= 3, hint: "Accents and capitals don't matter. Start with short phrases and the Relaxed tolerance." },
    { text: "Pass a dictation with the speed set to **slow** (below 0.8×).", check: (s) => s.slowDict >= 1, hint: "Drag the Speed slider to 0.7× or lower before you press Play." },
    { text: "Complete **3** speaking practices well (80%+ similarity, or rated 'I said it well').", check: (s) => s.correct.speak >= 3, hint: "Play the model first, then copy its rhythm and melody." },
    { text: "Get answers right in **3 different languages**.", check: (s) => s.langsRight.length >= 3, hint: "Switch the Language menu: picture rounds are a friendly place to start." },
    { text: "Reach a **streak of 8** correct answers.", check: (s) => s.best >= 8, hint: "Any activity counts; a miss resets the streak." },
  ],

  quiz(r) {
    const out = [];
    const latin = ["es", "fr", "de", "it", "pt"];
    // 1. meaning of a phrase
    const c1 = r.pick(LANG_CODES.filter((c) => c !== "en")), L1 = LANGS[c1];
    const i1 = r.int(0, L1.phrases.length - 1), p1 = L1.phrases[i1];
    const wrong1 = r.shuffle(L1.phrases.filter((_, i) => i !== i1).map((p) => p[1]));
    out.push(choiceP(r, { q: `In ${L1.name}, what does “${label(c1, p1)}” mean?`, correct: p1[1], wrong: wrong1,
      hints: ["Think about when you would say it: greeting, thanking, asking…"], steps: [`“${label(c1, p1)}” means “${p1[1]}”`], data: { lang: c1, i: i1 } }));
    // 2. which phrase means ...
    const c2 = r.pick(LANG_CODES.filter((c) => c !== "en")), L2 = LANGS[c2];
    const i2 = r.int(0, L2.phrases.length - 1), p2 = L2.phrases[i2];
    out.push(choiceP(r, { q: `Which ${L2.name} phrase means “${p2[1]}”?`, correct: label(c2, p2), wrong: r.shuffle(L2.phrases.filter((_, i) => i !== i2).map((p) => label(c2, p))),
      hints: ["Look for words you already know inside each phrase."], steps: [`“${p2[1]}” is “${label(c2, p2)}”`], data: { lang: c2, i: i2 } }));
    // 3. language tags used by speech engines
    const c3 = r.pick(LANG_CODES);
    out.push(choiceP(r, { q: `Speech voices use language tags. Which tag asks for ${LANGS[c3].name}${c3 === "pt" ? " (as spoken in Brazil)" : ""}?`, correct: LANGS[c3].tag, wrong: r.shuffle(LANG_CODES.filter((c) => c !== c3).map((c) => LANGS[c].tag)),
      hints: ["The first part is the language code, the second part is the country or region."], steps: [`${LANGS[c3].name} → ${LANGS[c3].tag}`], data: { lang: c3 } }));
    // 4. spell a picture word
    const c4 = r.pick(latin), L4 = LANGS[c4], i4 = r.int(0, L4.words.length - 1), w4 = L4.words[i4];
    const plain = normalize(w4[0]);
    out.push({ q: `Type the ${L4.name} word for **${w4[1]}** ${w4[2]}.`, a: { kind: "text", accept: [...new Set([w4[0].toLowerCase(), plain])] },
      hints: [`It starts with “${w4[0][0]}”.`, `It has ${[...w4[0]].length} letters.`], steps: [`${w4[1]} in ${L4.name} is “${w4[0]}”.`], data: { lang: c4, i: i4 } });
    // 5. letter edits between a misspelling and the target (how the similarity score is measured)
    const c5 = r.pick(latin), L5 = LANGS[c5], w5 = normalize(L5.words[r.int(0, L5.words.length - 1)][0]);
    const pos = r.int(0, w5.length - 1);
    let kind5 = r.int(0, 2);
    if (kind5 === 2 && (pos >= w5.length - 1 || w5[pos] === w5[pos + 1])) kind5 = 1;
    const typo = kind5 === 0 ? w5.slice(0, pos) + w5.slice(pos + 1) : kind5 === 1 ? w5.slice(0, pos) + (w5[pos] === "x" ? "z" : "x") + w5.slice(pos + 1)
      : w5.slice(0, pos) + w5[pos + 1] + w5[pos] + w5.slice(pos + 2);
    const d5 = lev(typo, w5);
    out.push(numP({ q: `A learner types “${typo}” for the ${L5.name} word “${w5}”. What is the smallest number of single-letter changes (adding, removing or replacing one letter at a time) that fixes it?`, value: d5,
      hints: ["Line the two words up letter by letter.", "Each added, removed or replaced letter counts as one change."], steps: [`${kind5 === 0 ? "One letter is missing" : kind5 === 1 ? "One letter is wrong" : "Two letters are swapped (that counts as two replacements)"}, so it takes ${d5} change${d5 === 1 ? "" : "s"}.`, `Similarity = $1 - \\dfrac{${d5}}{${Math.max(typo.length, w5.length)}}$`], data: { typo, word: w5 } }));
    return out;
  },
};
