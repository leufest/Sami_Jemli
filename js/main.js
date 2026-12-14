const PAGE_ACCUEIL = "index.html";
const PAGE_PROJET = "projet.html";
const TAGS_EN = { "identité": "identity", "édition": "publishing", "didactique": "teaching" };

const header = document.querySelector("header");
const ecranCarrousel = matchMedia("(width > 1080px) and (not (max-aspect-ratio: 1/1))");
const sansAnimation = matchMedia("(prefers-reduced-motion: reduce)");
const estAccueil = Boolean(document.getElementById("liste-projets"));
const estProjet = Boolean(document.getElementById("projet"));
const avecCartes = Boolean(document.querySelector(".carte-projet, .cartes"));

let langue = lireReglage("langue") === "en" ? "en" : "fr";
let projets = [];
let miniatures = {};
let tagActif = new URLSearchParams(location.search).get("tag");
let redessinerNavProjets = null;
const defilements = new WeakMap();
const ajusterImagesBientot = parImage(ajusterImages);

initialiserGrille();
initialiserLangue();
creerBarrePage();
initialiserBoutonsDefilement();
addEventListener("resize", parImage(verifierPlaceLangues));
document.fonts.ready.then(verifierPlaceLangues);
marquerPageActuelle();
if (avecCartes) addEventListener("resize", ajusterImagesBientot);
if (estAccueil) new ResizeObserver(placerSautTags).observe(document.getElementById("liste-tags"));
if (estAccueil) suivreEcartAncre(document.getElementById("tags"), document.getElementById("projets"), document.getElementById("tags"));
if (estProjet) suivreEcartAncre(document.getElementById("partie-tags"), document.getElementById("autre-projet"), document.getElementById("projet"));
addEventListener("pageshow", evenement => {
  if (evenement.persisted) redessinerNavProjets?.();
});

Promise.all([
  fetch("projets.json").then(reponse => reponse.json()),
  avecCartes ? fetch("figures/miniatures.json").then(reponse => reponse.json()).catch(() => ({})) : {},
  // Les largeurs du header se mesurent avec la police définitive, pas avec celle de secours.
  Promise.all([document.fonts.load("1em Literata"), document.fonts.load("italic 1em Literata")]).catch(() => {}),
])
  .then(([donnees, dimensions]) => {
    projets = donnees;
    miniatures = dimensions;
    projets.forEach(projet => {
      if (projet.en?.annee) TAGS_EN[projet.annee] = projet.en.annee;
    });
    afficherPage();
    // Le navigateur a visé l'ancre avant que les projets n'allongent la page, et il s'est arrêté trop tôt.
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  })
  .catch(erreur => console.error("Impossible de charger les projets :", erreur))
  // Une image plus tard, après les ajustements prévus par parImage, pour tout montrer déjà en place.
  .finally(() => requestAnimationFrame(() => document.documentElement.classList.add("pret")));

function afficherPage() {
  if (estAccueil) {
    document.getElementById("liste-projets").replaceChildren(...projets.map(creerCarte));
    afficherTags();
  }
  if (estProjet) afficherProjet();
  else afficherNavProjets(-1);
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
  return langue === "en" ? TAGS_EN[tag] || tag : tag;
}

function tagsDuProjet(projet) {
  return [...projet.tags, projet.annee];
}

function lienExterne(adresse, nom) {
  const lien = document.createElement("a");
  lien.href = adresse;
  lien.target = "_blank";
  lien.rel = "noopener";
  lien.textContent = nom;
  return lien;
}

function attendreImage(image) {
  image.classList.add("en-attente");
  image.addEventListener(evenementCharge(image), () => image.classList.remove("en-attente"), { once: true });
}

function evenementCharge(media) {
  return media instanceof HTMLVideoElement ? "loadeddata" : "load";
}

function estVideo(fichier) {
  return /\.(mp4|webm)$/i.test(fichier);
}

// Une vidéo a pour affiche une image du même nom en .webp, qui sert aussi de miniature dans les cartes.
function affiche(fichier) {
  return fichier.replace(/\.(mp4|webm)$/i, ".webp");
}

function dimensionner(image, dimensions) {
  if (!dimensions) return;
  const [largeur, hauteur] = dimensions;
  image.style.aspectRatio = `auto ${largeur} / ${hauteur}`;
  image.style.setProperty("--proportion", largeur / hauteur);
}

function parImage(fonction) {
  let prevu = false;
  return () => {
    if (prevu) return;
    prevu = true;
    requestAnimationFrame(() => {
      prevu = false;
      fonction();
    });
  };
}

function defilerVers(element, sens, arrivee, instantane = false) {
  cancelAnimationFrame(defilements.get(element));
  if (instantane || sansAnimation.matches) {
    element[sens] = arrivee;
    return;
  }
  const depart = element[sens];
  let debut = null;
  const etape = temps => {
    debut ??= temps;
    const avancee = Math.min(1, (temps - debut) / 200);
    element[sens] = depart + (arrivee - depart) * avancee;
    if (avancee < 1) defilements.set(element, requestAnimationFrame(etape));
  };
  defilements.set(element, requestAnimationFrame(etape));
}


function initialiserGrille() {
  const bouton = document.getElementById("bouton-grille");
  if (!bouton) return;
  const calque = document.createElement("div");
  calque.id = "grille";
  document.body.append(calque);
  const afficher = visible => {
    document.documentElement.classList.toggle("grille-visible", visible);
    bouton.classList.toggle("actif", visible);
  };
  bouton.addEventListener("click", () => {
    const visible = !bouton.classList.contains("actif");
    afficher(visible);
    ecrireReglage("grille", visible ? "oui" : "");
  });
  afficher(lireReglage("grille") === "oui");
}

function initialiserLangue() {
  document.querySelectorAll("[data-en]").forEach(element => {
    element.dataset.fr = element.textContent;
  });
  header.querySelectorAll("[data-langue]").forEach(bouton => {
    bouton.addEventListener("click", () => {
      if (bouton.dataset.langue === langue) return;
      langue = bouton.dataset.langue;
      ecrireReglage("langue", langue);
      appliquerLangue();
      if (projets.length) afficherPage();
    });
  });
  appliquerLangue();
}

function appliquerLangue() {
  document.documentElement.lang = langue;
  document.querySelectorAll("[data-en]").forEach(element => {
    element.textContent = element.dataset[langue];
  });
  header.querySelectorAll("[data-langue]").forEach(bouton => {
    bouton.classList.toggle("actif", bouton.dataset.langue === langue);
  });
  accorderTitres();
  verifierPlaceLangues();
}

function verifierPlaceLangues() {
  header.classList.remove("sans-langues");
  if (header.scrollWidth > header.clientWidth) header.classList.add("sans-langues");
}

function accorderTitres() {
  document.querySelectorAll(".partie > h2").forEach(titre => {
    if (!titre.dataset.en) titre.dataset.pluriel ??= titre.textContent;
    const pluriel = titre.dataset.en ? titre.dataset[langue] : titre.dataset.pluriel;
    const liste = titre.nextElementSibling;
    const seul = !liste?.nextElementSibling && liste?.matches("ul, .liste-tags, .cartes")
      && [...liste.children].filter(element => !element.hidden).length === 1;
    titre.textContent = seul ? pluriel.replace(/s$/, "") : pluriel;
  });
}


function marquerPageActuelle() {
  const actuelle = estProjet ? null : nomPage(location.pathname);
  header.querySelectorAll("nav > a").forEach(lien => {
    lien.classList.toggle("actuel", nomPage(lien.pathname) === actuelle);
  });
}

function afficherNavProjets(index) {
  const nav = header.querySelector(".nav-projets");
  header.classList.remove("transition");
  header.querySelectorAll("nav > a").forEach(lien => {
    lien.className = "bouton";
    lien.removeAttribute("style");
    lien.removeAttribute("aria-current");
  });
  marquerPageActuelle();

  const actuel = index === -1 ? null : nav.querySelector(".actuel, .partant");
  if (actuel) {
    actuel.className = "bouton actuel";
    actuel.setAttribute("aria-current", "page");
    actuel.removeAttribute("style");
    actuel.querySelector("span").textContent = texte(projets[index], "titre");
  }
  nav.querySelectorAll(":scope > :not(.actuel)").forEach(bouton => bouton.remove());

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

  redessinerNavProjets = () => afficherNavProjets(index);
  verifierPlaceLangues();
}

document.addEventListener("click", evenement => {
  const lien = evenement.target.closest("a[href]");
  if (!lien || evenement.defaultPrevented || evenement.button !== 0) return;
  if (evenement.metaKey || evenement.ctrlKey || evenement.shiftKey || evenement.altKey) return;
  if (lien.target || lien.origin !== location.origin || sansAnimation.matches) return;
  if (lien.hash && lien.pathname === location.pathname && lien.search === location.search) return;
  if (header.classList.contains("transition")) {
    evenement.preventDefault();
    return;
  }
  const visible = bouton => (bouton?.getBoundingClientRect().width ? bouton : null);
  const actuel = visible(header.querySelector(".nav-projets > .actuel, nav > .actuel"));
  const cible = visible(boutonDuHeader(lien));
  if ((!actuel && !cible) || cible === actuel) return;
  evenement.preventDefault();
  transitionHeader(actuel, cible, lien.href);
});

function boutonDuHeader(lien) {
  const page = nomPage(lien.pathname);
  if (page === PAGE_PROJET) {
    const id = new URLSearchParams(lien.search).get("id");
    return [...header.querySelectorAll(".nav-projets > [href]")]
      .find(bouton => new URLSearchParams(bouton.search).get("id") === id);
  }
  return [...header.querySelectorAll("nav > a")].find(bouton => nomPage(bouton.pathname) === page);
}

function transitionHeader(actuel, cible, adresse) {
  const largeur = element => element.getBoundingClientRect().width;
  const nav = header.querySelector("nav");
  let libre = nav.clientWidth - [...nav.children].reduce((total, element) => total + largeur(element), 0);
  const departs = new Map();

  if (actuel) {
    const avant = largeur(actuel);
    const classes = actuel.className;
    actuel.className = "bouton";
    const reduite = largeur(actuel);
    actuel.className = classes;
    libre += avant - reduite;
    departs.set(actuel, [avant, reduite]);
  }
  if (cible) {
    const avant = largeur(cible);
    departs.set(cible, [avant, avant + libre]);
    cible.removeAttribute("title");
  }

  departs.forEach(([avant], bouton) => { bouton.style.width = `${avant}px`; });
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
  departs.forEach(([, apres], bouton) => { bouton.style.width = `${apres}px`; });

  let parti = false;
  const partir = () => {
    if (parti) return;
    parti = true;
    location.href = adresse;
  };
  (cible || actuel).addEventListener("transitionend", e => { if (e.propertyName === "width") partir(); });
  setTimeout(partir, 600);
}


function initialiserBoutonsDefilement() {
  const boutons = document.querySelectorAll(".bouton-defilement");
  if (!boutons.length) return;
  const page = document.scrollingElement;
  let etat = null;
  let demiTours = 0;
  const mettreAJour = () => {
    const remonter = page.scrollTop > 0;
    if (remonter === etat) return;
    if (etat !== null || remonter) demiTours++;
    etat = remonter;
    boutons.forEach(bouton => {
      bouton.classList.toggle("remonter", remonter);
      bouton.style.setProperty("--demi-tours", demiTours);
      if (bouton.id === "remonter") bouton.hidden = !remonter;
      if (remonter) bouton.setAttribute("aria-label", langue === "en" ? "Back to top" : "Revenir en haut");
      else bouton.removeAttribute("aria-label");
    });
  };
  addEventListener("scroll", mettreAJour, { passive: true });
  mettreAJour();

  boutons.forEach(bouton => bouton.addEventListener("click", evenement => {
    evenement.preventDefault();
    let arrivee = 0;
    if (!bouton.classList.contains("remonter")) {
      const cible = document.querySelector(bouton.hash);
      arrivee = cible.getBoundingClientRect().top + page.scrollTop - parseFloat(getComputedStyle(cible).scrollMarginTop);
      arrivee = Math.min(arrivee, page.scrollHeight - page.clientHeight);
    }
    defilerVers(page, "scrollTop", arrivee);
  }));
}

function creerBarrePage() {
  const barre = document.createElement("div");
  const curseur = document.createElement("div");
  const page = document.scrollingElement;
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

  let rapport, position, dessous;
  const mettreAJour = parImage(() => {
    const hauteur = page.scrollHeight;
    const haut = page.scrollTop;
    const c = Math.max(0, hauteur - page.clientHeight);
    const nouveauRapport = page.clientHeight / hauteur;
    const nouvellePosition = c > 0 ? haut / c : 0;
    // Sur téléphone, clientHeight ne compte pas la place libérée par la barre d'adresse repliée, innerHeight si.
    const nouveauDessous = haut < hauteur - innerHeight - 1;
    if (barre.hidden !== c <= 0) barre.hidden = c <= 0;
    if (nouveauRapport !== rapport) barre.style.setProperty("--rapport", rapport = nouveauRapport);
    if (nouvellePosition !== position) barre.style.setProperty("--position", position = nouvellePosition);
    if (nouveauDessous !== dessous) document.documentElement.classList.toggle("contenu-dessous", dessous = nouveauDessous);
  });

  barre.addEventListener("pointerdown", evenement => {
    evenement.preventDefault();
    barre.setPointerCapture(evenement.pointerId);
    const haut = barre.getBoundingClientRect().top;
    const cadre = curseur.getBoundingClientRect();
    const depart = evenement.clientY;
    const surCurseur = depart >= cadre.top && depart <= cadre.bottom;
    const prise = surCurseur ? depart - cadre.top : cadre.height / 2;
    if (!surCurseur) defilerVers(page, "scrollTop", defilementPour(depart - haut - prise));
    let glisse = surCurseur;
    const suivre = e => {
      glisse ||= Math.abs(e.clientY - depart) >= barre.clientWidth;
      if (glisse) defilerVers(page, "scrollTop", defilementPour(e.clientY - haut - prise), true);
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
  carte.href = lienProjet(projet);
  h3.textContent = titre;
  bande.className = "carte-images";
  bande.append(...projet.images.map((original, i) => {
    const fichier = affiche(original);
    const dimensions = miniatures[`${projet.id}/${fichier}`];
    // Sans miniature, une vidéo resterait à sa taille d'origine : on garde alors son affiche.
    const video = estVideo(original) && !sansAnimation.matches && dimensions;
    const image = document.createElement(video ? "video" : "img");
    attendreImage(image);
    if (video) {
      image.muted = image.loop = image.playsInline = image.autoplay = true;
      image.poster = `figures/${projet.id}/petites/${fichier}`;
      image.setAttribute("aria-label", `${titre}, vidéo ${i + 1}`);
      image.dataset.src = `figures/${projet.id}/petites/${original}`;
      [image.width, image.height] = dimensions;
      image.style.aspectRatio = `${dimensions[0]} / ${dimensions[1]}`;
      return image;
    }
    image.loading = "lazy";
    image.decoding = "async";
    image.dataset.alt = `${titre}, image ${i + 1}`;
    if (dimensions) {
      image.dataset.src = `figures/${projet.id}/petites/${fichier}`;
      [image.width, image.height] = dimensions;
      image.style.aspectRatio = `${dimensions[0]} / ${dimensions[1]}`;
    } else {
      image.dataset.src = `figures/${projet.id}/${fichier}`;
      image.addEventListener("load", ajusterImagesBientot);
    }
    return image;
  }));
  carte.replaceChildren(h3, bande);
}

function ajusterImages() {
  const bandes = [...document.querySelectorAll(".carte-images")]
    .filter(bande => bande.getClientRects().length)
    .map(bande => ({ bande, images: [...bande.children] }));
  bandes.forEach(({ images }) => images.forEach(image => { image.hidden = false; }));
  bandes
    .flatMap(({ bande, images }) => {
      const fin = bande.getBoundingClientRect().right;
      const dehors = images.findIndex(image => image.getBoundingClientRect().right > fin + 0.5);
      return dehors >= 0 ? images.slice(dehors) : [];
    })
    .forEach(image => { image.hidden = true; });
  bandes.forEach(({ images }) => images.forEach(image => {
    if (!image.hidden && !image.src) {
      if (image.dataset.alt) image.alt = image.dataset.alt;
      image.src = image.dataset.src;
    }
  }));
}


function afficherTags() {
  const categories = [...new Set(projets.flatMap(projet => projet.tags))].sort();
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
  placerSautTags();

  filtrer(tags.includes(tagActif) ? tagActif : null);
}

// La hauteur minimale de la dernière section en dépend, pour que l'ancre puisse toujours remonter sous le header.
function suivreEcartAncre(ancre, derniere, contenu) {
  new ResizeObserver(() => {
    const ecart = derniere.getBoundingClientRect().top - ancre.getBoundingClientRect().top;
    document.documentElement.style.setProperty("--ecart-ancre", `${ecart}px`);
  }).observe(contenu);
}

// Mots-clés et années vont chacun sur leur ligne, sauf si l'une des deux listes doit déjà passer à la ligne :
// alors elles se suivent sans saut.
function placerSautTags() {
  const saut = document.querySelector("#liste-tags > .saut-ligne");
  if (!saut) return;
  const surUneLigne = boutons => new Set(boutons.map(bouton => bouton.offsetTop)).size <= 1;
  const tous = [...saut.parentElement.children];
  const position = tous.indexOf(saut);
  saut.hidden = false;
  saut.hidden = !(surUneLigne(tous.slice(0, position)) && surUneLigne(tous.slice(position + 1)));
}

function filtrer(tag) {
  tagActif = tag;
  document.querySelectorAll("#liste-projets > .carte-projet").forEach(carte => {
    carte.hidden = tag !== null && !carte.dataset.tags.split("|").includes(tag);
  });
  document.querySelectorAll("#liste-tags > .bouton").forEach(bouton => {
    bouton.classList.toggle("actif", bouton.dataset.tag === tag);
  });
  ajusterImagesBientot();
  accorderTitres();
}


function afficherProjet() {
  const id = new URLSearchParams(location.search).get("id");
  const index = Math.max(0, projets.findIndex(projet => projet.id === id));
  const projet = projets[index];
  const titre = texte(projet, "titre");
  const description = texte(projet, "description");

  document.title = `${titre} — Sami Jemli`;
  document.querySelector('meta[name="description"]').content = description;
  document.getElementById("titre-projet").textContent = titre;
  document.getElementById("description").textContent = description;

  document.getElementById("tags-projet").replaceChildren(...tagsDuProjet(projet).map(tag => {
    const lien = document.createElement("a");
    lien.className = "bouton";
    lien.href = `${PAGE_ACCUEIL}?tag=${encodeURIComponent(tag)}#tags`;
    lien.textContent = nomTag(tag);
    return lien;
  }));

  ["clients", "collaborations", "stages"].forEach(champ => {
    const lignes = projet[champ] || [];
    document.getElementById(champ).hidden = !lignes.length;
    document.getElementById(`${champ}-projet`).replaceChildren(...lignes.map(ligne => {
      const element = document.createElement("li");
      [ligne].flat().forEach((personne, i) => {
        if (i) element.append(" + ");
        element.append(personne.lien ? lienExterne(personne.lien, personne.nom) : personne.nom);
      });
      return element;
    }));
  });

  const liens = [projet.lien || []].flat();
  document.getElementById("liens").hidden = !liens.length;
  document.getElementById("liens-projet").replaceChildren(...liens.map(adresse => {
    const element = document.createElement("li");
    element.append(lienExterne(adresse, new URL(adresse).hostname.replace(/^www\./, "")));
    return element;
  }));

  if (!document.querySelector("#galerie > *")) afficherGalerie(projet);
  afficherNavProjets(index);
  remplirCarte(document.querySelector("#autre-projet .carte-projet"), projets[(index + 1) % projets.length]);
  ajusterImages();
}

function afficherGalerie(projet) {
  const galerie = document.getElementById("galerie");
  const carrousel = document.getElementById("carrousel");
  const images = projet.images.map((fichier, i) => {
    const video = estVideo(fichier);
    const image = document.createElement(video ? "video" : "img");
    attendreImage(image);
    dimensionner(image, miniatures[`${projet.id}/${affiche(fichier)}`]);
    if (video) {
      image.muted = image.loop = image.playsInline = true;
      image.autoplay = !sansAnimation.matches;
      image.controls = sansAnimation.matches;
      image.poster = `figures/${projet.id}/${affiche(fichier)}`;
      image.setAttribute("aria-label", `${projet.titre}, vidéo ${i + 1}`);
    } else {
      image.decoding = "async";
      image.alt = `${projet.titre}, image ${i + 1}`;
    }
    image.src = `figures/${projet.id}/${fichier}`;
    return image;
  });
  galerie.replaceChildren(...images);
  if (!images.length) return;

  let arretsEnCache = null;
  let cadreEnCache = null;
  const oublier = () => {
    arretsEnCache = null;
    cadreEnCache = null;
  };
  const cadre = () => (cadreEnCache ??= galerie.getBoundingClientRect());
  const arrets = () => {
    if (arretsEnCache) return arretsEnCache;
    const course = Math.max(0, galerie.scrollWidth - galerie.clientWidth);
    const { left, width } = galerie.getBoundingClientRect();
    const milieu = left + width / 2;
    const defile = galerie.scrollLeft;
    return (arretsEnCache = images.map(image => {
      const r = image.getBoundingClientRect();
      return Math.max(0, Math.min(course, defile + r.left + r.width / 2 - milieu));
    }));
  };
  const actuelle = () => {
    const defile = galerie.scrollLeft;
    const liste = arrets();
    let meilleure = 0;
    liste.forEach((p, i) => {
      if (Math.abs(p - defile) < Math.abs(liste[meilleure] - defile)) meilleure = i;
    });
    return meilleure;
  };
  const allerA = i => {
    intact = false;
    defilerVers(galerie, "scrollLeft", arrets()[i]);
  };

  const saucisses = images.map((_, i) => {
    const saucisse = document.createElement("button");
    saucisse.type = "button";
    saucisse.tabIndex = -1;
    saucisse.className = "saucisse";
    saucisse.addEventListener("click", () => allerA(i));
    return saucisse;
  });
  const rangee = document.getElementById("saucisses-galerie");
  rangee.replaceChildren(...saucisses);
  rangee.hidden = images.length < 2;
  let allumee = -1;
  const allumer = parImage(() => {
    const i = actuelle();
    if (i === allumee) return;
    saucisses[allumee]?.classList.remove("actuelle");
    saucisses[i].classList.add("actuelle");
    allumee = i;
  });

  const placer = parImage(() => {
    carrousel.style.setProperty("--carrousel-haut", `${carrousel.getBoundingClientRect().top + scrollY}px`);
  });

  let intact = true;
  const ajusterFin = parImage(() => {
    oublier();
    galerie.style.paddingLeft = galerie.style.paddingRight = "";
    if (!ecranCarrousel.matches) return;
    const styles = getComputedStyle(galerie);
    const margeGauche = parseFloat(styles.paddingLeft);
    const margeDroite = parseFloat(styles.paddingRight);
    const largeur = galerie.clientWidth;
    const gauche = Math.max(margeGauche, (largeur - images[0].getBoundingClientRect().width) / 2);
    galerie.style.paddingLeft = `${gauche}px`;
    galerie.style.paddingRight = `${Math.max(margeDroite, (largeur - images.at(-1).getBoundingClientRect().width) / 2)}px`;
    if (intact) galerie.scrollLeft = gauche - margeGauche;
  });

  const sensDuClic = evenement => {
    const { left, width } = cadre();
    return evenement.clientX < left + width / 2 ? -1 : 1;
  };

  let sensAffiche = 0;
  galerie.addEventListener("scroll", allumer, { passive: true });
  addEventListener("scroll", () => { cadreEnCache = null; }, { passive: true });
  galerie.addEventListener("click", evenement => {
    if (ecranCarrousel.matches) allerA((actuelle() + sensDuClic(evenement) + images.length) % images.length);
  });
  galerie.addEventListener("pointermove", evenement => {
    const sens = sensDuClic(evenement);
    if (sens === sensAffiche) return;
    sensAffiche = sens;
    galerie.classList.toggle("vers-gauche", sens < 0);
    galerie.classList.toggle("vers-droite", sens > 0);
  }, { passive: true });
  ["wheel", "touchstart", "keydown"].forEach(type => galerie.addEventListener(type, () => { intact = false; }, { passive: true, once: true }));
  images.forEach(image => image.addEventListener(evenementCharge(image), oublier, { once: true }));
  images[0].addEventListener(evenementCharge(images[0]), ajusterFin);
  images.at(-1).addEventListener(evenementCharge(images.at(-1)), ajusterFin);
  ecranCarrousel.addEventListener("change", ajusterFin);
  addEventListener("resize", () => {
    oublier();
    allumer();
    placer();
    ajusterFin();
  });
  new ResizeObserver(placer).observe(document.getElementById("titre-projet"));
  allumer();
  placer();
  ajusterFin();
}
