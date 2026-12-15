import json
import re
import sys
from pathlib import Path

FINE = " "
ESPACES = "   "
racine = Path(__file__).resolve().parent.parent
verification = "--verifier" in sys.argv

avant_ponctuation = re.compile(rf"(?<=[^\s{ESPACES}«:;?!])[{ESPACES}]?(?=[:;?!](?:[\s{ESPACES}<.,?!»)]|$))")
avant_guillemet_fermant = re.compile(rf"(?<=[^\s{ESPACES}«])[{ESPACES}]?(?=»)")
apres_guillemet_ouvrant = re.compile(rf"«[{ESPACES}]?(?=\S)")


def espacer(texte):
    texte = avant_ponctuation.sub(FINE, texte)
    texte = avant_guillemet_fermant.sub(FINE, texte)
    return apres_guillemet_ouvrant.sub("«" + FINE, texte)


def espacer_html(source):
    entites = []

    def proteger(entite):
        entites.append(entite.group())
        return f"{len(entites) - 1}"

    def espacer_morceau(morceau):
        if morceau.startswith("<"):
            return morceau
        morceau = morceau.replace("&#8239;", FINE).replace("&nbsp;", " ")
        morceau = re.sub(r"&#?\w+;", proteger, morceau)
        morceau = espacer(morceau)
        morceau = re.sub("(\\d+)", lambda m: entites[int(m.group(1))], morceau)
        return morceau.replace(FINE, "&#8239;").replace(" ", "&nbsp;")

    tete, corps = source.split("<body>", 1)
    return tete + "<body>" + "".join(espacer_morceau(m) for m in re.split(r"(<[^>]+>)", corps))


def textes_francais(valeur, cle=None):
    if cle in {"en", "id", "lien", "images"}:
        return
    if isinstance(valeur, str):
        yield valeur
    elif isinstance(valeur, list):
        for element in valeur:
            yield from textes_francais(element)
    elif isinstance(valeur, dict):
        for sous_cle, element in valeur.items():
            yield from textes_francais(element, sous_cle)


def espacer_json(source):
    for texte in set(textes_francais(json.loads(source))):
        corrige = espacer(texte)
        if corrige != texte:
            source = source.replace(json.dumps(texte, ensure_ascii=False), json.dumps(corrige, ensure_ascii=False))
    return source


def traiter(fichier, transformer):
    source = fichier.read_text(encoding="utf-8")
    resultat = transformer(source)
    if resultat == source:
        return
    nombre = resultat.count(FINE) + resultat.count("&#8239;") - source.count(FINE) - source.count("&#8239;")
    print(f"{fichier.name} : {nombre} espace(s) fine(s) {'à ajouter' if verification else 'ajoutée(s)'}")
    if not verification:
        fichier.write_text(resultat, encoding="utf-8")


for page in sorted(racine.glob("*.html")):
    traiter(page, espacer_html)
traiter(racine / "projets.json", espacer_json)
