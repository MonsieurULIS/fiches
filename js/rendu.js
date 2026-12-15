// Dessiner les pastilles jaunes et la lettre de page, sur l'image (tablette) et sur le PDF (impression).
const JAUNE = "#f9a825", BORD = "#c88a00", BLEU = "#1565c0";

export const TAILLE_PASTILLE = 0.022; // rayon, en part de la largeur de la page

export function dessinerPastille(ctx, x, y, r, numero) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = JAUNE; ctx.fill();
  ctx.lineWidth = r * 0.18; ctx.strokeStyle = BORD; ctx.stroke();
  const n = String(numero);
  ctx.fillStyle = "#000";
  ctx.font = `bold ${Math.round(r * (n.length > 1 ? 1.0 : 1.25))}px Arial, Helvetica, sans-serif`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(n, x, y + r * 0.06);
}

export function dessinerBadge(ctx, cx, cy, lettre, L) {
  const fs = Math.round(L * 0.03);
  ctx.font = `bold ${fs}px Arial, Helvetica, sans-serif`;
  const t = "Page " + lettre;
  const w = ctx.measureText(t).width + fs * 1.2, h = fs * 1.7;
  const x = cx - w / 2, y = cy - h / 2, r = fs * 0.35;
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  ctx.fillStyle = "#fff"; ctx.fill();
  ctx.lineWidth = fs * 0.14; ctx.strokeStyle = BLEU; ctx.stroke();
  ctx.fillStyle = BLEU; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(t, cx, cy + fs * 0.05);
  return { w, h };
}

// Image de la fiche numérotée (largeur voulue en pixels)
export function imageNumerotee(base, morceauxLus, lettre, badge, largeur, ajouterNumeros = true) {
  const L = largeur || base.width;
  const e = L / base.width;
  const c = document.createElement("canvas");
  c.width = Math.round(L); c.height = Math.round(base.height * e);
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(base, 0, 0, c.width, c.height);
  if (ajouterNumeros) {
    const r = TAILLE_PASTILLE * c.width;
    for (const m of morceauxLus) dessinerPastille(ctx, m.mx * c.width, m.my * c.height, r, m.numero);
    dessinerBadge(ctx, badge.x * c.width, badge.y * c.height, lettre, c.width);
  }
  return c;
}

export function versBlob(canvas, type = "image/jpeg", qualite = 0.85) {
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("Image impossible"))), type, qualite));
}

// PDF à imprimer. Pour un PDF d'origine : on garde la page telle quelle (nette) et on ajoute les pastilles.
// Pour une photo (ou en cas de souci) : on met l'image numérotée sur une page A4.
export async function pdfNumerote({ source, numeroPage, viewport, base, morceauxLus, lettre, badge, ajouterNumeros = true }) {
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  if (source.type === "pdf") {
    try {
      const src = await PDFDocument.load(source.octets, { ignoreEncryption: true });
      const sortie = await PDFDocument.create();
      const [p] = await sortie.copyPages(src, [numeroPage - 1]);
      sortie.addPage(p);
      if (!ajouterNumeros) return await sortie.save();
      if ((p.getRotation().angle || 0) % 360 !== 0) throw new Error("page tournée");
      const police = await sortie.embedFont(StandardFonts.HelveticaBold);
      const Lpx = viewport.width, Hpx = viewport.height, e = viewport.scale;
      const r = (TAILLE_PASTILLE * Lpx) / e;
      for (const m of morceauxLus) {
        const [x, y] = viewport.convertToPdfPoint(m.mx * Lpx, m.my * Hpx);
        p.drawCircle({ x, y, size: r, color: rgb(0.976, 0.659, 0.145), borderColor: rgb(0.784, 0.541, 0), borderWidth: r * 0.18 });
        const n = String(m.numero), fs = r * (n.length > 1 ? 1.0 : 1.25);
        p.drawText(n, { x: x - police.widthOfTextAtSize(n, fs) / 2, y: y - fs * 0.36, size: fs, font: police, color: rgb(0, 0, 0) });
      }
      const [bx, by] = viewport.convertToPdfPoint(badge.x * Lpx, badge.y * Hpx);
      const fs = (Lpx * 0.03) / e, t = "Page " + lettre;
      const w = police.widthOfTextAtSize(t, fs) + fs * 1.2, h = fs * 1.7;
      p.drawRectangle({ x: bx - w / 2, y: by - h / 2, width: w, height: h, color: rgb(1, 1, 1), borderColor: rgb(0.082, 0.396, 0.753), borderWidth: fs * 0.14 });
      p.drawText(t, { x: bx - police.widthOfTextAtSize(t, fs) / 2, y: by - fs * 0.36, size: fs, font: police, color: rgb(0.082, 0.396, 0.753) });
      return await sortie.save();
    } catch (err) {
      console.warn("PDF d'origine non modifiable, on passe par l'image :", err);
    }
  }
  const img = imageNumerotee(base, morceauxLus, lettre, badge, Math.min(base.width, 2200), ajouterNumeros);
  const jpg = new Uint8Array(await (await versBlob(img, "image/jpeg", 0.9)).arrayBuffer());
  const doc = await PDFDocument.create();
  const paysage = img.width > img.height;
  const [PL, PH] = paysage ? [841.89, 595.28] : [595.28, 841.89];
  const page = doc.addPage([PL, PH]);
  const im = await doc.embedJpg(jpg);
  const marge = 18;
  const e = Math.min((PL - 2 * marge) / im.width, (PH - 2 * marge) / im.height);
  page.drawImage(im, { x: (PL - im.width * e) / 2, y: (PH - im.height * e) / 2, width: im.width * e, height: im.height * e });
  return await doc.save();
}


// « Fiche retapée » : une fiche neuve, propre, faite avec le texte relu (photo d'origine non reprise)
export async function pdfRetape({ blocs, lettre, titre }) {
  const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
  const doc = await PDFDocument.create();
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const gras = await doc.embedFont(StandardFonts.HelveticaBold);
  const L = 595.28, H = 841.89, marge = 50, gauche = marge + 34, largeur = L - gauche - marge;
  const propre = (t, f) => {
    let r = "";
    for (const c of String(t).replace(/\[\s*pause[^\]]*\]/gi, " ").replace(/[□☐▢]/g, "").replace(/\s+/g, " ").trim()) {
      try { f.widthOfTextAtSize(c, 10); r += c; } catch { r += c === "œ" ? "oe" : ""; }
    }
    return r;
  };
  const couper = (t, f, taille, max) => {
    const lignes = []; let cour = "";
    for (const mot of t.split(" ")) {
      const essai = cour ? cour + " " + mot : mot;
      if (f.widthOfTextAtSize(essai, taille) > max && cour) { lignes.push(cour); cour = mot; } else cour = essai;
    }
    if (cour) lignes.push(cour);
    return lignes;
  };
  let page = doc.addPage([L, H]);
  let y = H - marge;
  // lettre de page
  const tB = "Page " + lettre, fsB = 16, wB = gras.widthOfTextAtSize(tB, fsB) + 20;
  page.drawRectangle({ x: L - marge - wB, y: y - 26, width: wB, height: 28, color: rgb(1, 1, 1), borderColor: rgb(0.082, 0.396, 0.753), borderWidth: 2.2 });
  page.drawText(tB, { x: L - marge - wB + 10, y: y - 18, size: fsB, font: gras, color: rgb(0.082, 0.396, 0.753) });
  page.drawText("Prénom : ......................................", { x: marge, y: y - 18, size: 12, font: normal, color: rgb(0.3, 0.3, 0.3) });
  y -= 60;
  if (titre) {
    for (const l of couper(propre(titre, gras), gras, 22, L - 2 * marge)) { page.drawText(l, { x: marge, y, size: 22, font: gras, color: rgb(0.09, 0.13, 0.17) }); y -= 30; }
    y -= 10;
  }
  const taille = 15, interligne = 23;
  for (const b of blocs) {
    if (b.type === "entete" || !String(b.texte || "").trim()) continue;
    const f = b.numero ? normal : normal;
    const lignes = couper(propre(b.texte, f), f, taille, largeur);
    const besoin = lignes.length * interligne + (/\?\s*$/.test(b.texte) ? 34 : 0) + 14;
    if (y - besoin < marge) { page = doc.addPage([L, H]); y = H - marge; }
    if (b.numero) {
      const n = String(b.numero), r = 11;
      page.drawCircle({ x: marge + r, y: y + 5, size: r, color: rgb(0.976, 0.659, 0.145), borderColor: rgb(0.784, 0.541, 0), borderWidth: 2 });
      const fs = n.length > 1 ? 11 : 13;
      page.drawText(n, { x: marge + r - gras.widthOfTextAtSize(n, fs) / 2, y: y + 5 - fs * 0.36, size: fs, font: gras, color: rgb(0, 0, 0) });
    }
    for (const l of lignes) { page.drawText(l, { x: gauche, y, size: taille, font: f, color: rgb(0.09, 0.13, 0.17) }); y -= interligne; }
    if (/\?\s*$/.test(b.texte)) { // une ligne pour répondre
      y -= 8;
      page.drawLine({ start: { x: gauche, y }, end: { x: L - marge, y }, thickness: 0.8, color: rgb(0.6, 0.6, 0.6), dashArray: [2, 3] });
      y -= 26;
    } else y -= 14;
  }
  return await doc.save();
}
