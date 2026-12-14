/*
  Côté élèves (tablette) : je touche mon héros, puis la lettre de ma page, puis le numéro jaune : j'écoute.
  JavaScript « ancien » (ES5) pour marcher sur une vieille tablette.
*/
(function () {
  var CFG = window.CONFIG || {};
  var DEMO = !(CFG.supabaseUrl && CFG.supabaseCle);
  var BASE = DEMO ? "" : String(CFG.supabaseUrl).replace(/\/+$/, "");
  var ecran = document.getElementById("ecran");
  var grande = document.getElementById("grande");
  var params = parseParams(location.search.substring(1));
  var eleveFixe = params.e || null; // lien direct vers un élève (raccourci sur l'écran d'accueil)
  var lent = false;
  var audio = null;
  var boutonQuiJoue = null;
  var cacheEleves = null;

  if (DEMO) document.getElementById("demo").style.display = "block";

  // ---------- outils ----------
  function parseParams(s) {
    var r = {}, parts = s ? s.split("&") : [];
    for (var i = 0; i < parts.length; i++) {
      var kv = parts[i].split("=");
      if (kv[0]) r[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || "");
    }
    return r;
  }
  function el(tag, classe, texte) {
    var e = document.createElement(tag);
    if (classe) e.className = classe;
    if (texte !== undefined && texte !== null) e.appendChild(document.createTextNode(String(texte)));
    return e;
  }
  function vider(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }
  function cleLettre(l) { return (parseInt(l.substring(1), 10) || 1) * 100 + l.charCodeAt(0); }
  function aujourdHui() {
    var d = new Date(), m = d.getMonth() + 1, j = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (j < 10 ? "0" : "") + j;
  }
  var JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
  var MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
  function hierDate() {
    var d = new Date(); d.setDate(d.getDate() - 1);
    var m = d.getMonth() + 1, j = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (j < 10 ? "0" : "") + j;
  }
  function dateLongue(iso) {
    var p = String(iso).split("-"), d = new Date(+p[0], +p[1] - 1, +p[2]);
    return JOURS[d.getDay()] + " " + d.getDate() + " " + MOIS[d.getMonth()];
  }
  function dateDuJour() { var d = new Date(); return JOURS[d.getDay()] + " " + d.getDate() + " " + MOIS[d.getMonth()]; }
  function idValide(id) { return /^[0-9a-fA-F-]{10,40}$/.test(id || ""); }

  function lire(chemin, ok, ko) {
    var x = new XMLHttpRequest();
    x.open("GET", BASE + "/rest/v1/" + chemin, true);
    x.setRequestHeader("apikey", CFG.supabaseCle);
    x.setRequestHeader("Authorization", "Bearer " + CFG.supabaseCle);
    x.setRequestHeader("Accept", "application/json");
    x.timeout = 20000;
    x.onload = function () {
      if (x.status >= 200 && x.status < 300) { try { ok(JSON.parse(x.responseText)); } catch (e) { ko(); } }
      else ko();
    };
    x.onerror = x.ontimeout = function () { ko(); };
    x.send();
  }
  function urlFichier(path, cb) {
    if (!path) { cb(null); return; }
    if (DEMO) { window.DemoStore.url(path).then(cb, function () { cb(null); }); return; }
    var morceaux = String(path).split("/");
    for (var i = 0; i < morceaux.length; i++) morceaux[i] = encodeURIComponent(morceaux[i]);
    cb(BASE + "/storage/v1/object/public/fiches/" + morceaux.join("/"));
  }

  // ---------- données ----------
  function chargerEleves(ok, ko) {
    if (cacheEleves) { ok(cacheEleves); return; }
    if (DEMO) {
      window.DemoStore.preparer().then(function () { return window.DemoStore.tout("eleves"); }).then(function (l) {
        var r = [];
        for (var i = 0; i < l.length; i++) if (l[i].actif) r.push(l[i]);
        r.sort(function (a, b) { return a.ordre - b.ordre; });
        cacheEleves = r; ok(r);
      }, ko);
      return;
    }
    lire("eleves?select=id,prenom,couleur,embleme,image_path,ordre&actif=eq.true&order=ordre.asc", function (l) { cacheEleves = l; ok(l); }, ko);
  }
  function chargerFiches(eleveId, ok, ko) {
    function trier(l) { l.sort(function (a, b) { return cleLettre(a.lettre) - cleLettre(b.lettre); }); return l; }
    if (DEMO) {
      window.DemoStore.tout("fiches").then(function (l) {
        var r = [];
        for (var i = 0; i < l.length; i++) if (l[i].visible && l[i].eleve_id === eleveId) r.push(l[i]);
        ok(trier(r));
      }, ko);
      return;
    }
    lire("fiches?select=id,lettre,titre,vignette_path,image_path,rubrique,jour,page_path&visible=eq.true&eleve_id=eq." + eleveId, function (l) { ok(trier(l)); }, ko);
  }
  function chargerMorceaux(ficheId, ok, ko) {
    if (DEMO) {
      window.DemoStore.tout("morceaux").then(function (l) {
        var r = [];
        for (var i = 0; i < l.length; i++) if (l[i].fiche_id === ficheId) r.push(l[i]);
        r.sort(function (a, b) { return a.numero - b.numero; });
        ok(r);
      }, ko);
      return;
    }
    lire("morceaux?select=numero,audio_path&fiche_id=eq." + ficheId + "&order=numero.asc", ok, ko);
  }

  // ---------- son ----------
  function arreter() {
    if (audio) { try { audio.pause(); } catch (e) { /* rien */ } }
    if (boutonQuiJoue) { boutonQuiJoue.className = "num"; boutonQuiJoue = null; }
  }
  function jouer(url, bouton) {
    arreter();
    if (!url) return;
    if (!audio) {
      audio = new Audio();
      audio.onended = function () { if (boutonQuiJoue) { boutonQuiJoue.className = "num"; boutonQuiJoue = null; } };
      audio.onerror = function () { if (boutonQuiJoue) { boutonQuiJoue.className = "num"; boutonQuiJoue = null; } };
    }
    audio.src = url;
    var vitesse = lent ? 0.85 : 1;
    try { audio.defaultPlaybackRate = vitesse; audio.playbackRate = vitesse; } catch (e) { /* vieux navigateur */ }
    boutonQuiJoue = bouton;
    bouton.className = "num joue";
    var p = audio.play();
    if (p && p["catch"]) p["catch"](function () { if (boutonQuiJoue) { boutonQuiJoue.className = "num"; boutonQuiJoue = null; } });
  }

  // ---------- dessin ----------
  function avatar(e, classe) {
    var s = el("span", classe || "av");
    if (e.image_path) {
      var img = document.createElement("img");
      img.alt = "";
      urlFichier(e.image_path, function (u) { if (u) img.src = u; });
      s.appendChild(img);
    } else {
      s.innerHTML = window.Heros.svg(e.embleme, e.couleur);
    }
    return s;
  }
  function barre(titre, surRetour, eleve) {
    var b = el("div", "barre");
    if (surRetour) {
      var r = el("button", "retour", "←");
      r.setAttribute("aria-label", "Retour");
      r.onclick = surRetour;
      b.appendChild(r);
    }
    if (eleve) b.appendChild(avatar(eleve));
    b.appendChild(el("div", "titre", titre));
    return b;
  }
  function probleme(texte, reessayer) {
    vider(ecran);
    var d = el("div", "vide");
    d.appendChild(el("span", "gros", "📶"));
    d.appendChild(el("div", "", texte));
    var b = el("button", "", "Réessayer");
    b.onclick = reessayer;
    d.appendChild(b);
    ecran.appendChild(d);
  }
  function chargement() { vider(ecran); ecran.appendChild(el("p", "vide", "…")); }

  // ---------- écrans ----------
  function aller(hash) {
    if (location.hash === hash) router(); else location.hash = hash;
  }

  function ecranHeros() {
    arreter();
    chargement();
    chargerEleves(function (liste) {
      vider(ecran);
      ecran.appendChild(barre("Qui es-tu ?", null, null));
      var z = el("div", "zone");
      for (var i = 0; i < liste.length; i++) (function (e) {
        var b = el("button", "heros");
        b.appendChild(avatar(e));
        b.appendChild(el("span", "", e.prenom || e.heros));
        b.onclick = function () { aller("#e=" + e.id); };
        z.appendChild(b);
      })(liste[i]);
      if (!liste.length) z.appendChild(el("p", "vide", "Pas encore d'élève."));
      ecran.appendChild(z);
    }, function () { probleme("Pas de connexion. Demande à un adulte.", ecranHeros); });
  }

  function trouverEleve(id, ok) {
    chargerEleves(function (liste) {
      for (var i = 0; i < liste.length; i++) if (liste[i].id === id) { ok(liste[i]); return; }
      ok(null);
    }, function () { probleme("Pas de connexion. Demande à un adulte.", router); });
  }

  function ecranPages(eleveId) {
    arreter();
    chargement();
    trouverEleve(eleveId, function (e) {
      if (!e) { aller(""); return; }
      chargerFiches(eleveId, function (fiches) {
        vider(ecran);
        ecran.appendChild(barre(e.prenom || e.heros, eleveFixe ? null : function () { aller(""); }, e));
        var auj = aujourdHui(), duJour = [], biblio = [], veille = "", dHier = [];
        for (var i = 0; i < fiches.length; i++) {
          var f = fiches[i];
          if (f.rubrique === "garder") biblio.push(f);
          else if (!f.jour || f.jour === auj) duJour.push(f);
          else if (f.jour < auj && f.jour > veille) veille = f.jour; // le dernier jour de classe avant aujourd'hui
        }
        for (var k = 0; k < fiches.length; k++) if (fiches[k].rubrique !== "garder" && fiches[k].jour === veille) dHier.push(fiches[k]);
        var t1 = el("h2", "partie", "☀️ Aujourd'hui");
        t1.appendChild(el("small", "", dateDuJour()));
        ecran.appendChild(t1);
        ecran.appendChild(zoneFiches(eleveId, duJour, false, "Pas de travail pour aujourd'hui."));
        if (dHier.length) {
          var t2 = el("h2", "partie hier", "⏪ " + (veille === hierDate() ? "Hier" : "La dernière fois"));
          t2.appendChild(el("small", "", dateLongue(veille)));
          ecran.appendChild(t2);
          ecran.appendChild(zoneFiches(eleveId, dHier, false, "", "hier"));
        }
        ecran.appendChild(el("h2", "partie biblio", "📚 Ma bibliothèque"));
        ecran.appendChild(zoneFiches(eleveId, biblio, true, "Rien pour le moment."));
      }, function () { probleme("Pas de connexion. Demande à un adulte.", router); });
    });
  }

  function zoneFiches(eleveId, fiches, avecTitre, vide, classe) {
    var z = el("div", "zone");
    for (var i = 0; i < fiches.length; i++) (function (f) {
      var b = el("button", "page" + (avecTitre ? " livre" : "") + (classe ? " " + classe : ""));
      b.setAttribute("aria-label", (avecTitre && f.titre ? f.titre + ", " : "") + "page " + f.lettre);
      b.appendChild(el("b", "", f.lettre));
      var img = document.createElement("img");
      img.alt = "";
      urlFichier(f.vignette_path, function (u) { if (u) img.src = u; });
      b.appendChild(img);
      if (avecTitre && f.titre) b.appendChild(el("span", "titre-livre", f.titre));
      b.onclick = function () { aller("#e=" + eleveId + "&f=" + f.id); };
      z.appendChild(b);
    })(fiches[i]);
    if (!fiches.length) z.appendChild(el("p", "rien", vide));
    return z;
  }

  function ecranNumeros(eleveId, ficheId) {
    arreter();
    chargement();
    trouverEleve(eleveId, function (e) {
      if (!e) { aller(""); return; }
      chargerFiches(eleveId, function (fiches) {
        var f = null;
        for (var i = 0; i < fiches.length; i++) if (fiches[i].id === ficheId) f = fiches[i];
        if (!f) { aller("#e=" + eleveId); return; }
        if (f.page_path) { ecranPageHtml(e, eleveId, f); return; }
        chargerMorceaux(ficheId, function (morceaux) {
          vider(ecran);
          var b = barre((f.rubrique === "garder" && f.titre ? f.titre + " · " : "") + (f.rubrique !== "garder" && f.jour && f.jour < aujourdHui() ? "Hier · " : "") + "Page " + f.lettre, function () { aller("#e=" + eleveId); }, e);
          var vig = el("button", "vignette");
          vig.setAttribute("aria-label", "Voir ma fiche en grand");
          var im = document.createElement("img");
          im.alt = "";
          urlFichier(f.vignette_path, function (u) { if (u) im.src = u; });
          vig.appendChild(im);
          vig.onclick = function () { montrerGrande(f); };
          b.appendChild(vig);
          ecran.appendChild(b);
          var z = el("div", "zone");
          for (var j = 0; j < morceaux.length; j++) (function (m) {
            var n = el("button", "num", m.numero);
            n.setAttribute("aria-label", "Écouter le numéro " + m.numero);
            var url = null;
            urlFichier(m.audio_path, function (u) { url = u; });
            n.onclick = function () {
              if (boutonQuiJoue === n) { arreter(); return; }
              jouer(url, n);
            };
            z.appendChild(n);
          })(morceaux[j]);
          if (!morceaux.length) z.appendChild(el("p", "vide", "Rien à écouter sur cette page."));
          ecran.appendChild(z);
          var c = el("div", "cmd");
          var stop = el("button", "", "⏹ Arrêter");
          stop.onclick = arreter;
          var lentB = el("button", "", "🐢 Plus lent");
          lentB.setAttribute("aria-pressed", lent ? "true" : "false");
          lentB.onclick = function () {
            lent = !lent;
            lentB.setAttribute("aria-pressed", lent ? "true" : "false");
            if (audio) { try { audio.playbackRate = lent ? 0.85 : 1; } catch (er) { /* rien */ } }
          };
          c.appendChild(stop);
          c.appendChild(lentB);
          ecran.appendChild(c);
        }, function () { probleme("Pas de connexion. Demande à un adulte.", router); });
      }, function () { probleme("Pas de connexion. Demande à un adulte.", router); });
    });
  }

  // Page interactive toute faite (ex. le livre audio de Toto) : on l'affiche en plein écran
  function ecranPageHtml(e, eleveId, f) {
    vider(ecran);
    ecran.appendChild(barre(f.titre || ("Page " + f.lettre), function () { aller("#e=" + eleveId); }, e));
    var info = el("p", "vide", "J'ouvre le livre…");
    ecran.appendChild(info);
    urlFichier(f.page_path, function (u) {
      var x = new XMLHttpRequest();
      x.open("GET", u, true);
      x.responseType = "blob";
      x.onprogress = function (ev) { if (ev.total) info.textContent = "J'ouvre le livre… " + Math.round(ev.loaded / ev.total * 100) + " %"; };
      x.onload = function () {
        if (x.status < 200 || x.status >= 300) { info.textContent = "Le livre n'a pas pu s'ouvrir."; return; }
        var blob = new Blob([x.response], { type: "text/html" });
        var cadre = document.createElement("iframe");
        cadre.className = "livre-html";
        cadre.setAttribute("title", f.titre || "Livre");
        cadre.setAttribute("allow", "autoplay");
        cadre.src = URL.createObjectURL(blob);
        ecran.removeChild(info);
        ecran.appendChild(cadre);
      };
      x.onerror = function () { info.textContent = "Pas de connexion. Demande à un adulte."; };
      x.send();
    });
  }

  function montrerGrande(f) {
    vider(grande);
    var fermer = el("button", "", "✕");
    fermer.setAttribute("aria-label", "Fermer");
    fermer.onclick = function () { grande.style.display = "none"; };
    var img = document.createElement("img");
    img.alt = "Ma fiche";
    urlFichier(f.image_path, function (u) { if (u) img.src = u; });
    img.onclick = fermer.onclick;
    grande.appendChild(img);
    grande.appendChild(fermer);
    grande.style.display = "block";
  }

  function router() {
    grande.style.display = "none";
    var p = parseParams(location.hash.replace(/^#/, ""));
    var e = idValide(p.e) ? p.e : (idValide(eleveFixe) ? eleveFixe : null);
    if (e && idValide(p.f)) ecranNumeros(e, p.f);
    else if (e) ecranPages(e);
    else ecranHeros();
  }

  if (window.addEventListener) window.addEventListener("hashchange", router, false);
  else window.onhashchange = router;
  router();
})();
