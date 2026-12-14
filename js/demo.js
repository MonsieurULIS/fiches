/*
  Mode démo : les données restent dans ce navigateur (IndexedDB).
  Sert à essayer le site avant de le brancher sur Supabase.
  Écrit en JavaScript « ancien » pour marcher aussi sur une vieille tablette.
*/
(function () {
  var NOM_BASE = "fiches-qui-parlent-demo";
  var STORES = ["eleves", "fiches", "morceaux", "profs", "fichiers"];
  var basePromise = null;
  var urlsFaites = {};

  function ouvrir() {
    if (basePromise) return basePromise;
    basePromise = new Promise(function (ok, ko) {
      var req = indexedDB.open(NOM_BASE, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        for (var i = 0; i < STORES.length; i++) {
          if (!db.objectStoreNames.contains(STORES[i])) {
            db.createObjectStore(STORES[i], { keyPath: STORES[i] === "fichiers" ? "path" : (STORES[i] === "profs" ? "user_id" : "id") });
          }
        }
      };
      req.onsuccess = function () { ok(req.result); };
      req.onerror = function () { ko(req.error); };
    });
    return basePromise;
  }

  function tx(store, mode, fn) {
    return ouvrir().then(function (db) {
      return new Promise(function (ok, ko) {
        var t = db.transaction(store, mode);
        var s = t.objectStore(store);
        var res = fn(s);
        t.oncomplete = function () { ok((typeof IDBRequest !== "undefined" && res instanceof IDBRequest) ? res.result : res); };
        t.onerror = function () { ko(t.error); };
        t.onabort = function () { ko(t.error); };
      });
    });
  }

  function tout(store) { return tx(store, "readonly", function (s) { return s.getAll(); }); }
  function un(store, id) { return tx(store, "readonly", function (s) { return s.get(id); }); }
  function mettre(store, obj) { return tx(store, "readwrite", function (s) { s.put(obj); return obj; }); }
  function enlever(store, id) { return tx(store, "readwrite", function (s) { s["delete"](id); return true; }); }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }

  var HEROS_DEMO = [
    { heros: "Super Comète", couleur: "#ef6c00", embleme: "comete" },
    { heros: "Super Fusée", couleur: "#1565c0", embleme: "fusee" },
    { heros: "Super Volcan", couleur: "#c62828", embleme: "volcan" },
    { heros: "Super Flocon", couleur: "#00838f", embleme: "flocon" }
  ];

  function preparer() {
    return tout("eleves").then(function (els) {
      if (els.length) return els;
      var ps = [];
      for (var i = 0; i < HEROS_DEMO.length; i++) {
        var h = HEROS_DEMO[i];
        ps.push(mettre("eleves", { id: uuid(), heros: h.heros, couleur: h.couleur, embleme: h.embleme, image_path: null, ordre: i, actif: true, created_at: new Date().toISOString() }));
      }
      ps.push(mettre("profs", { user_id: "demo", nom: "Démo (Lucas)", admin: true }));
      return Promise.all(ps);
    });
  }

  window.DemoStore = {
    uuid: uuid,
    preparer: preparer,
    tout: tout,
    un: un,
    mettre: mettre,
    enlever: enlever,
    mettreFichier: function (path, blob) { delete urlsFaites[path]; return mettre("fichiers", { path: path, blob: blob }); },
    enleverFichier: function (path) { delete urlsFaites[path]; return enlever("fichiers", path); },
    lireFichier: function (path) { return un("fichiers", path).then(function (f) { return f ? f.blob : null; }); },
    url: function (path) {
      if (!path) return Promise.resolve(null);
      if (urlsFaites[path]) return Promise.resolve(urlsFaites[path]);
      return un("fichiers", path).then(function (f) {
        if (!f) return null;
        urlsFaites[path] = URL.createObjectURL(f.blob);
        return urlsFaites[path];
      });
    },
    toutEffacer: function () {
      basePromise = null;
      return new Promise(function (ok) {
        var r = indexedDB.deleteDatabase(NOM_BASE);
        r.onsuccess = r.onerror = r.onblocked = function () { ok(); };
      });
    }
  };
})();
