const ADRESSE_SITE = "https://leufest.github.io/Sami_Jemli/";
const PAGE_PROJET = "projet.html";
const PICTOS = {
  "--picto-fleche": "M2 8h12M9 3l5 5-5 5",
  "--picto-fleche-bas": "M8 2v12M3 9l5 5 5-5",
};
const TAGS_EN = { "identité": "identity", "édition": "publishing", "didactique": "teaching" };

const racine = document.documentElement;
const page = document.scrollingElement;
const header = document.querySelector("header");
const listeProjets = document.getElementById("liste-projets");
const estProjet = Boolean(document.getElementById("projet"));
const avecCartes = Boolean(listeProjets) || estProjet;
const avecTextes = Boolean(document.querySelector("[data-texte]"));

const ecranCarrousel = matchMedia("(width > 1080px) and (not (max-aspect-ratio: 1/1))");
const ecranEmpile = matchMedia("(width <= 1080px)");
const sansAnimation = matchMedia("(prefers-reduced-motion: reduce)");

let langue = lireReglage("langue") === "en" ? "en" : "fr";
let projets = [];
let miniatures = {};
let textes = {};
let tagActif = new URLSearchParams(location.search).get("tag");
let redessinerNavProjets = null;
const defilementsEnCours = new WeakMap();
const ajusterImagesBientot = uneFoisParImage(ajusterImages);

dessinerPictos();
initialiserLangue();
creerBarrePage();
initialiserBoutonsDefilement();
marquerPageActuelle();
document.addEventListener("click", animerLienDuHeader);
addEventListener("pageshow", evenement => {
  if (evenement.persisted) redessinerNavProjets?.();
});
if (avecCartes) addEventListener("resize", ajusterImagesBientot);
addEventListener("resize", uneFoisParImage(mesurerTitresProjets));
if (listeProjets) {
  new ResizeObserver(placerTags).observe(listeProjets);
  initialiserFiltres();
}

try {
  [projets, miniatures, textes] = await Promise.all([
    fetch("textes/projets.json").then(reponse => reponse.json()),
    avecCartes ? fetch("textes/miniatures.json").then(reponse => reponse.json()).catch(() => ({})) : {},
    avecTextes ? fetch("textes/textes.json").then(reponse => reponse.json()).catch(() => ({})) : {},
    Promise.all([document.fonts.load("1em Literata"), document.fonts.load("italic 1em Literata")]).catch(() => {}),
  ]);
  for (const projet of projets) {
    if (projet.en?.annee) TAGS_EN[projet.annee] = projet.en.annee;
  }
  afficherPage();
  if (listeProjets && tagActif !== null && !document.getElementById("filtres").hidden) ouvrirFiltres(true);
  if (location.hash) {
    let cible = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (cible?.hidden) cible = document.getElementById("projets");
    cible?.scrollIntoView();
  }
} catch (erreur) {
  console.error("Impossible de charger les projets :", erreur);
}
requestAnimationFrame(() => racine.classList.add("pret"));


function afficherPage() {
  if (listeProjets) {
    listeProjets.replaceChildren(...projets.map(creerCarte));
    afficherTags();
  }
  if (estProjet) afficherProjet();
  else afficherNavProjets(-1);
  afficherTextes();
  accorderTitres();
}

function lireReglage(cle) {
  try { return localStorage.getItem(cle); } catch { return null; }
}

function ecrireReglage(cle, valeur) {
  try { localStorage.setItem(cle, valeur); } catch {}
}

function nomPage(chemin) {
  return chemin.replace(/\/$/, "/index.html").split("/").pop();
}

function lienProjet(projet) {
  return `${PAGE_PROJET}?id=${encodeURIComponent(projet.id)}`;
}

function texte(projet, champ) {
  return (langue === "en" && projet.en?.[champ]) || projet[champ];
}

function nomTag(tag) {
  return langue === "en" ? TAGS_EN[tag] ?? tag : tag;
}

function tagsDuProjet(projet) {
  return [...projet.tags, projet.annee];
}

function traduire(contenu) {
  return contenu[langue] ?? contenu.fr;
}

function creerLien(adresse, nom) {
  const lien = document.createElement("a");
  Object.assign(lien, { href: adresse, textContent: nom });
  if (/^https?:/.test(adresse)) Object.assign(lien, { target: "_blank", rel: "noopener" });
  return lien;
}

function creerLigne(ligne) {
  const element = document.createElement("li");
  const morceaux = [ligne].flat().filter(morceau => morceau.nom || traduire(morceau));
  morceaux.forEach((morceau, i) => {
    if (i) element.append(morceaux[i - 1].nom && morceau.nom ? " + " : " ");
    if (!morceau.nom) element.append(traduire(morceau));
    else element.append(morceau.lien ? creerLien(morceau.lien, morceau.nom) : morceau.nom);
  });
  return element;
}

function personnesDesProjets(champ) {
  const parNom = new Map();
  for (const personne of projets.flatMap(projet => texte(projet, champ) ?? []).flat()) {
    if (!parNom.get(personne.nom)?.lien) parNom.set(personne.nom, personne);
  }
  return [...parNom.values()].sort((a, b) => a.nom.localeCompare(b.nom, langue));
}

function afficherTextes() {
  for (const element of document.querySelectorAll("[data-texte]")) {
    const contenu = textes[element.dataset.texte];
    if (!contenu) continue;
    if (element.matches("ul")) element.replaceChildren(...contenu.map(creerLigne));
    else element.textContent = traduire(contenu);
  }
  for (const liste of document.querySelectorAll("[data-projets]")) {
    liste.replaceChildren(...personnesDesProjets(liste.dataset.projets).map(creerLigne));
  }
}

function estVideo(fichier) {
  return /\.(mp4|webm)$/i.test(fichier);
}

function affiche(fichier) {
  return fichier.replace(/\.(mp4|webm)$/i, ".webp");
}

function quandCharge(media, action, options) {
  media.addEventListener(media instanceof HTMLVideoElement ? "loadeddata" : "load", action, options);
}

function attendreChargement(media) {
  media.classList.add("en-attente");
  quandCharge(media, () => media.classList.remove("en-attente"), { once: true });
}

function uneFoisParImage(action) {
  let prevue = false;
  return () => {
    if (prevue) return;
    prevue = true;
    requestAnimationFrame(() => {
      prevue = false;
      action();
    });
  };
}

function defilerVers(element, propriete, arrivee, instantane = false) {
  cancelAnimationFrame(defilementsEnCours.get(element));
  if (instantane || sansAnimation.matches) {
    element[propriete] = arrivee;
    return;
  }
  const depart = element[propriete];
  let debut;
  const avancer = temps => {
    debut ??= temps;
    const avancee = Math.min(1, (temps - debut) / 200);
    element[propriete] = depart + (arrivee - depart) * avancee;
    if (avancee < 1) defilementsEnCours.set(element, requestAnimationFrame(avancer));
  };
  defilementsEnCours.set(element, requestAnimationFrame(avancer));
}


function dessinerPictos() {
  const trait = parseFloat(getComputedStyle(racine).getPropertyValue("--trait"));
  for (const [variable, trace] of Object.entries(PICTOS)) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" stroke="#000" stroke-width="${trait}" stroke-linecap="round" stroke-linejoin="round"><path vector-effect="non-scaling-stroke" d="${trace}"/></svg>`;
    racine.style.setProperty(variable, `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
  }
}

function initialiserLangue() {
  for (const element of document.querySelectorAll("[data-en]")) element.dataset.fr = element.textContent;
  for (const bouton of header.querySelectorAll("[data-langue]")) {
    bouton.addEventListener("click", () => {
      if (bouton.dataset.langue === langue) return;
      langue = bouton.dataset.langue;
      ecrireReglage("langue", langue);
      appliquerLangue();
      if (projets.length) afficherPage();
    });
  }
  appliquerLangue();
}

function appliquerLangue() {
  racine.lang = langue;
  for (const element of document.querySelectorAll("[data-en]")) element.textContent = element.dataset[langue];
  for (const bouton of header.querySelectorAll("[data-langue]")) bouton.classList.toggle("actif", bouton.dataset.langue === langue);
  accorderTitres();
}

function accorderTitres() {
  for (const titre of document.querySelectorAll(".partie > h2")) {
    titre.dataset.fr ??= titre.textContent;
    const pluriel = titre.dataset[langue] ?? titre.dataset.fr;
    let liste = titre.nextElementSibling;
    while (liste?.matches(".filtres, .filtres + .liste-tags")) liste = liste.nextElementSibling;
    const seul = !liste?.nextElementSibling
      && liste?.matches("ul, .liste-tags, .cartes")
      && [...liste.children].filter(element => !element.hidden).length === 1;
    titre.textContent = seul ? pluriel.replace(/s$/, "") : pluriel;
  }
}


function marquerPageActuelle() {
  const actuelle = estProjet ? null : nomPage(location.pathname);
  for (const lien of header.querySelectorAll("nav > a")) lien.classList.toggle("actuel", nomPage(lien.pathname) === actuelle);
}

function afficherNavProjets(index) {
  const nav = header.querySelector(".nav-projets");
  header.classList.remove("transition");
  for (const lien of header.querySelectorAll("nav > a")) {
    lien.className = "bouton";
    lien.removeAttribute("style");
    lien.removeAttribute("aria-current");
  }
  marquerPageActuelle();

  const actuel = index === -1 ? null : nav.querySelector(".actuel, .partant");
  if (actuel) {
    actuel.className = "bouton actuel";
    actuel.setAttribute("aria-current", "page");
    actuel.removeAttribute("style");
    actuel.querySelector("span").textContent = texte(projets[index], "titre");
  }
  for (const bouton of nav.querySelectorAll(":scope > :not(.actuel)")) bouton.remove();

  projets.forEach((projet, i) => {
    if (i === index) return;
    const bouton = document.createElement("a");
    const titre = document.createElement("span");
    bouton.className = "bouton";
    bouton.href = lienProjet(projet);
    bouton.title = titre.textContent = texte(projet, "titre");
    bouton.append(titre);
    if (actuel && i < index) actuel.before(bouton);
    else nav.append(bouton);
  });
  mesurerTitresProjets();

  redessinerNavProjets = () => afficherNavProjets(index);
}

function mesurerTitresProjets() {
  const plage = document.createRange();
  for (const titre of header.querySelectorAll(".nav-projets > .bouton > span")) {
    plage.selectNodeContents(titre);
    titre.parentElement.style.setProperty("--largeur-titre", `${Math.ceil(plage.getBoundingClientRect().width)}px`);
  }
}

function animerLienDuHeader(evenement) {
  const lien = evenement.target.closest("a[href]");
  if (!lien || evenement.defaultPrevented || evenement.button !== 0) return;
  if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
  if (lien.target || lien.origin !== location.origin || sansAnimation.matches) return;
  if (lien.hash && lien.pathname === location.pathname && lien.search === location.search) return;
  if (header.classList.contains("transition")) {
    evenement.preventDefault();
    return;
  }
  const siVisible = bouton => (bouton?.getBoundingClientRect().width ? bouton : null);
  const actuel = siVisible(header.querySelector(".nav-projets > .actuel, nav > .actuel"));
  const cible = siVisible(boutonDuHeader(lien));
  if ((!actuel && !cible) || cible === actuel) return;
  evenement.preventDefault();
  transitionHeader(actuel, cible, lien.href);
}

function boutonDuHeader(lien) {
  const pageVisee = nomPage(lien.pathname);
  if (pageVisee === PAGE_PROJET) {
    const id = new URLSearchParams(lien.search).get("id");
    return [...header.querySelectorAll(".nav-projets > [href]")]
      .find(bouton => new URLSearchParams(bouton.search).get("id") === id);
  }
  return [...header.querySelectorAll("nav > a")].find(bouton => nomPage(bouton.pathname) === pageVisee);
}

function transitionHeader(actuel, cible, adresse) {
  const largeur = element => element.getBoundingClientRect().width;
  const nav = header.querySelector("nav");
  const ecarts = parseFloat(getComputedStyle(nav).columnGap) * (nav.children.length - 1) || 0;
  let placeLibre = nav.clientWidth - ecarts - [...nav.children].reduce((total, element) => total + largeur(element), 0);
  const largeurs = new Map();

  if (actuel) {
    const avant = largeur(actuel);
    const classes = actuel.className;
    actuel.className = "bouton";
    const reduite = largeur(actuel);
    actuel.className = classes;
    placeLibre += avant - reduite;
    largeurs.set(actuel, [avant, reduite]);
  }
  if (cible) {
    const avant = largeur(cible);
    largeurs.set(cible, [avant, avant + placeLibre]);
    cible.removeAttribute("title");
  }

  largeurs.forEach(([avant], bouton) => { bouton.style.width = `${avant}px`; });
  header.classList.add("transition");
  header.offsetWidth;

  if (actuel) {
    actuel.className = "bouton partant";
    actuel.removeAttribute("aria-current");
  }
  if (cible) {
    cible.className = "bouton arrivant";
    cible.setAttribute("aria-current", "page");
  }
  largeurs.forEach(([, apres], bouton) => { bouton.style.width = `${apres}px`; });

  let parti = false;
  const partir = () => {
    if (parti) return;
    parti = true;
    location.href = adresse;
  };
  (cible ?? actuel).addEventListener("transitionend", evenement => {
    if (evenement.propertyName === "width") partir();
  });
  setTimeout(partir, 600);
}


function initialiserBoutonsDefilement() {
  const boutons = [...document.querySelectorAll(".bouton-defilement")];
  if (!boutons.length) return;
  const boutonVersAncre = boutons.find(bouton => bouton.hash);
  let remonterAffiche = null;
  let demiTours = 0;

  const arriveeVers = ancre => Math.min(
    ancre.getBoundingClientRect().top + page.scrollTop - parseFloat(getComputedStyle(ancre).scrollMarginTop),
    page.scrollHeight - page.clientHeight,
  );
  const seuilPourRemonter = () => (ecranEmpile.matches && boutonVersAncre ? arriveeVers(document.querySelector(boutonVersAncre.hash)) : 0);

  const mettreAJour = () => {
    const seuil = seuilPourRemonter();
    const remonter = seuil > 0 ? page.scrollTop >= seuil - 1 : page.scrollTop > 0;
    if (remonter === remonterAffiche) return;
    if (remonterAffiche !== null || remonter) demiTours++;
    remonterAffiche = remonter;
    for (const bouton of boutons) {
      bouton.classList.toggle("remonter", remonter);
      bouton.style.setProperty("--demi-tours", demiTours);
      if (remonter) bouton.setAttribute("aria-label", langue === "en" ? "Back to top" : "Revenir en haut");
      else bouton.removeAttribute("aria-label");
    }
  };
  addEventListener("scroll", mettreAJour, { passive: true });
  addEventListener("resize", mettreAJour);
  mettreAJour();

  for (const bouton of boutons) {
    bouton.addEventListener("click", evenement => {
      evenement.preventDefault();
      const arrivee = bouton.classList.contains("remonter") ? 0 : arriveeVers(document.querySelector(bouton.hash));
      defilerVers(page, "scrollTop", arrivee);
    });
  }
}

function creerBarrePage() {
  const barre = document.createElement("div");
  const curseur = document.createElement("div");
  barre.id = "barre-page";
  barre.setAttribute("aria-hidden", "true");
  curseur.className = "curseur";
  barre.append(curseur);
  document.body.append(barre);

  const course = () => Math.max(0, page.scrollHeight - page.clientHeight);
  const defilementPour = haut => {
    const libre = barre.clientHeight - curseur.offsetHeight;
    return Math.max(0, Math.min(1, libre > 0 ? haut / libre : 0)) * course();
  };

  let rapport, position;
  const mettreAJour = uneFoisParImage(() => {
    const hauteur = page.scrollHeight;
    const haut = page.scrollTop;
    const defilable = course();
    const nouveauRapport = page.clientHeight / hauteur;
    const nouvellePosition = defilable > 0 ? haut / defilable : 0;
    if (barre.hidden !== defilable <= 0) barre.hidden = defilable <= 0;
    if (nouveauRapport !== rapport) barre.style.setProperty("--rapport", rapport = nouveauRapport);
    if (nouvellePosition !== position) barre.style.setProperty("--position", position = nouvellePosition);
  });

  barre.addEventListener("pointerdown", evenement => {
    evenement.preventDefault();
    barre.setPointerCapture(evenement.pointerId);
    const hautBarre = barre.getBoundingClientRect().top;
    const cadre = curseur.getBoundingClientRect();
    const depart = evenement.clientY;
    const surCurseur = depart >= cadre.top && depart <= cadre.bottom;
    const prise = surCurseur ? depart - cadre.top : cadre.height / 2;
    if (!surCurseur) defilerVers(page, "scrollTop", defilementPour(depart - hautBarre - prise));
    let glisse = surCurseur;
    const suivre = mouvement => {
      glisse ||= Math.abs(mouvement.clientY - depart) >= barre.clientWidth;
      if (glisse) defilerVers(page, "scrollTop", defilementPour(mouvement.clientY - hautBarre - prise), true);
    };
    barre.addEventListener("pointermove", suivre);
    barre.addEventListener("pointerup", () => barre.removeEventListener("pointermove", suivre), { once: true });
  });

  addEventListener("scroll", mettreAJour, { passive: true });
  addEventListener("resize", mettreAJour);
  new ResizeObserver(mettreAJour).observe(document.body);
  mettreAJour();
}


function creerCarte(projet) {
  const carte = document.createElement("a");
  carte.className = "carte-projet";
  carte.dataset.tags = tagsDuProjet(projet).join("|");
  remplirCarte(carte, projet);
  return carte;
}

function remplirCarte(carte, projet) {
  const titre = texte(projet, "titre");
  const h3 = document.createElement("h3");
  const bande = document.createElement("div");
  h3.textContent = titre;
  bande.className = "carte-images";
  bande.append(...projet.images.map((fichier, i) => creerMiniature(projet, fichier, titre, i + 1)));
  carte.href = lienProjet(projet);
  carte.replaceChildren(h3, bande);
}

function libelleMedia(titre, video, numero) {
  return `${titre}, ${video ? (langue === "en" ? "video" : "vidéo") : "image"} ${numero}`;
}

function creerMiniature(projet, fichier, titre, numero) {
  const image = affiche(fichier);
  const dimensions = miniatures[`${projet.id}/${image}`];
  const animee = estVideo(fichier) && dimensions && !sansAnimation.matches;
  const media = document.createElement(animee ? "video" : "img");
  attendreChargement(media);

  if (animee) {
    Object.assign(media, { muted: true, loop: true, playsInline: true, autoplay: true, poster: `figures/${projet.id}/petites/${image}` });
    media.setAttribute("aria-label", libelleMedia(titre, true, numero));
  } else {
    Object.assign(media, { loading: "lazy", decoding: "async" });
    media.dataset.alt = libelleMedia(titre, false, numero);
  }

  if (dimensions) {
    media.dataset.src = `figures/${projet.id}/petites/${animee ? fichier : image}`;
    [media.width, media.height] = dimensions;
    media.style.aspectRatio = dimensions.join(" / ");
  } else {
    media.dataset.src = `figures/${projet.id}/${image}`;
    media.addEventListener("load", ajusterImagesBientot);
  }
  return media;
}

function ajusterImages() {
  const bandes = [...document.querySelectorAll(".carte-images")].filter(bande => bande.getClientRects().length);
  const medias = bandes.flatMap(bande => [...bande.children]);
  for (const media of medias) media.hidden = false;
  const dehors = bandes.flatMap(bande => {
    const fin = bande.getBoundingClientRect().right + 0.5;
    const enfants = [...bande.children];
    const premierDehors = enfants.findIndex(media => media.getBoundingClientRect().right > fin);
    return premierDehors >= 0 ? enfants.slice(premierDehors) : [];
  });
  for (const media of dehors) media.hidden = true;
  for (const media of medias) {
    if (media.hidden || media.src) continue;
    if (media.dataset.alt) media.alt = media.dataset.alt;
    media.src = media.dataset.src;
  }
}


function afficherTags() {
  const categories = [...new Set(projets.flatMap(projet => projet.tags))]
    .sort((a, b) => nomTag(a).localeCompare(nomTag(b), langue));
  const annees = [...new Set(projets.map(projet => projet.annee))]
    .sort((a, b) => b.replace(/\D/g, "") - a.replace(/\D/g, ""));
  const tags = [...categories, ...annees];

  const boutons = tags.map(tag => {
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "bouton";
    bouton.dataset.tag = tag;
    bouton.textContent = nomTag(tag);
    bouton.addEventListener("click", () => filtrer(tag === tagActif ? null : tag));
    return bouton;
  });
  const saut = document.createElement("span");
  saut.className = "saut-ligne";
  boutons.splice(categories.length, 0, saut);
  document.getElementById("liste-tags").replaceChildren(...boutons);
  placerTags();

  filtrer(tags.includes(tagActif) ? tagActif : null);
}

function placerTags() {
  const liste = document.getElementById("liste-tags");
  const saut = liste?.querySelector(".saut-ligne");
  if (!saut) return;
  const partieTags = document.getElementById("tags");
  const filtres = document.getElementById("filtres");

  partieTags.hidden = false;
  partieTags.append(liste);
  const surUneLigne = boutons => new Set(boutons.map(bouton => bouton.offsetTop)).size <= 1;
  const tous = [...liste.children];
  const position = tous.indexOf(saut);
  saut.hidden = false;
  const replie = ecranEmpile.matches || !(surUneLigne(tous.slice(0, position)) && surUneLigne(tous.slice(position + 1)));
  saut.hidden = replie;

  partieTags.hidden = replie;
  filtres.hidden = !replie;
  if (replie) filtres.after(liste);
  else ouvrirFiltres(false);
}

function initialiserFiltres() {
  const bouton = document.getElementById("bouton-filtres");
  bouton.addEventListener("click", () => ouvrirFiltres(bouton.getAttribute("aria-expanded") !== "true"));
  document.addEventListener("keydown", evenement => {
    if (evenement.key !== "Escape" || bouton.getAttribute("aria-expanded") !== "true") return;
    ouvrirFiltres(false);
    bouton.focus();
  });
}

function ouvrirFiltres(ouvert) {
  const filtres = document.getElementById("filtres");
  if (!filtres) return;
  filtres.classList.toggle("ouvert", ouvert);
  document.getElementById("bouton-filtres").setAttribute("aria-expanded", ouvert);
  marquerBoutonFiltres();
}

function marquerBoutonFiltres() {
  const bouton = document.getElementById("bouton-filtres");
  bouton?.classList.toggle("actif", bouton.getAttribute("aria-expanded") === "true");
}

function filtrer(tag) {
  tagActif = tag;
  const cartes = [...listeProjets.children];
  for (const carte of cartes) {
    carte.hidden = tag !== null && !carte.dataset.tags.split("|").includes(tag);
    carte.classList.remove("apparition");
  }
  if (!sansAnimation.matches) {
    listeProjets.offsetWidth;
    cartes.filter(carte => !carte.hidden).forEach((carte, rang) => {
      carte.style.setProperty("--rang", rang);
      carte.classList.add("apparition");
    });
  }
  for (const bouton of document.querySelectorAll("#liste-tags > .bouton")) bouton.classList.toggle("actif", bouton.dataset.tag === tag);
  marquerBoutonFiltres();
  ajusterImagesBientot();
  accorderTitres();
}


function afficherProjet() {
  const id = new URLSearchParams(location.search).get("id");
  const index = Math.max(0, projets.findIndex(projet => projet.id === id));
  const projet = projets[index];
  const titre = texte(projet, "titre");
  const description = texte(projet, "description");

  const adresse = new URL(lienProjet(projet), ADRESSE_SITE).href;
  document.title = `Sami Jemli - ${titre}`;
  definirMeta('link[rel="canonical"]', "href", adresse);
  definirMeta('meta[property="og:url"]', "content", adresse);
  definirMeta('meta[property="og:title"]', "content", document.title);
  document.getElementById("titre-projet").textContent = titre;
  document.getElementById("description").textContent = description;

  document.getElementById("tags-projet").replaceChildren(...tagsDuProjet(projet).map(tag => {
    const lien = document.createElement("a");
    lien.className = "bouton";
    lien.href = `index.html?tag=${encodeURIComponent(tag)}#tags`;
    lien.textContent = nomTag(tag);
    return lien;
  }));

  for (const champ of ["clients", "collaborations", "stages"]) {
    const lignes = texte(projet, champ) ?? [];
    document.getElementById(champ).hidden = !lignes.length;
    document.getElementById(`${champ}-projet`).replaceChildren(...lignes.map(creerLigne));
  }

  const liens = [projet.lien ?? []].flat();
  document.getElementById("liens").hidden = !liens.length;
  document.getElementById("liens-projet").replaceChildren(...liens.map(adresse => {
    const element = document.createElement("li");
    element.append(creerLien(adresse, new URL(adresse).hostname.replace(/^www\./, "")));
    return element;
  }));

  if (!document.querySelector("#galerie > *")) afficherGalerie(projet);
  document.querySelectorAll("#galerie > *").forEach((media, i) => {
    const video = media instanceof HTMLVideoElement;
    const libelle = libelleMedia(titre, video, i + 1);
    if (video) media.setAttribute("aria-label", libelle);
    else media.alt = libelle;
  });
  afficherNavProjets(index);
  remplirCarte(document.querySelector("#autre-projet .carte-projet"), projets[(index + 1) % projets.length]);
  ajusterImages();
}

function definirMeta(selecteur, attribut, valeur) {
  const element = document.querySelector(selecteur);
  if (element) element[attribut] = valeur;
}

function creerMediaGalerie(projet, fichier) {
  const video = estVideo(fichier);
  const media = document.createElement(video ? "video" : "img");
  const dimensions = miniatures[`${projet.id}/${affiche(fichier)}`];
  attendreChargement(media);
  if (dimensions) {
    const [largeur, hauteur] = dimensions;
    media.style.aspectRatio = `auto ${largeur} / ${hauteur}`;
    media.style.setProperty("--proportion", largeur / hauteur);
  }
  if (video) {
    Object.assign(media, {
      muted: true,
      loop: true,
      playsInline: true,
      autoplay: !sansAnimation.matches,
      controls: sansAnimation.matches,
      poster: `figures/${projet.id}/${affiche(fichier)}`,
    });
  } else {
    media.decoding = "async";
  }
  media.src = `figures/${projet.id}/${fichier}`;
  return media;
}

function afficherGalerie(projet) {
  const galerie = document.getElementById("galerie");
  const carrousel = document.getElementById("carrousel");
  const rangee = document.getElementById("saucisses-galerie");
  const medias = projet.images.map(fichier => creerMediaGalerie(projet, fichier));
  galerie.replaceChildren(...medias);
  if (!medias.length) return;

  let arrets = null;
  let cadre = null;
  let intacte = true;
  let allumee = -1;
  let sensAffiche = 0;

  const oublierMesures = () => {
    arrets = null;
    cadre = null;
  };
  const mesurerCadre = () => (cadre ??= galerie.getBoundingClientRect());
  const mesurerArrets = () => {
    if (arrets) return arrets;
    const course = Math.max(0, galerie.scrollWidth - galerie.clientWidth);
    const { left, width } = galerie.getBoundingClientRect();
    const milieu = left + width / 2;
    return (arrets = medias.map(media => {
      const { left: gauche, width: largeur } = media.getBoundingClientRect();
      return Math.max(0, Math.min(course, galerie.scrollLeft + gauche + largeur / 2 - milieu));
    }));
  };
  const rangActuel = () => {
    const liste = mesurerArrets();
    const distance = i => Math.abs(liste[i] - galerie.scrollLeft);
    return liste.reduce((meilleur, _, i) => (distance(i) < distance(meilleur) ? i : meilleur), 0);
  };
  const allerA = i => {
    intacte = false;
    defilerVers(galerie, "scrollLeft", mesurerArrets()[i]);
  };

  const saucisses = medias.map((_, i) => {
    const saucisse = document.createElement("button");
    saucisse.type = "button";
    saucisse.tabIndex = -1;
    saucisse.className = "saucisse";
    saucisse.addEventListener("click", () => allerA(i));
    return saucisse;
  });
  rangee.replaceChildren(...saucisses);
  rangee.hidden = medias.length < 2;

  const allumerSaucisse = uneFoisParImage(() => {
    const i = rangActuel();
    if (i === allumee) return;
    saucisses[allumee]?.classList.remove("actuelle");
    saucisses[i].classList.add("actuelle");
    allumee = i;
  });

  const placerCarrousel = uneFoisParImage(() => {
    carrousel.style.setProperty("--carrousel-haut", `${carrousel.getBoundingClientRect().top + scrollY}px`);
  });

  const centrerExtremites = uneFoisParImage(() => {
    oublierMesures();
    galerie.style.paddingLeft = galerie.style.paddingRight = "";
    if (!ecranCarrousel.matches) return;
    const styles = getComputedStyle(galerie);
    const margeGauche = parseFloat(styles.paddingLeft);
    const margeDroite = parseFloat(styles.paddingRight);
    const largeur = galerie.clientWidth;
    const gauche = Math.max(margeGauche, (largeur - medias[0].getBoundingClientRect().width) / 2);
    galerie.style.paddingLeft = `${gauche}px`;
    galerie.style.paddingRight = `${Math.max(margeDroite, (largeur - medias.at(-1).getBoundingClientRect().width) / 2)}px`;
    if (intacte) galerie.scrollLeft = gauche - margeGauche;
  });

  const sensDuPointeur = evenement => {
    const { left, width } = mesurerCadre();
    return evenement.clientX < left + width / 2 ? -1 : 1;
  };

  galerie.addEventListener("scroll", allumerSaucisse, { passive: true });
  addEventListener("scroll", () => { cadre = null; }, { passive: true });
  galerie.addEventListener("click", evenement => {
    if (ecranCarrousel.matches) allerA((rangActuel() + sensDuPointeur(evenement) + medias.length) % medias.length);
  });
  galerie.addEventListener("pointermove", evenement => {
    const sens = sensDuPointeur(evenement);
    if (sens === sensAffiche) return;
    sensAffiche = sens;
    galerie.classList.toggle("vers-gauche", sens < 0);
    galerie.classList.toggle("vers-droite", sens > 0);
  }, { passive: true });
  for (const type of ["wheel", "touchstart", "keydown"]) {
    galerie.addEventListener(type, () => { intacte = false; }, { passive: true, once: true });
  }
  for (const media of medias) quandCharge(media, oublierMesures, { once: true });
  quandCharge(medias[0], centrerExtremites);
  quandCharge(medias.at(-1), centrerExtremites);
  ecranCarrousel.addEventListener("change", centrerExtremites);
  addEventListener("resize", () => {
    oublierMesures();
    allumerSaucisse();
    placerCarrousel();
    centrerExtremites();
  });
  new ResizeObserver(placerCarrousel).observe(document.getElementById("titre-projet"));
  allumerSaucisse();
  placerCarrousel();
  centrerExtremites();
}
