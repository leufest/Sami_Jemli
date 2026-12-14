import json
import os
import shutil
import subprocess
from pathlib import Path

from PIL import Image

HAUTEUR = 320
QUALITE = 80
FORMATS = {".webp", ".jpg", ".jpeg", ".png"}
VIDEOS = {".mp4", ".webm"}

figures = Path(__file__).resolve().parent.parent / "figures"
dimensions = {}


def trouver_ffmpeg():
    if chemin := shutil.which("ffmpeg"):
        return chemin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


ffmpeg = trouver_ffmpeg()

for dossier in sorted(p for p in figures.iterdir() if p.is_dir()):
    sortie = dossier / "petites"
    for video in sorted(p for p in dossier.iterdir() if p.suffix.lower() in VIDEOS):
        miniature = sortie / video.name
        date = video.stat().st_mtime
        if miniature.exists() and miniature.stat().st_mtime == date:
            continue
        if not ffmpeg:
            print(f"ffmpeg introuvable, pas de miniature animée pour {dossier.name}/{video.name}")
            continue
        sortie.mkdir(exist_ok=True)
        # -2 garde une largeur paire, exigée par l'encodage H.264.
        subprocess.run([
            ffmpeg, "-v", "error", "-y", "-i", str(video),
            "-vf", f"scale=-2:{HAUTEUR}:flags=lanczos,format=yuv420p",
            "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-an", "-movflags", "+faststart",
            str(miniature),
        ], check=True)
        os.utime(miniature, (date, date))
    for image in sorted(p for p in dossier.iterdir() if p.suffix.lower() in FORMATS):
        miniature = sortie / image.name
        date = image.stat().st_mtime
        if not miniature.exists() or miniature.stat().st_mtime != date:
            sortie.mkdir(exist_ok=True)
            with Image.open(image) as source:
                taille = (round(source.width * HAUTEUR / source.height), HAUTEUR) if source.height > HAUTEUR else source.size
                # Une image animée garde toutes ses images et leurs durées.
                images, durees = [], []
                nombre = getattr(source, "n_frames", 1)
                for i in range(nombre):
                    source.seek(i)
                    cadre = source.convert("RGBA") if nombre > 1 else source.copy()
                    images.append(cadre.resize(taille, Image.LANCZOS))
                    durees.append(source.info.get("duration", 0))
            if len(images) > 1:
                images[0].save(miniature, save_all=True, append_images=images[1:], duration=durees, loop=0, quality=QUALITE)
            else:
                images[0].save(miniature, quality=QUALITE)
            os.utime(miniature, (date, date))
        with Image.open(miniature) as petite:
            dimensions[f"{dossier.name}/{image.name}"] = list(petite.size)

lignes = [f'  "{nom}": [{largeur}, {hauteur}]' for nom, (largeur, hauteur) in dimensions.items()]
(figures / "miniatures.json").write_text("{\n" + ",\n".join(lignes) + "\n}\n", encoding="utf-8")
print(f"{len(dimensions)} miniatures")
