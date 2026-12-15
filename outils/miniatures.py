import os
import shutil
import subprocess
from pathlib import Path

from PIL import Image

HAUTEUR = 320
QUALITE = 80
IMAGES = {".webp", ".jpg", ".jpeg", ".png"}
VIDEOS = {".mp4", ".webm"}

figures = Path(__file__).resolve().parent.parent / "figures"


def trouver_ffmpeg():
    if chemin := shutil.which("ffmpeg"):
        return chemin
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        return None


def est_a_jour(source, miniature):
    return miniature.exists() and miniature.stat().st_mtime == source.stat().st_mtime


def dater_comme(miniature, source):
    date = source.stat().st_mtime
    os.utime(miniature, (date, date))


def reduire_video(video, miniature, ffmpeg):
    subprocess.run([
        ffmpeg, "-v", "error", "-y", "-i", str(video),
        "-vf", f"scale=-2:{HAUTEUR}:flags=lanczos,format=yuv420p",
        "-c:v", "libx264", "-crf", "26", "-preset", "slow", "-an", "-movflags", "+faststart",
        str(miniature),
    ], check=True)


def reduire_image(image, miniature):
    with Image.open(image) as source:
        taille = (round(source.width * HAUTEUR / source.height), HAUTEUR) if source.height > HAUTEUR else source.size
        nombre = getattr(source, "n_frames", 1)
        cadres, durees = [], []
        for i in range(nombre):
            source.seek(i)
            cadre = source.convert("RGBA") if nombre > 1 else source.copy()
            cadres.append(cadre.resize(taille, Image.LANCZOS))
            durees.append(source.info.get("duration", 0))
    if nombre > 1:
        cadres[0].save(miniature, save_all=True, append_images=cadres[1:], duration=durees, loop=0, quality=QUALITE)
    else:
        cadres[0].save(miniature, quality=QUALITE)


def fichiers(dossier, extensions):
    return sorted(p for p in dossier.iterdir() if p.suffix.lower() in extensions)


ffmpeg = trouver_ffmpeg()
dimensions = {}

for dossier in sorted(p for p in figures.iterdir() if p.is_dir()):
    sortie = dossier / "petites"
    sortie.mkdir(exist_ok=True)

    for video in fichiers(dossier, VIDEOS):
        miniature = sortie / video.name
        if est_a_jour(video, miniature):
            continue
        if not ffmpeg:
            print(f"ffmpeg introuvable, pas de miniature animée pour {dossier.name}/{video.name}")
            continue
        reduire_video(video, miniature, ffmpeg)
        dater_comme(miniature, video)

    for image in fichiers(dossier, IMAGES):
        miniature = sortie / image.name
        if not est_a_jour(image, miniature):
            reduire_image(image, miniature)
            dater_comme(miniature, image)
        with Image.open(miniature) as petite:
            dimensions[f"{dossier.name}/{image.name}"] = list(petite.size)

lignes = [f'  "{nom}": [{largeur}, {hauteur}]' for nom, (largeur, hauteur) in dimensions.items()]
(figures / "miniatures.json").write_text("{\n" + ",\n".join(lignes) + "\n}\n", encoding="utf-8")
print(f"{len(dimensions)} miniatures")
