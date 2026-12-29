"""Puts the admin panel, web/admin, beside the site. Runs by itself or as part of build.py: python pipeline/admin.py"""
import pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent

def site():
    out = ROOT / "site" / "admin"; out.mkdir(exist_ok=True)
    for f in (ROOT / "web" / "admin").iterdir(): shutil.copyfile(f, out / f.name)

if __name__ == "__main__": site(); print("site/admin is ready")
