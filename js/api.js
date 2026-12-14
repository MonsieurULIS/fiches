// Accès aux données pour l'espace enseignants : Supabase en ligne, ou le mode démo du navigateur.
const CFG = window.CONFIG || {};
export const DEMO = !(CFG.supabaseUrl && CFG.supabaseCle);
const BUCKET = "fiches";
let sb = null;
const D = () => window.DemoStore;

export async function init() {
  if (DEMO) { await D().preparer(); return; }
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseCle, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
}

function verif(res) {
  if (res.error) throw new Error(traduireErreur(res.error));
  return res.data;
}

function traduireErreur(e) {
  const m = (e && (e.message || e.error_description || String(e))) || "Erreur inconnue";
  if (/Invalid login credentials/i.test(m)) return "Adresse ou mot de passe incorrect.";
  if (/Email not confirmed/i.test(m)) return "Ce compte n'est pas encore confirmé (voir Supabase > Authentication).";
  if (/row-level security|permission denied/i.test(m)) return "Tu n'as pas le droit de faire ça avec ce compte.";
  if (/Failed to fetch|NetworkError/i.test(m)) return "Pas de connexion à internet (ou Supabase est en pause).";
  return m;
}

// ---------- Connexion ----------

export async function session() {
  if (DEMO) {
    const p = await D().un("profs", "demo");
    return { user: { id: "demo", email: "demo" }, prof: p || { user_id: "demo", nom: "Démo", admin: true } };
  }
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;
  const user = data.session.user;
  const prof = verif(await sb.from("profs").select("*").eq("user_id", user.id).maybeSingle());
  return { user, prof: prof || { user_id: user.id, nom: user.email, admin: false } };
}

export async function connexion(email, mdp) {
  if (DEMO) return session();
  verif(await sb.auth.signInWithPassword({ email: email.trim(), password: mdp }));
  return session();
}

export async function deconnexion() {
  if (!DEMO) await sb.auth.signOut();
}

export async function changerMotDePasse(mdp) {
  if (DEMO) return;
  verif(await sb.auth.updateUser({ password: mdp }));
}

// ---------- Élèves (héros) ----------

export async function eleves() {
  let liste;
  if (DEMO) liste = await D().tout("eleves");
  else liste = verif(await sb.from("eleves").select("*"));
  for (const e of liste) e.prenom = e.prenom || e.heros || "";
  return liste.sort((a, b) => (a.ordre - b.ordre) || a.prenom.localeCompare(b.prenom));
}

export async function sauverEleve(e, userId) {
  const ligne = { prenom: e.prenom, couleur: e.couleur, embleme: e.embleme, image_path: e.image_path || null, ordre: e.ordre || 0, actif: e.actif !== false };
  if (DEMO) {
    const id = e.id || D().uuid();
    return D().mettre("eleves", Object.assign({ id, cree_par: e.cree_par || userId || "demo", created_at: new Date().toISOString() }, ligne));
  }
  if (e.id) return verif(await sb.from("eleves").update(ligne).eq("id", e.id).select().single());
  return verif(await sb.from("eleves").insert(ligne).select().single());
}

export async function supprimerEleve(id) {
  const sesFiches = (await fiches()).filter(f => f.eleve_id === id);
  for (const f of sesFiches) { try { await supprimerFiche(f); } catch (e) { /* fiche d'un collègue : partira avec l'élève */ } }
  if (DEMO) return D().enlever("eleves", id);
  verif(await sb.from("eleves").delete().eq("id", id));
}

// ---------- Enseignants ----------

export async function profs() {
  if (DEMO) return D().tout("profs");
  return verif(await sb.from("profs").select("*").order("nom"));
}

export async function majProf(p) {
  if (DEMO) return D().mettre("profs", p);
  verif(await sb.from("profs").update({ nom: p.nom, admin: !!p.admin }).eq("user_id", p.user_id));
}

// ---------- Fichiers ----------

export async function envoyerFichier(path, blob, type) {
  if (DEMO) return D().mettreFichier(path, blob);
  verif(await sb.storage.from(BUCKET).upload(path, blob, { contentType: type || blob.type, upsert: true, cacheControl: "31536000" }));
}

export async function supprimerFichiers(paths) {
  const liste = paths.filter(Boolean);
  if (!liste.length) return;
  if (DEMO) { for (const p of liste) await D().enleverFichier(p); return; }
  for (let i = 0; i < liste.length; i += 100) verif(await sb.storage.from(BUCKET).remove(liste.slice(i, i + 100)));
}

export async function urlFichier(path) {
  if (!path) return null;
  if (DEMO) return D().url(path);
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

// ---------- Fiches ----------

export async function fiches() {
  let liste;
  if (DEMO) liste = await D().tout("fiches");
  else liste = verif(await sb.from("fiches").select("*"));
  for (const f of liste) f.rubrique = f.rubrique || "jour";
  return liste.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

export async function morceaux(ficheId) {
  let liste;
  if (DEMO) liste = (await D().tout("morceaux")).filter(m => m.fiche_id === ficheId);
  else liste = verif(await sb.from("morceaux").select("*").eq("fiche_id", ficheId));
  return liste.sort((a, b) => a.numero - b.numero);
}

// Où se range une fiche : le travail d'un jour donné, ou la bibliothèque
export const casier = (rubrique, jour) => (rubrique === "garder" ? "garder" : "jour:" + jour);

// Lettres déjà utilisées : par élève et par casier (chaque jour repart de A)
export async function lettresPrises() {
  const r = {};
  for (const f of await fiches()) {
    const cle = f.eleve_id + "|" + casier(f.rubrique, f.jour);
    (r[cle] = r[cle] || new Set()).add(f.lettre);
  }
  return r;
}

// rows : lignes « fiches » déjà complètes (avec id) ; listeMorceaux : morceaux communs (sans fiche_id)
export async function creerFiches(rows, listeMorceaux, userId) {
  const maintenant = new Date().toISOString();
  if (DEMO) {
    for (const r of rows) {
      await D().mettre("fiches", Object.assign({ auteur: userId, created_at: maintenant }, r));
      for (const m of listeMorceaux) await D().mettre("morceaux", Object.assign({ id: D().uuid(), fiche_id: r.id }, m));
    }
    return;
  }
  verif(await sb.from("fiches").insert(rows.map(r => Object.assign({ auteur: userId }, r))));
  const tous = [];
  for (const r of rows) for (const m of listeMorceaux) tous.push(Object.assign({ fiche_id: r.id }, m));
  if (tous.length) verif(await sb.from("morceaux").insert(tous));
}

export async function majFiche(id, patch) {
  if (DEMO) {
    const f = await D().un("fiches", id);
    return D().mettre("fiches", Object.assign(f, patch));
  }
  verif(await sb.from("fiches").update(patch).eq("id", id));
}

// Supprime la fiche ; les fichiers ne partent que si plus aucun élève n'utilise la même fiche
export async function supprimerFiche(f) {
  const ms = await morceaux(f.id);
  const autres = (await fiches()).filter(x => x.groupe === f.groupe && x.id !== f.id);
  if (DEMO) {
    for (const m of ms) await D().enlever("morceaux", m.id);
    await D().enlever("fiches", f.id);
  } else {
    verif(await sb.from("fiches").delete().eq("id", f.id));
  }
  if (!autres.length) {
    await supprimerFichiers([f.image_path, f.vignette_path, f.pdf_path, f.page_path].concat(ms.map(m => m.audio_path)));
  }
}
