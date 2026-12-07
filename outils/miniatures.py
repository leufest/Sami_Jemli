import json
import os
from pathlib import Path

from PIL import Image

HAUTEUR = 320
QUALITE = 80
FORMATS = {".webp", ".jpg", ".jpeg", ".png"}

figures = Path(__file__).resolve().parent.parent / "figures"
dimensions = {}

for dossier in sorted(p for p in figures.iterdir() if p.is_dir()):
    sortie = dossier / "petites"
    for image in sorted(p for p in dossier.iterdir() if p.suffix.lower() in FORMATS):
        miniature = sortie / image.name
        date = image.stat().st_mtime
        if not miniature.exists() or miniature.stat().st_mtime != date:
            sortie.mkdir(exist_ok=True)
            with Image.open(image) as source:
                petite = source.copy()
            if petite.height > HAUTEUR:
                petite = petite.resize((round(petite.width * HAUTEUR / petite.height), HAUTEUR), Image.LANCZOS)
            petite.save(miniature, quality=QUALITE)
            os.utime(miniature, (date, date))
        with Image.open(miniature) as petite:
            dimensions[f"{dossier.name}/{image.name}"] = list(petite.size)

lignes = [f'  "{nom}": [{largeur}, {hauteur}]' for nom, (largeur, hauteur) in dimensions.items()]
(figures / "miniatures.json").write_text("{\n" + ",\n".join(lignes) + "\n}\n", encoding="utf-8")
print(f"{len(dimensions)} miniatures")
