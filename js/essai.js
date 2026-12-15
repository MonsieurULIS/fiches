import { VOIX, VITESSES, synthetiser, enWav } from "./voix.js?v=202612152355";

const zone = document.getElementById("voix");
const texte = document.getElementById("texte");
const vitesse = document.getElementById("vitesse");
for (const v of VITESSES) vitesse.append(new Option(v.nom, v.id, v.id === "calme", v.id === "calme"));

let lecteur = null;
for (const v of VOIX) {
  const temps = document.createElement("div");
  temps.className = "temps";
  const bouton = document.createElement("button");
  bouton.className = "principal";
  bouton.textContent = "▶ Écouter";
  const carte = document.createElement("div");
  carte.className = "carte";
  const titre = document.createElement("h3");
  titre.textContent = v.nom;
  carte.append(titre, bouton, temps);
  zone.append(carte);
  bouton.addEventListener("click", async () => {
    if (lecteur) lecteur.pause();
    bouton.disabled = true;
    const debut = performance.now();
    try {
      const f = VITESSES.find((x) => x.id === vitesse.value).f;
      const s = await synthetiser(texte.value, {
        voix: v.id, vitesse: f,
        surEtape: (t, x) => { temps.textContent = t + (x ? " " + Math.round(x * 100) + " %" : ""); }
      });
      const duree = s.echantillons.length / s.frequence;
      temps.textContent = `Fabriqué en ${((performance.now() - debut) / 1000).toFixed(1)} s pour ${duree.toFixed(1)} s de voix.`;
      lecteur = new Audio(URL.createObjectURL(enWav(s.echantillons, s.frequence)));
      lecteur.play();
    } catch (e) {
      console.error(e);
      temps.textContent = "Impossible : " + e.message;
    } finally { bouton.disabled = false; }
  });
}

// Voix intégrée de l'appareil, pour comparer
const sel = document.getElementById("voix-systeme");
function remplirVoixSysteme() {
  const vs = (window.speechSynthesis ? speechSynthesis.getVoices() : []).filter((v) => /^fr/i.test(v.lang));
  sel.innerHTML = "";
  if (!vs.length) sel.append(new Option("Aucune voix française sur cet appareil", ""));
  vs.forEach((v, i) => sel.append(new Option(`${v.name} (${v.lang})`, String(i))));
  sel._voix = vs;
}
if (window.speechSynthesis) { remplirVoixSysteme(); speechSynthesis.onvoiceschanged = remplirVoixSysteme; }
document.getElementById("ecouter-systeme").addEventListener("click", () => {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(texte.value);
  const v = sel._voix && sel._voix[+sel.value];
  if (v) u.voice = v;
  u.lang = "fr-FR";
  u.rate = 1 / (VITESSES.find((x) => x.id === vitesse.value).f);
  speechSynthesis.speak(u);
});
