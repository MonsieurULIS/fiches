/*
  Emblèmes provisoires des héros (formes simples), en attendant les vraies images.
  JavaScript « ancien » : marche aussi sur une vieille tablette.
*/
(function () {
  var B = 'fill="#fff" stroke="#fff" stroke-linejoin="round" stroke-linecap="round"';
  var FORMES = {
    etoile: '<path ' + B + ' d="M50 18l9.4 19.1 21.1 3.1-15.3 14.9 3.6 21-18.8-9.9-18.8 9.9 3.6-21L19.5 40.2l21.1-3.1z"/>',
    comete: '<path fill="#fff" opacity=".55" d="M20 78L56 34l10 10z"/><path fill="#fff" opacity=".8" d="M28 82l34-40 6 8z"/><circle fill="#fff" cx="64" cy="38" r="14"/>',
    fusee: '<path fill="#fff" d="M50 14c12 10 16 26 14 44H36c-2-18 2-34 14-44z"/><circle cx="50" cy="38" r="6" fill="currentColor"/><path fill="#fff" d="M36 50l-10 16h12zM64 50l10 16H62z"/><path fill="#ffd54f" d="M42 62h16l-8 20z"/>',
    volcan: '<path fill="#fff" d="M18 80l20-38h24l20 38z"/><path fill="#ffd54f" d="M42 42c-2-8 2-14 8-18 2 6 8 6 10 0 4 8 2 14-2 18z"/>',
    flocon: '<g stroke="#fff" stroke-width="6" stroke-linecap="round"><path d="M50 16v68M21 33l58 34M21 67l58-34"/><path d="M42 22l8 8 8-8M42 78l8-8 8 8M18 45l11 5-3 11M82 55l-11-5 3-11M26 30l3 11-11 5M74 70l-3-11 11-5"/></g>',
    eclair: '<path fill="#fff" d="M56 14L28 56h18l-6 30 32-44H54z"/>',
    soleil: '<circle fill="#fff" cx="50" cy="50" r="16"/><g stroke="#fff" stroke-width="6" stroke-linecap="round"><path d="M50 14v10M50 76v10M14 50h10M76 50h10M25 25l7 7M68 68l7 7M25 75l7-7M68 32l7-7"/></g>',
    lune: '<path fill="#fff" d="M62 18a32 32 0 1 0 20 46A26 26 0 0 1 62 18z"/>',
    vague: '<path fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" d="M16 44c8-10 16-10 24 0s16 10 24 0 12-8 20-2M16 64c8-10 16-10 24 0s16 10 24 0 12-8 20-2"/>',
    feuille: '<path fill="#fff" d="M24 76C20 44 40 22 78 20c2 38-20 58-54 56z"/><path fill="none" stroke="currentColor" stroke-width="4" d="M26 74C40 58 52 46 66 34"/>',
    coeur: '<path fill="#fff" d="M50 80L22 52c-10-10-6-28 8-30 8-1 14 3 20 10 6-7 12-11 20-10 14 2 18 20 8 30z"/>',
    montagne: '<path fill="#fff" d="M14 78l24-40 12 18 10-14 26 36z"/><path fill="currentColor" opacity=".35" d="M38 38l-6 10 6-3 6 4z"/>'
  };
  var NOMS = {
    etoile: "Étoile", comete: "Comète", fusee: "Fusée", volcan: "Volcan", flocon: "Flocon", eclair: "Éclair",
    soleil: "Soleil", lune: "Lune", vague: "Vague", feuille: "Feuille", coeur: "Cœur", montagne: "Montagne"
  };
  function svg(embleme, couleur) {
    var c = /^#[0-9a-fA-F]{3,8}$/.test(couleur || "") ? couleur : "#1565c0";
    var f = FORMES[embleme] || FORMES.etoile;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" style="color:' + c + '" aria-hidden="true">' +
      '<circle cx="50" cy="50" r="48" fill="' + c + '"/>' +
      '<circle cx="50" cy="50" r="43" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3"/>' + f + "</svg>";
  }
  var liste = [];
  for (var k in NOMS) if (NOMS.hasOwnProperty(k)) liste.push({ id: k, nom: NOMS[k] });
  window.Heros = { svg: svg, EMBLEMES: liste };
})();
