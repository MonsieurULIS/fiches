# Ajoute ?v=<numéro> aux fichiers du site pour que les navigateurs prennent toujours la dernière version.
import re, time, pathlib
v = time.strftime("%Y%m%d%H%M")
r = pathlib.Path(__file__).parent
motif = re.compile(r'((?:src|href)="(?:js|css)/[\w-]+\.(?:js|css)|from "\./[\w-]+\.js|import\(\'\./js/[\w-]+\.js)(\?v=\d+)?')
for f in list(r.glob("*.html")) + list(r.glob("js/*.js")):
    t = f.read_text(encoding="utf-8")
    n = motif.sub(lambda m: m.group(1) + "?v=" + v, t)
    if n != t: f.write_text(n, encoding="utf-8")
print("version", v)
