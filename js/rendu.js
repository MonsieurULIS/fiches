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
