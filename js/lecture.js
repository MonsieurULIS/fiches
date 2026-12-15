// Lire une fiche (PDF ou photo), en sortir les lignes de texte, puis les regrouper en morceaux.
import * as pdfjs from "../vendor/pdfjs/pdf.min.mjs";

const VENDOR = new URL("../vendor/", import.meta.url).href;
pdfjs.GlobalWorkerOptions.workerSrc = VENDOR + "pdfjs/pdf.worker.min.mjs";

const LARGEUR_PDF = 1600;   // largeur de travail d'une page PDF (pixels)
const COTE_PHOTO = 2400;    // plus grand côté d'une photo pour la reconnaissance du texte

// ---------- Ouvrir le fichier ----------
export async function ouvrirFichier(fichier) {
  if (fichier.type === "text/html" || /\.html?$/i.test(fichier.name)) return { type: "html", nbPages: 1, nom: fichier.name, fichier };
  if (fichier.type === "application/pdf" || /\.pdf$/i.test(fichier.name)) {
    const octets = new Uint8Array(await fichier.arrayBuffer());
    const doc = await pdfjs.getDocument({ data: octets.slice(), isEvalSupported: false }).promise;
    return { type: "pdf", doc, octets, nbPages: doc.numPages, nom: fichier.name };
  }
  if (!/^image\//.test(fichier.type) && !/\.(jpe?g|png|webp|heic|gif|bmp)$/i.test(fichier.name)) {
    throw new Error("Ce fichier n'est ni un PDF ni une photo.");
  }
  let bitmap;
  try { bitmap = await createImageBitmap(fichier, { imageOrientation: "from-image" }); }
  catch {
    try { bitmap = await createImageBitmap(fichier); }
    catch { throw new Error("Je n'arrive pas à ouvrir cette photo (format HEIC ? Essaie en JPEG)."); }
  }
  return { type: "image", bitmap, nbPages: 1, nom: fichier.name };
}

function canvasBlanc(l, h) {
  const c = document.createElement("canvas");
  c.width = Math.round(l); c.height = Math.round(h);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------- Dessiner une page ----------
export async function rendrePage(source, numero = 1, rotation = 0) {
  if (source.type === "pdf") {
    const page = await source.doc.getPage(numero);
    const vp1 = page.getViewport({ scale: 1 });
    let echelle = LARGEUR_PDF / vp1.width;
    if (vp1.height * echelle > 2600) echelle = 2600 / vp1.height;
    const viewport = page.getViewport({ scale: echelle });
    const canvas = canvasBlanc(viewport.width, viewport.height);
    await page.render({ canvasContext: canvas.getContext("2d"), viewport, background: "#ffffff" }).promise;
    return { canvas, page, viewport };
  }
  const bm = source.bitmap;
  const tourne = rotation % 180 !== 0;
  const l0 = tourne ? bm.height : bm.width, h0 = tourne ? bm.width : bm.height;
  const e = Math.min(1, COTE_PHOTO / Math.max(l0, h0));
  const canvas = canvasBlanc(l0 * e, h0 * e);
  const ctx = canvas.getContext("2d");
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  const lw = bm.width * e, lh = bm.height * e;
  ctx.drawImage(bm, -lw / 2, -lh / 2, lw, lh);
  return { canvas: effetScanner(canvas), photo: canvas, page: null, viewport: null };
}

// « Effet scanner » : on recadre sur la feuille, on enlève les ombres, fond blanc et texte bien noir
export function effetScanner(src) {
  const W = src.width, H = src.height;
  // 1) l'éclairage de la feuille, très flou (image réduite puis agrandie)
  const pw = 48, ph = Math.max(8, Math.round(48 * H / W));
  const petit = document.createElement("canvas"); petit.width = pw; petit.height = ph;
  const pc = petit.getContext("2d"); pc.imageSmoothingQuality = "high"; pc.drawImage(src, 0, 0, pw, ph);
  const pd = pc.getImageData(0, 0, pw, ph).data;
  const lumPetit = new Float32Array(pw * ph);
  let max = 0;
  for (let i = 0; i < pw * ph; i++) { const l = 0.3 * pd[i * 4] + 0.59 * pd[i * 4 + 1] + 0.11 * pd[i * 4 + 2]; lumPetit[i] = l; if (l > max) max = l; }
  // 2) la feuille = la zone claire : on recadre dessus
  let x0 = pw, y0 = ph, x1 = 0, y1 = 0;
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (lumPetit[y * pw + x] > max * 0.72) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  let cx = 0, cy = 0, cw = W, ch = H;
  if (x1 > x0 && y1 > y0 && (x1 - x0 + 1) * (y1 - y0 + 1) > pw * ph * 0.35) {
    cx = Math.floor(x0 * W / pw); cy = Math.floor(y0 * H / ph);
    cw = Math.min(W - cx, Math.ceil((x1 - x0 + 1) * W / pw)); ch = Math.min(H - cy, Math.ceil((y1 - y0 + 1) * H / ph));
  }
  const sortie = document.createElement("canvas"); sortie.width = cw; sortie.height = ch;
  const sc = sortie.getContext("2d");
  sc.drawImage(src, cx, cy, cw, ch, 0, 0, cw, ch);
  const img = sc.getImageData(0, 0, cw, ch), d = img.data;
  // éclairage du papier : la valeur la plus claire de chaque petit carré (l'encre ne compte pas), puis lissée
  const cel = Math.max(16, Math.round(Math.max(cw, ch) / 60));
  const gw = Math.ceil(cw / cel), gh = Math.ceil(ch / cel);
  const grille = new Uint8ClampedArray(gw * gh * 4);
  for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
    let m = 0;
    for (let y = gy * cel; y < Math.min(ch, (gy + 1) * cel); y += 2) for (let x = gx * cel; x < Math.min(cw, (gx + 1) * cel); x += 2) {
      const i = (y * cw + x) * 4, l = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
      if (l > m) m = l;
    }
    const j = (gy * gw + gx) * 4; grille[j] = grille[j + 1] = grille[j + 2] = m; grille[j + 3] = 255;
  }
  const g = document.createElement("canvas"); g.width = gw; g.height = gh;
  g.getContext("2d").putImageData(new ImageData(grille, gw, gh), 0, 0);
  const fond = document.createElement("canvas"); fond.width = cw; fond.height = ch;
  const fc = fond.getContext("2d"); fc.imageSmoothingQuality = "high"; fc.drawImage(g, 0, 0, cw, ch);
  const bg = fc.getImageData(0, 0, cw, ch).data;
  let bgMax = 0;
  for (let i = 0; i < bg.length; i += 4) if (bg[i] > bgMax) bgMax = bg[i];
  for (let i = 0; i < d.length; i += 4) {
    const lb = Math.max(60, bg[i]);
    if (lb < bgMax * 0.72) { d[i] = d[i + 1] = d[i + 2] = 255; continue; } // hors de la feuille (la table) : blanc
    for (let k = 0; k < 3; k++) {
      let v = (d[i + k] / lb) * 255;          // on enlève l'ombre
      v = (v - 40) * (255 / (232 - 40));      // fond blanc, encre noire
      d[i + k] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
  }
  sc.putImageData(img, 0, 0);
  return sortie;
}

// Dessiner la 1re page d'un PDF (fait par le site) dans un canvas
export async function canvasDePdf(octets) {
  const doc = await pdfjs.getDocument({ data: octets.slice(), isEvalSupported: false }).promise;
  const page = await doc.getPage(1);
  const vp1 = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: LARGEUR_PDF / vp1.width });
  const canvas = canvasBlanc(viewport.width, viewport.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport, background: "#ffffff" }).promise;
  return canvas;
}

// ---------- Texte d'un PDF (exact) ----------
export async function lignesPdf(page, viewport) {
  const contenu = await page.getTextContent();
  const elements = [];
  for (const it of contenu.items) {
    if (!it.str || !it.str.trim()) continue;
    const t = pdfjs.Util.transform(viewport.transform, it.transform);
    if (Math.abs(t[1]) > Math.abs(t[0]) * 0.5) continue; // texte vertical ou tourné : ignoré
    const h = Math.hypot(t[2], t[3]);
    if (h < 2) continue;
    const largeur = it.width * viewport.scale;
    elements.push({ texte: it.str, x0: t[4], x1: t[4] + largeur, y0: t[5] - h * 0.8, y1: t[5] + h * 0.2, ligneBase: t[5], h });
  }
  return assemblerLignes(elements);
}

function assemblerLignes(elements) {
  elements.sort((a, b) => a.ligneBase - b.ligneBase || a.x0 - b.x0);
  const rangees = [];
  for (const el of elements) {
    const r = rangees.find((r) => Math.abs(r.ligneBase - el.ligneBase) < Math.min(r.h, el.h) * 0.45);
    if (r) { r.elements.push(el); r.h = Math.max(r.h, el.h); }
    else rangees.push({ ligneBase: el.ligneBase, h: el.h, elements: [el] });
  }
  const lignes = [];
  for (const r of rangees) {
    r.elements.sort((a, b) => a.x0 - b.x0);
    let cour = null;
    for (const el of r.elements) {
      const ecart = cour ? el.x0 - cour.x1 : 0;
      if (cour && ecart > Math.max(cour.h, el.h) * 2.5) { lignes.push(cour); cour = null; }
      if (!cour) { cour = { texte: el.texte, x0: el.x0, x1: el.x1, y0: el.y0, y1: el.y1, h: el.h }; continue; }
      const espace = ecart > el.h * 0.12 && !/\s$/.test(cour.texte) && !/^\s/.test(el.texte) ? " " : "";
      cour.texte += espace + el.texte;
      cour.x1 = Math.max(cour.x1, el.x1); cour.y0 = Math.min(cour.y0, el.y0); cour.y1 = Math.max(cour.y1, el.y1);
      cour.h = Math.max(cour.h, el.h);
    }
    if (cour) lignes.push(cour);
  }
  return lignes.map((l) => Object.assign(l, { texte: l.texte.replace(/\s+/g, " ").trim() })).filter((l) => l.texte);
}

// ---------- Texte d'une photo (reconnaissance de caractères) ----------
let travailleur = null;
let surEtapeOcr = null;
async function ocr() {
  if (!travailleur) {
    travailleur = window.Tesseract.createWorker("fra", 1, {
      workerPath: VENDOR + "tesseract/worker.min.js",
      corePath: VENDOR + "tesseract/core/",
      langPath: VENDOR + "tesseract/lang/",
      gzip: true,
      logger: (m) => { if (surEtapeOcr && m.status === "recognizing text") surEtapeOcr(m.progress || 0); }
    });
  }
  return travailleur;
}

export async function lignesPhoto(canvas, surEtape) {
  surEtapeOcr = surEtape;
  const w = await ocr();
  const { data } = await w.recognize(canvas);
  surEtapeOcr = null;
  const lignes = [];
  for (const l of data.lines || []) {
    const texte = (l.text || "").replace(/\s+/g, " ").trim();
    if (!texte) continue;
    const signes = (texte.match(/[\p{L}\p{N}]/gu) || []).length;
    if (l.confidence < 35 && signes < 4) continue;          // bruit
    if (signes < texte.replace(/\s/g, "").length * 0.4) continue; // surtout des traits ou des taches
    const b = l.bbox;
    lignes.push({ texte, x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, h: b.y1 - b.y0, confiance: l.confidence });
  }
  return lignes;
}

// ---------- Regrouper les lignes en morceaux ----------
const RE_MARQUE = /^\s*(?:\(?\d{1,2}\s*[.)\-–:]|\(?[a-hA-H]\s*[).]|[•\-–*➜►▶■□○●◆])\s*/;
const RE_CONSIGNE = /^\s*(?:exercice|consigne|question|probl[eè]me|lis|lisez|[ée]cris|entoure|compl[eè]te|relie|souligne|colorie|barre|range|r[ée]ponds|calcule|trouve|dessine|coche|d[ée]coupe|colle|recopie|observe|remets|replace|place|indique|classe|associe|vrai ou faux)\b/i;
const RE_QUESTION = /^\s*(?:qui|que|qu['’]|quoi|o[uù]|quand|pourquoi|comment|quel|quelle|quels|quelles|combien|est-ce)\b/i;

function debutNouveau(l) {
  return RE_MARQUE.test(l.texte) || RE_CONSIGNE.test(l.texte) || (RE_QUESTION.test(l.texte) && /\?/.test(l.texte));
}

function mediane(v) {
  if (!v.length) return 20;
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

function joindre(lignes) {
  let t = "";
  for (const l of lignes) {
    if (!t) { t = l.texte; continue; }
    if (/[A-Za-zÀ-ÿ]-$/.test(t) && /^[a-zà-ÿ]/.test(l.texte)) t = t.slice(0, -1) + l.texte;
    else t += " " + l.texte;
  }
  return t;
}

export function classer(t) {
  const s = t.replace(/(\d)\s*[x×]\s*(\d)/g, "$1*$2");
  const lettres = (s.match(/\p{L}/gu) || []).length;
  const chiffres = (s.match(/[\d+\-*/÷=<>]/g) || []).length;
  if (/^\s*(pr[ée]nom|nom|date|classe)\b/i.test(t) && t.length < 90) return "entete";
  if (/^(?:\s*(?:vrai|faux|oui|non|v|f|[□○☐]|\/)\s*)+$/i.test(t)) return "reponses";
  if (lettres < 2) return chiffres ? "calcul" : "vide";
  if (chiffres > 0 && lettres < 0.4 * (lettres + chiffres)) return "calcul";
  return "texte";
}

export function texteALire(t) {
  return t.replace(RE_MARQUE, "").replace(/[_.]{3,}/g, " … ").replace(/\s+/g, " ").trim();
}

let compteur = 0;
export function nouvelId() { compteur += 1; return "m" + Date.now().toString(36) + compteur; }

export function decouper(lignes, L, H) {
  const hMed = mediane(lignes.map((l) => l.h));
  const tri = [...lignes].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const blocs = [];
  for (const l of tri) {
    let meilleur = null, ecartMin = Infinity;
    if (!debutNouveau(l)) {
      for (const b of blocs.slice(-6)) {
        const ecart = l.y0 - b.y1;
        if (ecart > hMed * 0.95 || ecart < -hMed * 0.6) continue;
        const recouvre = Math.min(l.x1, b.x1) - Math.max(l.x0, b.x0);
        if (recouvre <= 0 && Math.abs(l.x0 - b.x0) > hMed * 2) continue;
        if (Math.abs(l.h - b.h) > 0.4 * Math.max(l.h, b.h)) continue;
        // une consigne courte et finie (« 1. Lis le texte. ») reste seule : le texte qui suit est un autre morceau
        const premiere = b.lignes[0].texte;
        if (/^\s*(pr[ée]nom|nom|date)\b/i.test(premiere)) continue; // la ligne « Prénom / Date » reste seule
        if (b.lignes.length === 1 && debutNouveau(b.lignes[0]) && /[.:!?]\s*$/.test(premiere) && premiere.length < 80) continue;
        if (ecart < ecartMin) { meilleur = b; ecartMin = ecart; }
      }
    }
    if (meilleur) {
      meilleur.lignes.push(l);
      meilleur.x0 = Math.min(meilleur.x0, l.x0); meilleur.x1 = Math.max(meilleur.x1, l.x1);
      meilleur.y1 = Math.max(meilleur.y1, l.y1);
    } else {
      blocs.push({ lignes: [l], x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, h: l.h });
    }
  }
  // ordre de lecture : de haut en bas, et de gauche à droite pour ce qui est côte à côte
  blocs.sort((a, b) => {
    const recouvre = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
    const hMin = Math.min(a.y1 - a.y0, b.y1 - b.y0);
    if (recouvre > hMin * 0.5) return a.x0 - b.x0;
    return a.y0 - b.y0;
  });
  // un numéro tout seul (« 1. ») se colle au morceau qui le suit
  for (let i = 0; i < blocs.length - 1; i++) {
    const t = joindre(blocs[i].lignes);
    if (/^\W*(\d{1,2}|[a-hA-H])\W*$/.test(t)) {
      const s = blocs[i + 1];
      if (s.y0 - blocs[i].y1 < hMed * 1.5) {
        s.lignes = blocs[i].lignes.concat(s.lignes);
        s.x0 = Math.min(s.x0, blocs[i].x0); s.y0 = Math.min(s.y0, blocs[i].y0);
        blocs.splice(i, 1); i--;
      }
    }
  }
  return blocs.map((b) => {
    const brut = joindre(b.lignes);
    const type = classer(brut);
    const r = 0.022 * L;
    let mx = b.x0 - r * 1.45;
    if (mx < r * 1.15) mx = r * 1.15;
    const my = b.y0 + Math.min(b.y1 - b.y0, b.h) * 0.5;
    return {
      id: nouvelId(),
      texte: texteALire(brut),
      brut,
      type,
      lire: type === "texte",
      x0: b.x0 / L, y0: b.y0 / H, x1: b.x1 / L, y1: b.y1 / H,
      mx: mx / L, my: my / H
    };
  }).filter((b) => b.type !== "vide");
}
