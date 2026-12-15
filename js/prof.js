// Espace enseignants : déposer une fiche, la relire, l'envoyer sur la tablette, gérer les fiches et les élèves.
import * as api from "./api.js?v=202612152356";
import { ouvrirFichier, rendrePage, lignesPdf, lignesPhoto, decouper, nouvelId, canvasDePdf } from "./lecture.js?v=202612152356";
import { imageNumerotee, pdfNumerote, pdfRetape, versBlob, dessinerPastille, dessinerBadge, TAILLE_PASTILLE } from "./rendu.js?v=202612152356";
import { VOIX, VITESSES, synthetiser, enWav, enMp3, prechargerVoix } from "./voix.js?v=202612152356";

// ---------- Petits outils ----------
function h(tag, props, ...enfants) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "svg") el.innerHTML = v; // uniquement nos propres emblèmes
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of enfants.flat(Infinity)) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
const $ = (s, r = document) => r.querySelector(s);
const vider = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };
const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));
const aujourdHui = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const jourLong = (j) => new Date(j + "T12:00:00").toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
const dateCourte = (iso) => { const d = new Date(iso); return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" }); };

function lettres(n) { // A…Z puis A2…Z2…
  const r = [];
  for (let tour = 1; r.length < n; tour++) for (let i = 0; i < 26 && r.length < n; i++) r.push(String.fromCharCode(65 + i) + (tour > 1 ? tour : ""));
  return r;
}
const TOUTES_LETTRES = lettres(78);

let toastMinuteur = null;
function message(texte, type = "info") {
  let t = $("#toast");
  if (!t) { t = h("div", { id: "toast", role: "status" }); document.body.append(t); }
  t.textContent = texte; t.className = "toast " + type; t.hidden = false;
  clearTimeout(toastMinuteur);
  toastMinuteur = setTimeout(() => { t.hidden = true; }, type === "erreur" ? 7000 : 3500);
}

function attente(texte) {
  let o = $("#attente");
  if (!o) {
    o = h("div", { id: "attente" }, h("div", { class: "boite" }, h("div", { class: "rond" }), h("p", { id: "attente-texte" }), h("div", { class: "barre" }, h("span", { id: "attente-barre" }))));
    document.body.append(o);
  }
  o.hidden = false;
  $("#attente-texte").textContent = texte;
  $("#attente-barre").style.width = "0%";
  return {
    texte: (t) => { $("#attente-texte").textContent = t; },
    progression: (p) => { $("#attente-barre").style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + "%"; },
    fin: () => { o.hidden = true; }
  };
}

function avatar(e, classe = "avatar") {
  const d = h("span", { class: classe });
  if (e.image_path) {
    const img = h("img", { alt: "" });
    api.urlFichier(e.image_path).then((u) => { if (u) img.src = u; });
    d.append(img);
  } else d.innerHTML = window.Heros.svg(e.embleme, e.couleur);
  return d;
}

// ---------- Démarrage ----------
const app = $("#app");
let moi = null;
let ongletCourant = "depot";

async function demarrer() {
  try {
    await api.init();
    if (api.DEMO) $("#bandeau-demo").hidden = false;
    moi = await api.session();
  } catch (e) {
    vider(app).append(h("p", { class: "erreur" }, "Le site n'arrive pas à se connecter : " + e.message));
    return;
  }
  if (!moi) vueConnexion(); else vuePrincipale();
}

function entete() {
  const qui = vider($("#qui"));
  if (!moi) return;
  qui.append(h("span", {}, moi.prof.nom || moi.user.email));
  if (!api.DEMO) {
    qui.append(
      h("button", { class: "lien", onclick: changerMdp }, "Mon mot de passe"),
      h("button", { class: "lien", onclick: async () => { await api.deconnexion(); moi = null; vider($("#qui")); vueConnexion(); } }, "Se déconnecter")
    );
  }
}

function vueConnexion() {
  const email = h("input", { type: "email", autocomplete: "username", required: true, placeholder: "prenom.nom@ac-lille.fr" });
  const mdp = h("input", { type: "password", autocomplete: "current-password", required: true });
  const form = h("form", { class: "carte connexion", onsubmit: async (ev) => {
    ev.preventDefault();
    const a = attente("Connexion…");
    try { moi = await api.connexion(email.value, mdp.value); a.fin(); vuePrincipale(); }
    catch (e) { a.fin(); message(e.message, "erreur"); }
  } },
    h("h2", {}, "Espace enseignants"),
    h("label", {}, "Adresse e-mail", email),
    h("label", {}, "Mot de passe", mdp),
    h("button", { class: "principal", type: "submit" }, "Se connecter"),
    h("p", { class: "aide" }, "Pas de compte ? Demande à Lucas : c'est lui qui crée les comptes des collègues.")
  );
  vider(app).append(form);
}

async function changerMdp() {
  const n1 = h("input", { type: "password", autocomplete: "new-password", minlength: 8 });
  const n2 = h("input", { type: "password", autocomplete: "new-password", minlength: 8 });
  const d = h("dialog", { class: "carte" },
    h("h3", {}, "Changer mon mot de passe"),
    h("label", {}, "Nouveau mot de passe (8 caractères au moins)", n1),
    h("label", {}, "Encore une fois", n2),
    h("div", { class: "actions" },
      h("button", { onclick: () => d.close() }, "Annuler"),
      h("button", { class: "principal", onclick: async () => {
        if (n1.value.length < 8) return message("8 caractères au moins.", "erreur");
        if (n1.value !== n2.value) return message("Les deux mots de passe sont différents.", "erreur");
        try { await api.changerMotDePasse(n1.value); d.close(); message("Mot de passe changé."); }
        catch (e) { message(e.message, "erreur"); }
      } }, "Enregistrer"))
  );
  document.body.append(d); d.showModal();
  d.addEventListener("close", () => d.remove());
}

function vuePrincipale() {
  entete();
  const onglets = [
    ["depot", "Déposer une fiche"],
    ["fiches", "Les fiches"],
    ["eleves", moi.prof.admin ? "Élèves" : "Mes élèves"],
    moi.prof.admin ? ["collegues", "Collègues"] : null
  ].filter(Boolean);
  const nav = h("nav", { class: "onglets" },
    onglets.map(([id, nom]) => h("button", { class: id === ongletCourant ? "actif" : "", onclick: () => { ongletCourant = id; vuePrincipale(); } }, nom)),
    h("a", { class: "onglet-lien", href: "essai-voix.html", target: "_blank" }, "Essayer les voix"),
    h("a", { class: "onglet-lien", href: "eleve.html", target: "_blank" }, "Voir la tablette")
  );
  const contenu = h("div", { id: "contenu" });
  vider(app).append(nav, contenu);
  ({ depot: vueDepot, fiches: vueFiches, eleves: vueEleves, collegues: vueCollegues }[ongletCourant] || vueDepot)(contenu);
}

// =====================================================================
//  DÉPÔT D'UNE FICHE
// =====================================================================
let dep = null;
function nouveauDepot() {
  dep = {
    eleves: new Set(), fichier: null, titre: "", source: null, pages: [], i: 0,
    voix: localStorage.getItem("voix") || "siwis",
    vitesse: localStorage.getItem("vitesse") || "calme",
    dejaNumerotee: false, envoyees: [],
    rubrique: "jour", jour: aujourdHui()
  };
}
const cacheSons = new Map();

async function vueDepot(zone) {
  if (!dep) nouveauDepot();
  if (dep.source && dep.pages.length && dep.etape === "relecture") return vueRelecture(zone);
  const [tousEleves, toutesFiches, profs] = await Promise.all([api.eleves(), api.fiches(), api.profs().catch(() => [])]);
  const eleves = tousEleves.filter((e) => e.actif);
  const nomProf = Object.fromEntries(profs.map((p) => [p.user_id, p.nom]));
  const grille = h("div", { class: "grille-heros" });
  const deja = h("div", { class: "deja" });
  const auj = aujourdHui();
  function majDeja() {
    vider(deja);
    for (const e of eleves.filter((x) => dep.eleves.has(x.id))) {
      const siennes = toutesFiches.filter((f) => f.eleve_id === e.id);
      const avenir = siennes.filter((f) => f.rubrique !== "garder" && f.jour >= auj)
        .sort((a, b) => a.jour.localeCompare(b.jour) || cleLettre(a.lettre) - cleLettre(b.lettre));
      const biblio = siennes.filter((f) => f.rubrique === "garder").sort((a, b) => cleLettre(a.lettre) - cleLettre(b.lettre));
      const passees = siennes.filter((f) => f.rubrique !== "garder" && f.jour < auj).length;
      const ligne = (f, quand) => h("li", { class: f.visible ? "" : "retiree" },
        h("span", { class: "quand" }, quand), h("span", { class: "lettre" }, "Page " + f.lettre),
        h("span", {}, f.titre || "Sans titre"),
        h("span", { class: "aide" }, (nomProf[f.auteur] ? nomProf[f.auteur] : "") + (f.visible ? "" : " · retirée")));
      deja.append(h("section", { class: "carte deja-eleve" },
        h("div", { class: "tete-eleve" }, avatar(e, "avatar petit"), h("h3", {}, "Déjà prévu pour " + e.prenom)),
        h("h4", {}, "☀️ Travail du jour (aujourd'hui et à venir)"),
        avenir.length ? h("ul", {}, avenir.map((f) => ligne(f, f.jour === auj ? "Aujourd'hui" : jourLong(f.jour)))) : h("p", { class: "aide" }, "Rien de prévu."),
        h("h4", {}, "📚 Ma bibliothèque"),
        biblio.length ? h("ul", {}, biblio.map((f) => ligne(f, ""))) : h("p", { class: "aide" }, "Rien pour le moment."),
        passees ? h("p", { class: "aide" }, `+ ${passees} fiche(s) des jours passés (voir « Les fiches »).`) : null));
    }
  }
  const majBouton = () => { $("#lire").disabled = !(dep.eleves.size && dep.fichier); };
  for (const e of eleves) {
    const b = h("button", { class: "tuile" + (dep.eleves.has(e.id) ? " choisi" : ""), "aria-pressed": dep.eleves.has(e.id) ? "true" : "false", onclick: () => {
      if (dep.eleves.has(e.id)) dep.eleves.delete(e.id); else dep.eleves.add(e.id);
      b.classList.toggle("choisi"); b.setAttribute("aria-pressed", dep.eleves.has(e.id)); majBouton(); majDeja();
    } }, avatar(e), h("span", { class: "nom" }, e.prenom));
    grille.append(b);
  }
  if (!eleves.length) grille.append(h("p", { class: "aide" }, "Ajoute d'abord tes élèves dans l'onglet « Mes élèves »."));

  const nomFichier = h("span", { class: "nom-fichier" }, dep.fichier ? dep.fichier.name : "Aucun fichier choisi");
  const choisir = (f) => { if (!f) return; dep.fichier = f; dep.source = null; nomFichier.textContent = f.name; majBouton(); };
  const inFichier = h("input", { type: "file", accept: ".pdf,application/pdf,image/*,.html,text/html", hidden: true, onchange: (ev) => choisir(ev.target.files[0]) });
  const inPhoto = h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true, onchange: (ev) => choisir(ev.target.files[0]) });
  const depot = h("div", { class: "zone-depot",
    ondragover: (ev) => { ev.preventDefault(); depot.classList.add("survol"); },
    ondragleave: () => depot.classList.remove("survol"),
    ondrop: (ev) => { ev.preventDefault(); depot.classList.remove("survol"); choisir(ev.dataTransfer.files[0]); } },
    h("button", { class: "gros", onclick: () => inFichier.click() }, "📄 Choisir un PDF ou une photo"),
    h("button", { class: "gros", onclick: () => inPhoto.click() }, "📷 Prendre une photo"),
    h("p", { class: "aide" }, "ou glisse le fichier ici · Dépose la fiche vierge, sans le prénom de l'élève. Une page à écouter toute faite (fichier .html, comme le livre audio de Toto) est rangée telle quelle."),
    nomFichier, inFichier, inPhoto);
  const titre = h("input", { type: "text", maxlength: 80, value: dep.titre, placeholder: "ex. Lecture : le bonhomme de neige", oninput: (ev) => { dep.titre = ev.target.value; } });

  zone.append(
    h("section", { class: "carte" }, h("h2", {}, "1. Pour quel élève ?"), h("p", { class: "aide" }, "Tu peux en choisir plusieurs : chacun recevra la même fiche. En dessous, tu vois ce qui est déjà prévu pour lui."), grille, deja),
    h("section", { class: "carte" }, h("h2", {}, "2. La fiche"), depot),
    h("section", { class: "carte" }, h("h2", {}, "3. Où la ranger sur la tablette ?"), choixRubrique()),
    h("section", { class: "carte" }, h("h2", {}, "4. Un titre pour s'y retrouver"), titre,
      h("p", { class: "aide" }, "Facultatif pour le travail du jour. Pour la bibliothèque, il s'affiche sous la fiche (ex. « Toto l'ornithorynque »).")),
    h("div", { class: "actions" }, h("button", { id: "lire", class: "principal gros", disabled: true, onclick: lancerLecture }, "Lire la fiche →"))
  );
  majBouton();
  majDeja();
}

function choixRubrique() {
  const date = h("input", { type: "date", value: dep.jour, onchange: (ev) => { dep.jour = ev.target.value || aujourdHui(); } });
  const radio = (val, titre, aide, extra) => h("label", { class: "rubrique" + (dep.rubrique === val ? " choisi" : "") },
    h("input", { type: "radio", name: "rubrique", value: val, checked: dep.rubrique === val, onchange: () => {
      dep.rubrique = val;
      document.querySelectorAll(".rubrique").forEach((x) => x.classList.toggle("choisi", x.querySelector("input").checked));
    } }),
    h("span", {}, h("strong", {}, titre), h("span", { class: "aide" }, aide), extra));
  return h("div", { class: "rubriques" },
    radio("jour", "☀️ Travail du jour", "Rangé dans « Aujourd'hui ». On l'efface ensuite.", h("span", { class: "date" }, "pour le ", date)),
    radio("garder", "📚 Ma bibliothèque", "Reste plusieurs semaines ou plusieurs mois (une BD, un livre, une fiche outil…)."));
}

async function lancerLecture() {
  const a = attente("J'ouvre la fiche…");
  try {
    dep.source = await ouvrirFichier(dep.fichier);
    a.fin();
  } catch (e) { a.fin(); return message(e.message, "erreur"); }
  if (dep.source.type === "html") return deposerPageHtml();
  let numeros = [1];
  if (dep.source.nbPages > 1) {
    numeros = await choisirPages(dep.source.nbPages);
    if (!numeros || !numeros.length) return;
  }
  // lettres libres pour tous les élèves choisis
  const prises = await api.lettresPrises();
  const interdites = new Set();
  const cas = api.casier(dep.rubrique, dep.jour);
  for (const id of dep.eleves) for (const l of prises[id + "|" + cas] || []) interdites.add(l);
  const libres = TOUTES_LETTRES.filter((l) => !interdites.has(l));
  dep.interdites = interdites;
  dep.pages = numeros.map((n, k) => ({ numero: n, rotation: 0, lettre: libres[k], badge: { x: 0.87, y: 0.035 }, blocs: null }));
  dep.i = 0;
  dep.etape = "relecture";
  await analyserPage(dep.pages[0]);
  vuePrincipale();
}

// Une page interactive toute faite (fichier .html, ex. le livre audio de Toto) : on la range telle quelle
async function deposerPageHtml() {
  const f = dep.source.fichier;
  if (f.size > 45 * 1024 * 1024) return message("Ce fichier est trop gros (45 Mo au plus).", "erreur");
  const titre = (dep.titre || "").trim() || f.name.replace(/\.html?$/i, "").replace(/[_-]+/g, " ");
  const a = attente("J'envoie la page « " + titre + " »…");
  try {
    const texte = await f.text();
    // vignette : la première image du fichier, sinon une étiquette avec le titre
    let vignette = null;
    const m = texte.match(/data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+/);
    if (m) {
      const img = new Image(); img.src = m[0]; await img.decode();
      const c = document.createElement("canvas"); const e = Math.min(1, 360 / img.width);
      c.width = Math.round(img.width * e); c.height = Math.round(img.height * e);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      vignette = await versBlob(c, "image/jpeg", 0.8);
    } else {
      const c = document.createElement("canvas"); c.width = 360; c.height = 480;
      const x = c.getContext("2d"); x.fillStyle = "#6a1b9a"; x.fillRect(0, 0, 360, 480);
      x.fillStyle = "#fff"; x.font = "bold 34px Arial"; x.textAlign = "center"; x.fillText(titre.slice(0, 18), 180, 240);
      vignette = await versBlob(c, "image/jpeg", 0.85);
    }
    const groupe = window.DemoStore.uuid();
    const cheminPage = `${groupe}/page.html`, cheminVignette = `${groupe}/vignette.jpg`;
    a.texte("J'envoie la page (" + Math.round(f.size / 1e6) + " Mo)…");
    await api.envoyerFichier(cheminPage, new Blob([texte], { type: "text/html" }), "text/html");
    await api.envoyerFichier(cheminVignette, vignette, "image/jpeg");
    const prises = await api.lettresPrises();
    const cas = api.casier(dep.rubrique, dep.jour);
    const interdites = new Set();
    for (const id of dep.eleves) for (const l of prises[id + "|" + cas] || []) interdites.add(l);
    const lettre = TOUTES_LETTRES.find((l) => !interdites.has(l));
    const rows = [...dep.eleves].map((id) => ({
      id: window.DemoStore.uuid(), eleve_id: id, groupe, lettre, titre, visible: true,
      image_path: cheminVignette, vignette_path: cheminVignette, page_path: cheminPage, voix: "page",
      rubrique: dep.rubrique, jour: dep.rubrique === "jour" ? dep.jour : null
    }));
    await api.creerFiches(rows, [], moi.user.id);
    a.fin();
    message("« " + titre + " » est sur la tablette.");
    nouveauDepot(); ongletCourant = "fiches"; vuePrincipale();
  } catch (e) { a.fin(); console.error(e); message("L'envoi n'a pas marché : " + e.message, "erreur"); }
}

function choisirPages(n) {
  return new Promise((ok) => {
    const cases = [];
    const d = h("dialog", { class: "carte" },
      h("h3", {}, `Ce PDF a ${n} pages`),
      h("p", { class: "aide" }, "Chaque page cochée deviendra une page de la tablette (Page A, Page B…)."),
      h("div", { class: "liste-pages" }, Array.from({ length: n }, (_, i) => {
        const c = h("input", { type: "checkbox", checked: i < 6 });
        cases.push(c);
        return h("label", { class: "case" }, c, " Page " + (i + 1));
      })),
      h("div", { class: "actions" },
        h("button", { onclick: () => { d.close(); ok(null); } }, "Annuler"),
        h("button", { class: "principal", onclick: () => { d.close(); ok(cases.map((c, i) => (c.checked ? i + 1 : 0)).filter(Boolean)); } }, "Continuer"))
    );
    document.body.append(d); d.showModal();
    d.addEventListener("close", () => d.remove());
  });
}

async function analyserPage(p) {
  const a = attente("Je lis la fiche…");
  try {
    const r = await rendrePage(dep.source, p.numero, p.rotation);
    Object.assign(p, r);
    let lignes = [];
    if (dep.source.type === "pdf") lignes = await lignesPdf(r.page, r.viewport);
    if (lignes.filter((l) => l.texte.length > 3).length < 3) {
      a.texte("Je reconnais le texte de la photo… (la première fois, c'est un peu long)");
      lignes = await lignesPhoto(r.canvas, (x) => a.progression(x));
      p.parOcr = true;
    }
    p.blocs = decouper(lignes, r.canvas.width, r.canvas.height);
    a.fin();
    if (!p.blocs.length) message("Je n'ai trouvé aucun texte : ajoute les morceaux à la main avec « + Ajouter un morceau ».", "erreur");
  } catch (e) {
    a.fin();
    console.error(e);
    p.blocs = p.blocs || [];
    message("Souci pendant la lecture : " + e.message, "erreur");
  }
}

function numeroter(p) {
  let n = 0;
  for (const b of p.blocs) b.numero = b.lire && b.texte.trim() ? ++n : null;
  return n;
}

let selection = null;

function vueRelecture(zone) {
  const p = dep.pages[dep.i];
  numeroter(p);
  const apercu = h("canvas", { class: "apercu", "aria-label": "Aperçu de la fiche avec les pastilles" });
  const liste = h("ol", { class: "morceaux" });

  // --- aperçu ---
  const LA = Math.min(1000, p.canvas.width);
  apercu.width = LA; apercu.height = Math.round(p.canvas.height * (LA / p.canvas.width));
  const ctx = apercu.getContext("2d");
  function dessiner() {
    numeroter(p);
    ctx.clearRect(0, 0, apercu.width, apercu.height);
    ctx.drawImage(p.canvas, 0, 0, apercu.width, apercu.height);
    const W = apercu.width, H = apercu.height;
    for (const b of p.blocs) {
      if (b.x0 === undefined) continue;
      ctx.save();
      ctx.lineWidth = b.id === selection ? 3 : 1.5;
      ctx.strokeStyle = b.lire ? (b.id === selection ? "#1565c0" : "rgba(21,101,192,.55)") : "rgba(120,120,120,.6)";
      if (!b.lire) ctx.setLineDash([5, 4]);
      ctx.fillStyle = b.id === selection ? "rgba(21,101,192,.10)" : "rgba(0,0,0,0)";
      const pad = 3;
      ctx.fillRect(b.x0 * W - pad, b.y0 * H - pad, (b.x1 - b.x0) * W + 2 * pad, (b.y1 - b.y0) * H + 2 * pad);
      ctx.strokeRect(b.x0 * W - pad, b.y0 * H - pad, (b.x1 - b.x0) * W + 2 * pad, (b.y1 - b.y0) * H + 2 * pad);
      ctx.restore();
    }
    if (!dep.dejaNumerotee) {
      const r = TAILLE_PASTILLE * W;
      for (const b of p.blocs) if (b.numero) dessinerPastille(ctx, b.mx * W, b.my * H, r, b.numero);
      dessinerBadge(ctx, p.badge.x * W, p.badge.y * H, p.lettre, W);
    }
  }

  // glisser les pastilles et la lettre
  let prise = null;
  // position du doigt ou de la souris sur la fiche ; l'aperçu peut être réduit pour tenir dans l'écran (bandes vides autour)
  const pos = (ev) => {
    const r = apercu.getBoundingClientRect();
    const ratio = apercu.width / apercu.height;
    let w = r.width, hh = r.height, ox = 0, oy = 0;
    if (w / hh > ratio) { w = hh * ratio; ox = (r.width - w) / 2; } else { hh = w / ratio; oy = (r.height - hh) / 2; }
    return { x: (ev.clientX - r.left - ox) / w, y: (ev.clientY - r.top - oy) / hh };
  };
  apercu.addEventListener("pointerdown", (ev) => {
    const q = pos(ev);
    const ratio = apercu.width / apercu.height;
    const r = TAILLE_PASTILLE * 1.4;
    if (!dep.dejaNumerotee) {
      for (const b of [...p.blocs].reverse()) {
        if (!b.numero) continue;
        if (Math.hypot(q.x - b.mx, (q.y - b.my) / ratio) < r) { prise = { b, dx: q.x - b.mx, dy: q.y - b.my }; break; }
      }
      if (!prise && Math.abs(q.x - p.badge.x) < 0.07 && Math.abs(q.y - p.badge.y) < 0.03 * ratio) prise = { badge: true, dx: q.x - p.badge.x, dy: q.y - p.badge.y };
    }
    if (prise) { apercu.setPointerCapture(ev.pointerId); apercu.classList.add("glisse"); ev.preventDefault(); return; }
    const touche = p.blocs.find((b) => b.x0 !== undefined && q.x >= b.x0 - 0.01 && q.x <= b.x1 + 0.01 && q.y >= b.y0 - 0.005 && q.y <= b.y1 + 0.005);
    if (touche) { selection = touche.id; dessiner(); remplirListe(); const li = $(`[data-id="${touche.id}"]`, liste); if (li) li.scrollIntoView({ behavior: "smooth", block: "nearest" }); }
  });
  apercu.addEventListener("pointermove", (ev) => {
    if (!prise) return;
    const q = pos(ev);
    const x = Math.max(0.01, Math.min(0.99, q.x - prise.dx)), y = Math.max(0.005, Math.min(0.995, q.y - prise.dy));
    if (prise.badge) { p.badge.x = x; p.badge.y = y; } else { prise.b.mx = x; prise.b.my = y; }
    dessiner();
  });
  const lacher = () => { prise = null; apercu.classList.remove("glisse"); };
  apercu.addEventListener("pointerup", lacher);
  apercu.addEventListener("pointercancel", lacher);

  // --- liste des morceaux ---
  function remplirListe() {
    numeroter(p);
    vider(liste);
    p.blocs.forEach((b, k) => {
      const zoneTexte = h("textarea", { rows: Math.min(8, Math.max(2, Math.ceil(b.texte.length / 60))), oninput: (ev) => { b.texte = ev.target.value; dessiner(); majNumero(); } });
      zoneTexte.value = b.texte;
      const numero = h("span", { class: "num" + (b.numero ? "" : " sans") }, b.numero || "–");
      const majNumero = () => { numeroter(p); numero.textContent = b.numero || "–"; numero.className = "num" + (b.numero ? "" : " sans"); };
      const caseLire = h("input", { type: "checkbox", checked: b.lire, onchange: (ev) => { b.lire = ev.target.checked; dessiner(); remplirListe(); } });
      const etiquette = b.type === "calcul" ? "calcul" : b.type === "entete" ? "prénom / date" : b.type === "reponses" ? "cases à entourer" : "";
      const ecouter = h("button", { class: "petit", title: "Écouter ce morceau", onclick: () => ecouterMorceau(b, ecouter) }, "▶ Écouter");
      const li = h("li", { class: "morceau" + (b.lire ? "" : " non-lu") + (b.id === selection ? " selection" : ""), "data-id": b.id,
        onfocusin: () => { if (selection !== b.id) { selection = b.id; dessiner(); liste.querySelectorAll(".selection").forEach((x) => x.classList.remove("selection")); li.classList.add("selection"); } } },
        h("div", { class: "tete" }, numero,
          h("label", { class: "case" }, caseLire, " Lire à voix haute"),
          etiquette ? h("span", { class: "etiquette" }, etiquette) : null,
          h("span", { class: "espace" }),
          ecouter),
        zoneTexte,
        h("div", { class: "outils" },
          h("button", { class: "petit", disabled: k === 0, title: "Monter", onclick: () => { [p.blocs[k - 1], p.blocs[k]] = [p.blocs[k], p.blocs[k - 1]]; dessiner(); remplirListe(); } }, "↑"),
          h("button", { class: "petit", disabled: k === p.blocs.length - 1, title: "Descendre", onclick: () => { [p.blocs[k + 1], p.blocs[k]] = [p.blocs[k], p.blocs[k + 1]]; dessiner(); remplirListe(); } }, "↓"),
          h("button", { class: "petit", disabled: k === 0, title: "Coller ce morceau au précédent", onclick: () => {
            const a = p.blocs[k - 1];
            a.texte = (a.texte + " " + b.texte).trim();
            a.lire = a.lire || b.lire;
            if (a.x0 !== undefined && b.x0 !== undefined) { a.x0 = Math.min(a.x0, b.x0); a.y0 = Math.min(a.y0, b.y0); a.x1 = Math.max(a.x1, b.x1); a.y1 = Math.max(a.y1, b.y1); }
            p.blocs.splice(k, 1); dessiner(); remplirListe();
          } }, "Coller au précédent"),
          h("button", { class: "petit", title: "Clique d'abord dans le texte à l'endroit où couper", onclick: () => {
            const pos = zoneTexte.selectionStart || 0;
            const avant = b.texte.slice(0, pos).trim(), apres = b.texte.slice(pos).trim();
            if (!avant || !apres) return message("Clique d'abord dans le texte, à l'endroit où tu veux couper.");
            b.texte = avant;
            p.blocs.splice(k + 1, 0, { id: nouvelId(), texte: apres, lire: b.lire, type: b.type, mx: b.mx, my: Math.min(0.99, b.my + 0.035) });
            dessiner(); remplirListe();
            message("Coupé en deux : place la nouvelle pastille au bon endroit sur la fiche.");
          } }, "Couper au curseur"),
          h("button", { class: "petit danger", title: "Supprimer ce morceau", onclick: () => { p.blocs.splice(k, 1); dessiner(); remplirListe(); } }, "Supprimer"))
      );
      liste.append(li);
    });
  }

  // --- réglages ---
  const choixVoix = h("select", { onchange: (ev) => { dep.voix = ev.target.value; localStorage.setItem("voix", dep.voix); } },
    VOIX.map((v) => h("option", { value: v.id, selected: v.id === dep.voix }, v.nom)));
  const choixVitesse = h("select", { onchange: (ev) => { dep.vitesse = ev.target.value; localStorage.setItem("vitesse", dep.vitesse); } },
    VITESSES.map((v) => h("option", { value: v.id, selected: v.id === dep.vitesse }, v.nom)));
  const choixLettre = h("select", { onchange: (ev) => { p.lettre = ev.target.value; dessiner(); } },
    TOUTES_LETTRES.map((l) => {
      const ailleurs = dep.pages.some((q) => q !== p && q.lettre === l);
      const prise = dep.interdites.has(l) || ailleurs;
      return h("option", { value: l, selected: l === p.lettre, disabled: prise && l !== p.lettre }, "Page " + l + (prise ? " (déjà prise)" : ""));
    }));
  const titre = h("input", { type: "text", maxlength: 80, value: dep.titre, placeholder: "Titre (facultatif)", oninput: (ev) => { dep.titre = ev.target.value; } });
  const deja = h("input", { type: "checkbox", checked: dep.dejaNumerotee, onchange: (ev) => { dep.dejaNumerotee = ev.target.checked; dessiner(); } });

  const choixVersion = dep.source.type === "image" ? h("section", { class: "carte reglages version" },
    h("strong", {}, "Pour la fiche à imprimer :"),
    h("label", { class: "case" }, h("input", { type: "radio", name: "version", checked: (p.version || "scanner") === "scanner", onchange: () => { p.version = "scanner"; } }),
      " 📷 Effet scanner : la feuille d'origine, nettoyée (fond blanc, texte noir), avec les dessins"),
    h("label", { class: "case" }, h("input", { type: "radio", name: "version", checked: p.version === "retapee", onchange: () => { p.version = "retapee"; } }),
      " ✍️ Fiche retapée : une fiche neuve et propre faite avec le texte ci-dessus (sans les dessins de la feuille)")) : null;
  const outilsPhoto = dep.source.type === "image" ? h("div", { class: "outils" },
    h("button", { class: "petit", onclick: () => tourner(-90) }, "⟲ Tourner"),
    h("button", { class: "petit", onclick: () => tourner(90) }, "⟳ Tourner")) : null;
  async function tourner(angle) {
    p.rotation = (p.rotation + angle + 360) % 360;
    await analyserPage(p);
    vuePrincipale();
  }

  const derniere = dep.i === dep.pages.length - 1;
  zone.append(
    h("div", { class: "relecture" },
      h("div", { class: "colonne-apercu" },
        h("div", { class: "bandeau-page" },
          dep.pages.length > 1 ? h("strong", {}, `Page ${dep.i + 1} sur ${dep.pages.length} du PDF`) : null,
          h("label", {}, "Lettre sur la tablette ", choixLettre)),
        apercu,
        h("p", { class: "aide" }, "Fais glisser les pastilles jaunes ou la lettre si elles cachent du texte. Touche un cadre pour voir son morceau."),
        outilsPhoto,
        p.parOcr ? h("p", { class: "aide attention" }, "Texte reconnu sur une photo : relis bien chaque morceau, il peut y avoir des erreurs.") : null),
      h("div", { class: "colonne-morceaux" },
        h("h2", {}, "Les morceaux lus à voix haute"),
        h("p", { class: "aide" }, "Coche ce qui doit être lu. Les calculs ne sont pas lus. Tu peux corriger le texte : c'est exactement ce que la voix dira. Pour un silence, écris [pause] (2 secondes) ou [pause 5] (5 secondes) à l'endroit voulu."),
        liste,
        h("button", { class: "ajout", onclick: () => {
          p.blocs.push({ id: nouvelId(), texte: "", lire: true, type: "texte", mx: 0.06, my: Math.min(0.95, 0.1 + 0.04 * p.blocs.length) });
          remplirListe(); dessiner();
          const t = liste.lastElementChild && liste.lastElementChild.querySelector("textarea"); if (t) t.focus();
        } }, "+ Ajouter un morceau"),
        h("section", { class: "carte reglages" },
          h("label", {}, "Voix ", choixVoix),
          h("label", {}, "Vitesse ", choixVitesse),
          h("label", {}, "Titre ", titre),
          h("label", { class: "case" }, deja, " Ma fiche a déjà ses numéros et sa lettre : ne rien ajouter sur le PDF")),
        choixVersion,
        h("div", { class: "actions" },
          h("button", { onclick: () => { if (confirm("Abandonner cette fiche ?")) { nouveauDepot(); vuePrincipale(); } } }, "Abandonner"),
          dep.i > 0 ? h("button", { onclick: () => { dep.i--; vuePrincipale(); } }, "← Page précédente") : null,
          h("button", { class: "principal gros", onclick: async () => {
            if (!p.blocs.some((b) => b.numero)) { if (!confirm("Aucun morceau à lire sur cette page. Continuer quand même ?")) return; }
            if (!derniere) { dep.i++; const s = dep.pages[dep.i]; if (!s.blocs) await analyserPage(s); vuePrincipale(); }
            else envoyer();
          } }, derniere ? "Valider et envoyer sur la tablette" : "Page suivante →")))
    )
  );
  dessiner();
  remplirListe();
}

function cleSon(texte) { return dep.voix + "|" + dep.vitesse + "|" + texte.trim(); }
async function sonDe(texte, surEtape) {
  const cle = cleSon(texte);
  if (!cacheSons.has(cle)) {
    const f = (VITESSES.find((v) => v.id === dep.vitesse) || VITESSES[0]).f;
    cacheSons.set(cle, synthetiser(texte, { voix: dep.voix, vitesse: f, surEtape }));
  }
  try { return await cacheSons.get(cle); } catch (e) { cacheSons.delete(cle); throw e; }
}

let lecteur = null;
async function ecouterMorceau(b, bouton) {
  if (!b.texte.trim()) return;
  if (lecteur) { lecteur.pause(); lecteur = null; }
  const ancien = bouton.textContent;
  bouton.disabled = true; bouton.textContent = "…";
  let a = null;
  try {
    const s = await sonDe(b.texte, (t, x) => { if (!a) a = attente(t); a.texte(t); a.progression(x); });
    if (a) a.fin();
    lecteur = new Audio(URL.createObjectURL(enWav(s.echantillons, s.frequence)));
    lecteur.play();
  } catch (e) {
    if (a) a.fin();
    console.error(e);
    message("La voix n'a pas pu se charger : " + e.message, "erreur");
  } finally { bouton.disabled = false; bouton.textContent = ancien; }
}

async function envoyer() {
  const a = attente("Je prépare la voix…");
  const eleves = [...dep.eleves];
  const faites = [];
  try {
    await prechargerVoix(dep.voix, (t, x) => { a.texte(t); a.progression(x); });
    for (let k = 0; k < dep.pages.length; k++) {
      const p = dep.pages[k];
      numeroter(p);
      const lus = p.blocs.filter((b) => b.numero);
      const groupe = window.DemoStore.uuid();
      const morceaux = [];
      for (let j = 0; j < lus.length; j++) {
        a.texte(`Page ${p.lettre} : j'enregistre la voix (${j + 1} sur ${lus.length})…`);
        a.progression(j / Math.max(1, lus.length));
        const s = await sonDe(lus[j].texte);
        const chemin = `${groupe}/son-${lus[j].numero}.mp3`;
        await api.envoyerFichier(chemin, enMp3(s.echantillons, s.frequence), "audio/mpeg");
        morceaux.push({ numero: lus[j].numero, texte: lus[j].texte.trim(), x: lus[j].mx, y: lus[j].my, audio_path: chemin });
      }
      a.texte(`Page ${p.lettre} : je fabrique le PDF et l'image…`); a.progression(1);
      let ajout = !dep.dejaNumerotee, base = p.canvas, pdf;
      if (dep.source.type === "image" && p.version === "retapee") {
        // fiche neuve : le PDF porte déjà la lettre et les pastilles, l'image de la tablette en est tirée
        pdf = await pdfRetape({ blocs: p.blocs, lettre: p.lettre, titre: (dep.titre || "").trim() });
        base = await canvasDePdf(pdf);
        ajout = false;
      }
      const grande = imageNumerotee(base, lus, p.lettre, p.badge, Math.min(1400, base.width), ajout);
      const petite = imageNumerotee(base, lus, p.lettre, p.badge, 360, ajout);
      if (!pdf) pdf = await pdfNumerote({ source: dep.source, numeroPage: p.numero, viewport: p.viewport, base: p.canvas, morceauxLus: lus, lettre: p.lettre, badge: p.badge, ajouterNumeros: ajout });
      const cheminImage = `${groupe}/page.jpg`, cheminVignette = `${groupe}/vignette.jpg`, cheminPdf = `${groupe}/fiche-${p.lettre}.pdf`;
      await api.envoyerFichier(cheminImage, await versBlob(grande, "image/jpeg", 0.82), "image/jpeg");
      await api.envoyerFichier(cheminVignette, await versBlob(petite, "image/jpeg", 0.8), "image/jpeg");
      const blobPdf = new Blob([pdf], { type: "application/pdf" });
      await api.envoyerFichier(cheminPdf, blobPdf, "application/pdf");
      const titre = (dep.titre || "").trim() + (dep.pages.length > 1 ? ` (p. ${p.numero})` : "");
      const rows = eleves.map((id) => ({
        id: window.DemoStore.uuid(), eleve_id: id, groupe, lettre: p.lettre, titre: titre.trim(), visible: true,
        image_path: cheminImage, vignette_path: cheminVignette, pdf_path: cheminPdf, voix: dep.voix,
        rubrique: dep.rubrique, jour: dep.rubrique === "jour" ? dep.jour : null
      }));
      await api.creerFiches(rows, morceaux, moi.user.id);
      faites.push({ lettre: p.lettre, pdf: blobPdf, nb: lus.length });
    }
    a.fin();
    vueFin(faites);
  } catch (e) {
    a.fin();
    console.error(e);
    message("L'envoi n'a pas marché : " + e.message + ". Rien n'a été perdu : réessaie.", "erreur");
  }
}

async function vueFin(faites) {
  const eleves = (await api.eleves()).filter((e) => dep.eleves.has(e.id));
  const zone = vider($("#contenu"));
  const nomFichier = (l) => `fiche-page-${l}-${(dep.titre || "sans-titre").normalize("NFD").replace(/[^\w -]/g, "").trim().replace(/\s+/g, "-").slice(0, 40)}.pdf`;
  zone.append(h("section", { class: "carte fin" },
    h("h2", {}, "C'est prêt ! 🎉"),
    h("p", {}, "Sur la tablette de ", eleves.map((e, i) => [i ? ", " : "", h("strong", {}, e.prenom)]),
      dep.rubrique === "garder" ? ", dans « 📚 Ma bibliothèque » :" : `, dans « ☀️ Aujourd'hui » pour ${dep.jour === aujourdHui() ? "aujourd'hui" : "le " + jourLong(dep.jour)} :`),
    h("ul", {}, faites.map((f) => h("li", {}, h("strong", {}, "Page " + f.lettre), ` · ${f.nb} morceau${f.nb > 1 ? "x" : ""} à écouter `,
      h("a", { class: "bouton", href: URL.createObjectURL(f.pdf), download: nomFichier(f.lettre) }, "📄 Télécharger le PDF à imprimer")))),
    h("p", { class: "aide" }, "Le PDF codé (lettre de page et pastilles jaunes) vient de se télécharger : il n'y a plus qu'à l'imprimer. Il reste aussi dans « Les fiches », bouton 📄 PDF."),
    h("div", { class: "actions" },
      h("button", { class: "principal", onclick: () => { nouveauDepot(); vuePrincipale(); } }, "Déposer une autre fiche"),
      eleves.length === 1 ? h("a", { class: "bouton", href: "eleve.html?e=" + eleves[0].id, target: "_blank" }, "Voir sa tablette") : null)
  ));
  // le PDF codé (lettre + numéros) se télécharge tout seul : il n'y a plus qu'à l'imprimer
  faites.forEach((f, i) => setTimeout(() => {
    const l = h("a", { href: URL.createObjectURL(f.pdf), download: nomFichier(f.lettre), hidden: true });
    document.body.append(l); l.click(); l.remove();
  }, 400 + i * 700));
  nouveauDepot();
}

// =====================================================================
//  LES FICHES
// =====================================================================
async function vueFiches(zone) {
  const [fiches, eleves, profs] = await Promise.all([api.fiches(), api.eleves(), api.profs().catch(() => [])]);
  const nomProf = Object.fromEntries(profs.map((p) => [p.user_id, p.nom]));
  const peutGerer = (f) => moi.prof.admin || f.auteur === moi.user.id;
  let seulementMiennes = localStorage.getItem("miennes") === "1";
  const corps = h("div");
  const filtre = h("label", { class: "case" }, h("input", { type: "checkbox", checked: seulementMiennes, onchange: (ev) => { seulementMiennes = ev.target.checked; localStorage.setItem("miennes", seulementMiennes ? "1" : "0"); remplir(); } }), " Seulement mes fiches");
  zone.append(h("div", { class: "barre-outils" }, filtre), corps);

  function remplir() {
    vider(corps);
    const visibles = fiches.filter((f) => !seulementMiennes || f.auteur === moi.user.id);
    if (!visibles.length) { corps.append(h("p", { class: "aide" }, "Aucune fiche pour le moment.")); return; }
    const auj = aujourdHui();
    for (const e of eleves) {
      const siennes = visibles.filter((f) => f.eleve_id === e.id);
      if (!siennes.length) continue;
      const duJour = siennes.filter((f) => f.rubrique !== "garder")
        .sort((x, y) => String(y.jour).localeCompare(String(x.jour)) || cleLettre(x.lettre) - cleLettre(y.lettre));
      const biblio = siennes.filter((f) => f.rubrique === "garder").sort((x, y) => cleLettre(x.lettre) - cleLettre(y.lettre));
      const passees = duJour.filter((f) => f.jour && f.jour < auj && peutGerer(f));
      // regrouper le travail du jour par date
      const parJour = [];
      for (const f of duJour) {
        const g = parJour.find((x) => x.jour === f.jour);
        if (g) g.fiches.push(f); else parJour.push({ jour: f.jour, fiches: [f] });
      }
      corps.append(h("section", { class: "carte eleve-fiches" },
        h("div", { class: "tete-eleve" }, avatar(e, "avatar petit"), h("h2", {}, e.prenom), h("span", { class: "espace" }),
          h("a", { class: "bouton", href: "eleve.html?e=" + e.id, target: "_blank" }, "Voir sa tablette"),
          passees.length ? h("button", { class: "danger", onclick: async () => {
            if (!confirm(`Effacer le travail des jours passés de ${e.prenom} (${passees.length} fiche(s)) ? La bibliothèque ne bouge pas.`)) return;
            const a = attente("J'efface…");
            for (const f of passees) { await api.supprimerFiche(f); fiches.splice(fiches.indexOf(f), 1); }
            a.fin(); remplir(); message("Travail des jours passés effacé.");
          } }, "Effacer les jours passés") : null),
        h("h3", { class: "rubrique-titre" }, "☀️ Travail du jour"),
        parJour.length ? parJour.map((g) => [
          h("p", { class: "jour" + (g.jour === auj ? " auj" : "") }, g.jour === auj ? "Aujourd'hui" : g.jour ? jourLong(g.jour) : "Sans date"),
          h("ul", { class: "liste-fiches" }, g.fiches.map((f) => ligneFiche(f)))
        ]) : h("p", { class: "aide" }, "Rien pour le moment."),
        h("h3", { class: "rubrique-titre" }, "📚 Ma bibliothèque"),
        biblio.length ? h("ul", { class: "liste-fiches" }, biblio.map((f) => ligneFiche(f))) : h("p", { class: "aide" }, "Rien pour le moment.")));
    }
  }

  function ligneFiche(f) {
    const img = h("img", { alt: "", loading: "lazy" });
    api.urlFichier(f.vignette_path).then((u) => { if (u) img.src = u; });
    const ouvrirPdf = async () => { const u = await api.urlFichier(f.pdf_path); if (u) window.open(u, "_blank"); };
    return h("li", { class: f.visible ? "" : "retiree" },
      img,
      h("div", { class: "infos" },
        h("span", { class: "lettre" }, "Page " + f.lettre),
        h("strong", {}, f.titre || "Sans titre"),
        h("span", { class: "aide" }, `déposée le ${dateCourte(f.created_at)}` + (nomProf[f.auteur] ? ` par ${nomProf[f.auteur]}` : "")),
        h("span", { class: "etat" }, f.visible ? "Sur la tablette" : "Retirée (gardée ici)")),
      h("div", { class: "outils" },
        h("button", { class: "petit", onclick: ouvrirPdf }, "📄 PDF"),
        peutGerer(f) ? h("button", { class: "petit", onclick: () => modifierFiche(f) }, "✏️ Modifier") : null,
        peutGerer(f) ? h("button", { class: "petit", onclick: async () => {
          await api.majFiche(f.id, { visible: !f.visible }); f.visible = !f.visible; remplir();
          message(f.visible ? "Remise sur la tablette." : "Retirée de la tablette (elle reste ici).");
        } }, f.visible ? "Retirer de la tablette" : "Remettre sur la tablette") : null,
        peutGerer(f) ? h("button", { class: "petit danger", onclick: async () => {
          if (!confirm(`Supprimer définitivement la page ${f.lettre} ? (sons, image et PDF)`)) return;
          await api.supprimerFiche(f); fiches.splice(fiches.indexOf(f), 1); remplir(); message("Fiche supprimée.");
        } }, "Supprimer") : null));
  }
  // Changer la date, le rangement, le titre, la lettre ou l'élève d'une fiche déjà déposée
  function modifierFiche(f) {
    const titre = h("input", { type: "text", maxlength: 80, value: f.titre || "" });
    const eleve = h("select", {}, eleves.map((e) => h("option", { value: e.id, selected: e.id === f.eleve_id }, e.prenom)));
    const rubrique = h("select", {},
      h("option", { value: "jour", selected: f.rubrique !== "garder" }, "☀️ Travail du jour"),
      h("option", { value: "garder", selected: f.rubrique === "garder" }, "📚 Ma bibliothèque"));
    const jour = h("input", { type: "date", value: f.jour || aujourdHui() });
    const zoneJour = h("label", {}, "Pour le jour ", jour);
    const lettre = h("select");
    const avertir = h("p", { class: "aide attention", hidden: true });
    const majLettres = () => {
      zoneJour.hidden = rubrique.value === "garder";
      const cas = api.casier(rubrique.value, jour.value);
      const prises = new Set(fiches.filter((x) => x.id !== f.id && x.eleve_id === eleve.value && api.casier(x.rubrique, x.jour) === cas).map((x) => x.lettre));
      const garde = lettre.value || f.lettre;
      vider(lettre);
      for (const l of TOUTES_LETTRES) lettre.append(h("option", { value: l, disabled: prises.has(l), selected: l === garde }, "Page " + l + (prises.has(l) ? " (déjà prise)" : "")));
      if (prises.has(lettre.value)) lettre.value = TOUTES_LETTRES.find((l) => !prises.has(l));
      avertir.hidden = lettre.value === f.lettre;
      avertir.textContent = `La page ${f.lettre} est déjà prise ce jour-là : elle deviendra la page ${lettre.value}. Pense à corriger la lettre sur la feuille imprimée.`;
    };
    [eleve, rubrique, jour].forEach((x) => x.addEventListener("change", majLettres));
    lettre.addEventListener("change", () => { avertir.hidden = lettre.value === f.lettre; avertir.textContent = `Sur la feuille imprimée, c'est la page ${f.lettre} : pense à corriger la lettre.`; });
    majLettres();
    const d = h("dialog", { class: "carte" },
      h("h3", {}, "Modifier la page " + f.lettre),
      h("label", {}, "Élève ", eleve),
      h("label", {}, "Rangement ", rubrique),
      zoneJour,
      h("label", {}, "Titre ", titre),
      h("label", {}, "Lettre ", lettre),
      avertir,
      h("div", { class: "actions" },
        h("button", { onclick: () => d.close() }, "Annuler"),
        h("button", { class: "principal", onclick: async () => {
          const patch = { titre: titre.value.trim(), eleve_id: eleve.value, rubrique: rubrique.value, jour: rubrique.value === "jour" ? jour.value : null, lettre: lettre.value };
          try { await api.majFiche(f.id, patch); Object.assign(f, patch); d.close(); remplir(); message("Fiche modifiée."); }
          catch (e) { message(e.message, "erreur"); }
        } }, "Enregistrer")));
    document.body.append(d); d.showModal();
    d.addEventListener("close", () => d.remove());
  }
  remplir();
}

function cleLettre(l) { return (parseInt(l.slice(1), 10) || 1) * 100 + l.charCodeAt(0); }

// =====================================================================
//  ÉLÈVES (Lucas)
// =====================================================================
async function vueEleves(zone) {
  const tous = await api.eleves();
  const eleves = moi.prof.admin ? tous : tous.filter((e) => e.cree_par === moi.user.id);
  const liste = h("div", { class: "liste-eleves" });
  zone.append(
    h("section", { class: "carte" },
      h("h2", {}, moi.prof.admin ? "Les élèves" : "Mes élèves"),
      h("p", { class: "aide" }, "Chacun crée ses élèves ici. Quand tu déposes une fiche, tu peux la donner à n'importe quel élève du site (par exemple un élève de l'ULIS qui vient dans ta classe)."),
      h("p", { class: "aide" }, "Le prénom seulement (pas de nom de famille), et jamais de photo d'élève : un petit animal ou un emblème suffit pour qu'il se reconnaisse. Le « lien tablette » ouvre directement les fiches d'un élève : pratique pour un raccourci sur l'écran d'accueil."),
      liste,
      h("button", { class: "ajout", onclick: async () => {
        const couleurs = ["#ef6c00", "#1565c0", "#c62828", "#00838f", "#6a1b9a", "#2e7d32", "#ad1457", "#4e342e"];
        await api.sauverEleve({ prenom: "Prénom", couleur: couleurs[eleves.length % couleurs.length], embleme: window.Heros.EMBLEMES[tous.length % 9].id, ordre: tous.length, actif: true }, moi.user.id);
        vuePrincipale();
      } }, "+ Ajouter un élève")));

  eleves.forEach((e, k) => {
    const apercu = avatar(e, "avatar moyen");
    const majApercu = () => { const n = avatar(e, "avatar moyen"); apercu.replaceWith(n); };
    const nom = h("input", { type: "text", value: e.prenom, maxlength: 40, oninput: (ev) => { e.prenom = ev.target.value; } });
    const couleur = h("input", { type: "color", value: e.couleur, oninput: (ev) => { e.couleur = ev.target.value; if (!e.image_path) apercu.innerHTML = window.Heros.svg(e.embleme, e.couleur); } });
    const embleme = h("select", { onchange: (ev) => { e.embleme = ev.target.value; if (!e.image_path) apercu.innerHTML = window.Heros.svg(e.embleme, e.couleur); } },
      window.Heros.EMBLEMES.map((x) => h("option", { value: x.id, selected: x.id === e.embleme }, x.nom)));
    const actif = h("input", { type: "checkbox", checked: e.actif, onchange: (ev) => { e.actif = ev.target.checked; } });
    const image = h("input", { type: "file", accept: "image/png,image/jpeg,image/webp", hidden: true, onchange: async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      const a = attente("J'envoie l'image…");
      try {
        const petit = await reduireImage(f, 400);
        const chemin = `eleves/${e.id}-${Date.now()}.png`;
        await api.envoyerFichier(chemin, petit, "image/png");
        const ancien = e.image_path;
        e.image_path = chemin;
        await api.sauverEleve(e);
        if (ancien) api.supprimerFichiers([ancien]).catch(() => {});
        a.fin(); vuePrincipale(); message("Image enregistrée.");
      } catch (err) { a.fin(); message(err.message, "erreur"); }
    } });
    liste.append(h("div", { class: "ligne-eleve" + (e.actif ? "" : " inactif") },
      apercu,
      h("div", { class: "champs" },
        h("label", {}, "Prénom ", nom),
        h("label", {}, "Couleur ", couleur),
        h("label", {}, "Animal ou emblème ", embleme),
        h("label", { class: "case" }, actif, " Visible sur la tablette")),
      h("div", { class: "outils" },
        h("button", { class: "petit", onclick: () => image.click() }, e.image_path ? "Changer l'image" : "Mettre une autre image (pas de photo)"),
        e.image_path ? h("button", { class: "petit", onclick: async () => { const ancien = e.image_path; e.image_path = null; await api.sauverEleve(e); api.supprimerFichiers([ancien]).catch(() => {}); vuePrincipale(); } }, "Enlever l'image") : null,
        h("button", { class: "petit", disabled: k === 0, onclick: async () => { const a = eleves[k - 1]; [a.ordre, e.ordre] = [k, k - 1]; await api.sauverEleve(a); await api.sauverEleve(e); vuePrincipale(); } }, "↑"),
        h("button", { class: "petit", disabled: k === eleves.length - 1, onclick: async () => { const b = eleves[k + 1]; [b.ordre, e.ordre] = [k, k + 1]; await api.sauverEleve(b); await api.sauverEleve(e); vuePrincipale(); } }, "↓"),
        h("button", { class: "petit", onclick: async () => {
          const lien = new URL("eleve.html?e=" + e.id, location.href).href;
          try { await navigator.clipboard.writeText(lien); message("Lien copié : " + lien); } catch { prompt("Lien tablette :", lien); }
        } }, "Lien tablette"),
        h("button", { class: "petit principal", onclick: async () => { try { e.ordre = k; await api.sauverEleve(e); message("Enregistré."); majApercu(); } catch (err) { message(err.message, "erreur"); } } }, "Enregistrer"),
        h("button", { class: "petit danger", onclick: async () => {
          if (!confirm(`Supprimer ${e.prenom} et toutes ses fiches ?`)) return;
          await api.supprimerEleve(e.id); vuePrincipale();
        } }, "Supprimer")),
      image));
  });
}

function reduireImage(fichier, cote) {
  return createImageBitmap(fichier).then((bm) => {
    const e = Math.min(1, cote / Math.max(bm.width, bm.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bm.width * e); c.height = Math.round(bm.height * e);
    c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
    return versBlob(c, "image/png");
  });
}

// =====================================================================
//  COLLÈGUES (Lucas)
// =====================================================================
async function vueCollegues(zone) {
  const profs = await api.profs();
  zone.append(h("section", { class: "carte" },
    h("h2", {}, "Les collègues"),
    h("ol", { class: "aide etapes" },
      h("li", {}, "Pour ajouter un collègue : dans Supabase, ouvre Authentication > Users > Add user > Create new user."),
      h("li", {}, "Mets son adresse e-mail et un mot de passe provisoire, coche « Auto Confirm User », puis Create user."),
      h("li", {}, "Il apparaît ici : écris son nom (ex. Mme Bensalloua). Donne-lui l'adresse du site et son mot de passe ; il pourra le changer avec « Mon mot de passe ».")),
    h("div", { class: "liste-profs" }, profs.map((p) => {
      const nom = h("input", { type: "text", value: p.nom, maxlength: 40 });
      const admin = h("input", { type: "checkbox", checked: p.admin, disabled: p.user_id === moi.user.id });
      return h("div", { class: "ligne-prof" },
        h("label", {}, "Nom affiché ", nom),
        h("label", { class: "case" }, admin, " Peut gérer les élèves et les collègues"),
        h("button", { class: "petit principal", onclick: async () => {
          try { await api.majProf({ user_id: p.user_id, nom: nom.value.trim(), admin: admin.checked }); message("Enregistré."); }
          catch (e) { message(e.message, "erreur"); }
        } }, "Enregistrer"));
    }))));
}

// ---------- mode démo ----------
const btnEffacer = $("#effacer-demo");
if (btnEffacer) btnEffacer.addEventListener("click", async () => {
  if (!confirm("Effacer toutes les données de la démo ?")) return;
  await window.DemoStore.toutEffacer(); location.reload();
});

demarrer();
