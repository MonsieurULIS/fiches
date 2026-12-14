/*
  Images des élèves : petits animaux et emblèmes (jamais de photo d'élève).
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

  var W = 'fill="#fff"', D = 'fill="#263238"', ROSE = 'fill="#ffb3c1" opacity=".8"';
  function yeux(x1, x2, y, r) {
    return '<circle ' + D + ' cx="' + x1 + '" cy="' + y + '" r="' + r + '"/><circle ' + D + ' cx="' + x2 + '" cy="' + y + '" r="' + r + '"/>' +
      '<circle ' + W + ' cx="' + (x1 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.35) + '"/><circle ' + W + ' cx="' + (x2 + r * 0.35) + '" cy="' + (y - r * 0.35) + '" r="' + (r * 0.35) + '"/>';
  }
  function joues(x1, x2, y) { return '<circle ' + ROSE + ' cx="' + x1 + '" cy="' + y + '" r="4.5"/><circle ' + ROSE + ' cx="' + x2 + '" cy="' + y + '" r="4.5"/>'; }
  var SOURIRE = '<path fill="none" stroke="#263238" stroke-width="2" stroke-linecap="round" d="M50 64q-3.5 4-7 1M50 64q3.5 4 7 1"/>';
  var ANIMAUX = {
    chat: '<path ' + W + ' d="M25 44L29 17l17 15zM75 44L71 17 54 32z"/><path fill="#ffb3c1" d="M29 36l2-12 8 7zM71 36l-2-12-8 7z"/><ellipse ' + W + ' cx="50" cy="55" rx="29" ry="25"/>' + yeux(40, 60, 52, 4.2) + joues(32, 68, 61) + '<path fill="#f48fb1" d="M46.5 59h7L50 63z"/>' + SOURIRE + '<path stroke="#263238" stroke-width="1.3" stroke-linecap="round" d="M27 58l-10-2M27 62l-10 2M73 58l10-2M73 62l10 2"/>',
    renard: '<path ' + W + ' d="M22 18l20 20-14 8zM78 18L58 38l14 8z"/><path fill="#ffccbc" d="M26 26l9 10-6 4zM74 26l-9 10 6 4z"/><path ' + W + ' d="M22 44q28-16 56 0-4 24-28 38-24-14-28-38z"/>' + yeux(39, 61, 52, 4) + joues(31, 69, 60) + '<circle ' + D + ' cx="50" cy="72" r="4"/>',
    hibou: '<path ' + W + ' d="M24 30l8 12h36l8-12-10 6H34z"/><ellipse ' + W + ' cx="50" cy="57" rx="28" ry="29"/><circle fill="#ffe082" cx="39" cy="50" r="11"/><circle fill="#ffe082" cx="61" cy="50" r="11"/>' + yeux(39, 61, 50, 5.5) + '<path fill="#ffa000" d="M45 59h10l-5 8z"/><path fill="none" stroke="#cfd8dc" stroke-width="2" stroke-linecap="round" d="M42 74q2 2 4 0M54 74q2 2 4 0M48 79q2 2 4 0"/>',
    panda: '<circle ' + D + ' cx="29" cy="31" r="10"/><circle ' + D + ' cx="71" cy="31" r="10"/><circle ' + W + ' cx="50" cy="55" r="28"/><ellipse ' + D + ' cx="39" cy="53" rx="7.5" ry="9.5" transform="rotate(25 39 53)"/><ellipse ' + D + ' cx="61" cy="53" rx="7.5" ry="9.5" transform="rotate(-25 61 53)"/><circle ' + W + ' cx="40" cy="52" r="3"/><circle ' + W + ' cx="60" cy="52" r="3"/>' + joues(31, 69, 63) + '<ellipse ' + D + ' cx="50" cy="62" rx="4" ry="3"/>' + SOURIRE,
    lapin: '<ellipse ' + W + ' cx="38" cy="25" rx="7.5" ry="19"/><ellipse ' + W + ' cx="62" cy="25" rx="7.5" ry="19"/><ellipse fill="#ffb3c1" cx="38" cy="25" rx="3.5" ry="13"/><ellipse fill="#ffb3c1" cx="62" cy="25" rx="3.5" ry="13"/><circle ' + W + ' cx="50" cy="60" r="25"/>' + yeux(41, 59, 57, 4) + joues(33, 67, 65) + '<path fill="#f48fb1" d="M46.5 63h7L50 67z"/><path fill="none" stroke="#263238" stroke-width="2" stroke-linecap="round" d="M50 67q-3.5 4-7 1M50 67q3.5 4 7 1"/>',
    ours: '<circle ' + W + ' cx="29" cy="33" r="11"/><circle ' + W + ' cx="71" cy="33" r="11"/><circle fill="#ffccbc" cx="29" cy="33" r="5.5"/><circle fill="#ffccbc" cx="71" cy="33" r="5.5"/><circle ' + W + ' cx="50" cy="56" r="28"/>' + yeux(39, 61, 50, 4) + joues(30, 70, 60) + '<ellipse fill="#ffe0b2" cx="50" cy="65" rx="12" ry="9"/><ellipse ' + D + ' cx="50" cy="61" rx="4.5" ry="3.2"/><path fill="none" stroke="#263238" stroke-width="2" stroke-linecap="round" d="M50 64v3M50 67q-3 3-6 1M50 67q3 3 6 1"/>',
    pingouin: '<ellipse ' + D + ' cx="50" cy="56" rx="27" ry="31"/><path ' + W + ' d="M50 38c-12-8-22 2-20 14 1 14 8 26 20 30 12-4 19-16 20-30 2-12-8-22-20-14z"/>' + yeux(42, 58, 52, 3.8) + joues(35, 65, 60) + '<path fill="#ffa000" d="M44.5 58h11L50 65z"/>',
    grenouille: '<circle ' + W + ' cx="35" cy="36" r="12"/><circle ' + W + ' cx="65" cy="36" r="12"/><ellipse ' + W + ' cx="50" cy="59" rx="31" ry="22"/>' + yeux(35, 65, 36, 5.5) + joues(28, 72, 62) + '<path fill="none" stroke="#263238" stroke-width="2.4" stroke-linecap="round" d="M36 62q14 12 28 0"/>',
    souris: '<circle ' + W + ' cx="28" cy="35" r="15"/><circle ' + W + ' cx="72" cy="35" r="15"/><circle fill="#ffb3c1" cx="28" cy="35" r="8.5"/><circle fill="#ffb3c1" cx="72" cy="35" r="8.5"/><ellipse ' + W + ' cx="50" cy="60" rx="23" ry="21"/>' + yeux(42, 58, 57, 3.8) + joues(35, 65, 65) + '<circle fill="#f48fb1" cx="50" cy="65" r="3.5"/>'
  };
  for (var a in ANIMAUX) if (ANIMAUX.hasOwnProperty(a)) FORMES[a] = ANIMAUX[a];
  var NOMS = {
    chat: "Chat", renard: "Renard", hibou: "Hibou", panda: "Panda", lapin: "Lapin", ours: "Ours", pingouin: "Pingouin", grenouille: "Grenouille", souris: "Souris",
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
