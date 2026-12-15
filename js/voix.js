// Voix neuronale Piper qui tourne dans le navigateur (rien n'est envoyé à une IA en ligne).
// Le modèle de voix (~60 Mo) est téléchargé une fois puis gardé par le navigateur.
import * as ort from "../vendor/ort/ort.wasm.bundle.min.mjs";
import { createPiperPhonemize } from "../vendor/piper/piper_phonemize.mjs";

const VENDOR = new URL("../vendor/", import.meta.url).href;
const DOSSIER_VOIX_LOCAL = new URL("../voix/", import.meta.url).href;
ort.env.wasm.wasmPaths = VENDOR + "ort/";
ort.env.wasm.numThreads = 1; // GitHub Pages ne permet pas plusieurs fils de calcul : 1 suffit

export const VOIX = [
  { id: "siwis", nom: "Siwis · voix de femme", modele: "fr_FR-siwis-medium" },
  { id: "jessica", nom: "Jessica · voix de femme", modele: "fr_FR-upmc-medium", locuteur: "jessica" },
  { id: "pierre", nom: "Pierre · voix d'homme", modele: "fr_FR-upmc-medium", locuteur: "pierre" },
  { id: "tom", nom: "Tom · voix d'homme", modele: "fr_FR-tom-medium" },
  { id: "gilles", nom: "Gilles · voix d'homme (plus légère, moins belle)", modele: "fr_FR-gilles-low" }
];

export const VITESSES = [
  { id: "normale", nom: "Normale", f: 1.0 },
  { id: "calme", nom: "Un peu lente", f: 1.15 },
  { id: "lente", nom: "Lente", f: 1.3 }
];

// Pour les tests : permet de remplacer l'adresse des modèles
export const reglages = { urlModele: null };

function urlHuggingFace(modele) {
  // fr_FR-siwis-medium -> fr/fr_FR/siwis/medium/fr_FR-siwis-medium.onnx
  const [langue, nom, qualite] = modele.split("-");
  return `https://huggingface.co/rhasspy/piper-voices/resolve/main/${langue.split("_")[0]}/${langue}/${nom}/${qualite}/${modele}.onnx`;
}

async function existe(url) {
  try { const r = await fetch(url, { method: "HEAD", cache: "no-store" }); return r.ok; } catch { return false; }
}

async function telecharger(url, surProgression) {
  let cache = null;
  try {
    cache = await caches.open("voix-piper-v1");
    const deja = await cache.match(url);
    if (deja) return await deja.arrayBuffer();
  } catch { cache = null; }
  const rep = await fetch(url);
  if (!rep.ok) throw new Error(`Téléchargement impossible (${rep.status}) : ${url}`);
  const total = +rep.headers.get("Content-Length") || 0;
  let recu = 0;
  const morceaux = [];
  if (rep.body && rep.body.getReader) {
    const lecteur = rep.body.getReader();
    for (;;) {
      const { done, value } = await lecteur.read();
      if (done) break;
      morceaux.push(value);
      recu += value.length;
      if (surProgression) surProgression(recu, total);
    }
  } else {
    morceaux.push(new Uint8Array(await rep.arrayBuffer()));
  }
  const blob = new Blob(morceaux);
  if (cache) { try { await cache.put(url, new Response(blob)); } catch { /* stockage plein : tant pis */ } }
  return blob.arrayBuffer();
}

async function adressesModele(modele) {
  if (reglages.urlModele) return reglages.urlModele(modele);
  const local = DOSSIER_VOIX_LOCAL + modele + ".onnx";
  if (await existe(local + ".json")) return { onnx: local, json: local + ".json" };
  const hf = urlHuggingFace(modele);
  return { onnx: hf, json: hf + ".json" };
}

// ---------- Phonèmes (espeak-ng compilé en WebAssembly) ----------
let phonPromesse = null;
let sortiePhon = [];
function phonemiseur() {
  if (!phonPromesse) {
    phonPromesse = createPiperPhonemize({
      print: (l) => sortiePhon.push(l),
      printErr: (l) => console.warn("phonèmes :", l),
      locateFile: (f) => VENDOR + "piper/" + (f.endsWith(".wasm") ? "piper_phonemize.wasm" : f.endsWith(".data") ? "piper_phonemize.data" : f)
    });
  }
  return phonPromesse;
}

async function idsPhonemes(texte, langueEspeak) {
  const m = await phonemiseur();
  sortiePhon = [];
  m.callMain(["-l", langueEspeak, "--input", JSON.stringify([{ text: texte }]), "--espeak_data", "/espeak-ng-data"]);
  const ids = [];
  for (const l of sortiePhon) {
    try { ids.push(...JSON.parse(l).phoneme_ids); } catch { /* ligne ignorée */ }
  }
  return ids;
}

// ---------- Modèles ----------
const modeles = new Map();
async function modele(nom, surEtape) {
  if (modeles.has(nom)) return modeles.get(nom);
  const p = (async () => {
    const adr = await adressesModele(nom);
    if (surEtape) surEtape("Je télécharge la voix (une seule fois)…", 0);
    const cfg = JSON.parse(new TextDecoder().decode(await telecharger(adr.json)));
    const octets = await telecharger(adr.onnx, (r, t) => surEtape && surEtape("Je télécharge la voix (une seule fois)…", t ? r / t : 0));
    if (surEtape) surEtape("Je prépare la voix…", 1);
    const session = await ort.InferenceSession.create(new Uint8Array(octets), { executionProviders: ["wasm"] });
    return { cfg, session };
  })();
  modeles.set(nom, p);
  try { return await p; } catch (e) { modeles.delete(nom); throw e; }
}

export async function prechargerVoix(idVoix, surEtape) {
  const v = VOIX.find((x) => x.id === idVoix) || VOIX[0];
  await Promise.all([modele(v.modele, surEtape), phonemiseur()]);
}

// ---------- Texte -> phrases ----------
export function preparerTexte(t) {
  return String(t || "")
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
    .replace(/[→⇒➜►▶•□■○●◆◇☐☑✓✔]/g, " ")
    .replace(/(\d)[   ](\d{3})\b/g, "$1$2")
    .replace(/[_.]{3,}/g, " … ")
    .replace(/\s+/g, " ")
    .trim();
}

function phrases(texte) {
  const t = preparerTexte(texte);
  if (!t) return [];
  const morceaux = t.split(/(?<=[.!?…;])\s+/);
  const res = [];
  for (const m of morceaux) {
    if (m.length <= 350) { if (m.trim()) res.push(m.trim()); continue; }
    // phrase très longue : on coupe aux virgules
    let courant = "";
    for (const bout of m.split(/(?<=,)\s+/)) {
      if ((courant + " " + bout).length > 300 && courant) { res.push(courant.trim()); courant = bout; }
      else courant = courant ? courant + " " + bout : bout;
    }
    if (courant.trim()) res.push(courant.trim());
  }
  return res;
}

// Enlève le silence au début et à la fin (le son démarre dès que l'élève touche)
function rogner(x, sr) {
  let pic = 0;
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > pic) pic = a; }
  if (!pic) return x;
  const seuil = pic * 0.02;
  let debut = 0, fin = x.length - 1;
  while (debut < x.length && Math.abs(x[debut]) < seuil) debut++;
  while (fin > debut && Math.abs(x[fin]) < seuil) fin--;
  debut = Math.max(0, debut - Math.round(0.02 * sr));
  fin = Math.min(x.length, fin + Math.round(0.08 * sr));
  return x.subarray(debut, fin);
}

export async function synthetiser(texte, { voix = "siwis", vitesse = 1.0, surEtape } = {}) {
  const v = VOIX.find((x) => x.id === voix) || VOIX[0];
  const { cfg, session } = await modele(v.modele, surEtape);
  const sr = cfg.audio.sample_rate;
  const inf = cfg.inference || {};
  const carte = cfg.speaker_id_map || {};
  const plusieurs = (cfg.num_speakers || 1) > 1 || Object.keys(carte).length > 0;
  const sid = v.locuteur && carte[v.locuteur] !== undefined ? carte[v.locuteur] : 0;
  const pause = new Float32Array(Math.round(sr * 0.3));
  const parts = [];
  // [pause] = 2 secondes de silence ; [pause 5] = 5 secondes (au plus 20)
  const morceaux = [];
  String(texte || "").split(/(\[\s*pause[^\]]*\])/i).forEach((m) => {
    const p = m.match(/^\[\s*pause\s*(\d+(?:[.,]\d+)?)?\s*(?:s|sec|secondes?)?\s*\]$/i);
    if (p) morceaux.push({ silence: Math.min(20, p[1] ? parseFloat(p[1].replace(",", ".")) : 2) });
    else for (const ph of phrases(m)) morceaux.push({ ph });
  });
  for (const mc of morceaux) {
    if (mc.silence) { parts.push(new Float32Array(Math.round(sr * mc.silence))); continue; }
    const ph = mc.ph;
    const ids = await idsPhonemes(ph, (cfg.espeak && cfg.espeak.voice) || "fr");
    if (!ids.length) continue;
    const feeds = {
      input: new ort.Tensor("int64", BigInt64Array.from(ids, (n) => BigInt(n)), [1, ids.length]),
      input_lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(ids.length)]), [1]),
      scales: new ort.Tensor("float32", Float32Array.from([inf.noise_scale ?? 0.667, (inf.length_scale ?? 1) * vitesse, inf.noise_w ?? 0.8]), [3])
    };
    if (plusieurs) feeds.sid = new ort.Tensor("int64", BigInt64Array.from([BigInt(sid)]), [1]);
    const res = await session.run(feeds);
    const sortie = res.output || res[session.outputNames[0]];
    if (parts.length) parts.push(pause);
    parts.push(rogner(sortie.data, sr));
  }
  let n = 0;
  for (const p of parts) n += p.length;
  const tout = new Float32Array(n);
  let o = 0;
  for (const p of parts) { tout.set(p, o); o += p.length; }
  return { echantillons: tout, frequence: sr };
}

// ---------- Fichiers son ----------
function enInt16(x) {
  const r = new Int16Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const s = Math.max(-1, Math.min(1, x[i]));
    r[i] = s < 0 ? s * 32768 : s * 32767;
  }
  return r;
}

export function enWav(echantillons, frequence) {
  const d = enInt16(echantillons);
  const v = new DataView(new ArrayBuffer(44 + d.length * 2));
  const ecr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ecr(0, "RIFF"); v.setUint32(4, 36 + d.length * 2, true); ecr(8, "WAVE"); ecr(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, frequence, true); v.setUint32(28, frequence * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  ecr(36, "data"); v.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) v.setInt16(44 + i * 2, d[i], true);
  return new Blob([v.buffer], { type: "audio/wav" });
}

export function enMp3(echantillons, frequence) {
  const lame = window.lamejs;
  if (!lame) return enWav(echantillons, frequence);
  const enc = new lame.Mp3Encoder(1, frequence, 48);
  const d = enInt16(echantillons);
  const blocs = [];
  for (let i = 0; i < d.length; i += 1152) {
    const b = enc.encodeBuffer(d.subarray(i, i + 1152));
    if (b.length) blocs.push(new Uint8Array(b));
  }
  const f = enc.flush();
  if (f.length) blocs.push(new Uint8Array(f));
  return new Blob(blocs, { type: "audio/mpeg" });
}
