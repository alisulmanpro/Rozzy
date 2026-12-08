import csv, hashlib, pathlib, re, time, joblib, numpy as np
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import SGDClassifier, LogisticRegression
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.pipeline import make_pipeline
from .vocab import *
from .vocab import _groups
from .products import PRODUCTS, PA_EXTRA

def _exact_spellings():
    """spelling -> product id, only for spellings that belong to ONE product."""
    seen = {}
    for table in (PRODUCTS, PA_EXTRA):
        for pid, spellings in table.items():
            for sp in spellings:
                seen.setdefault(sp.lower(), set()).add(pid)
    return {sp: next(iter(ids)) for sp, ids in seen.items() if len(ids) == 1}

# A name the shopkeeper says exactly as it is in catalogue/products.json is certain. Only words that are NOT in the
# list go through the classifier below, which is where "tarbooz" -> "tamatar 0.83" needs the "ask" flag.
EXACT_SPELLING = _exact_spellings()
# every catalogue spelling (also the ones two products share): used to cut "ata chawal cheeni" into three items
ALL_SPELLINGS = frozenset(sp.lower() for table in (PRODUCTS, PA_EXTRA) for sps in table.values() for sp in sps)

NUMW = set(SMALL) | set(TENS) | set(FRAC) | {"sau", "hazaar"}
CURW = {"rupee", "rupe", "rupay", "rs", "rupaye", "rupey", "rupai"}

def load_rows(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig")))
    for r in rows:
        r["gold"] = [dict(zip(["product","qty","unit","price","price_type","price_per"], [None if x.strip()=="-" else x.strip() for x in c.split("|")])) for c in r["items"].split(" ; ")]
    return rows

def feats(toks, i):
    w = toks[i]
    f = {"w=" + w: 1, "p2=" + w[:2]: 1, "p3=" + w[:3]: 1, "s2=" + w[-2:]: 1, "s3=" + w[-3:]: 1,
         "dig": int(bool(re.fullmatch(r"\d+(\.\d+)?", w))), "numw": int(w in NUMW), "unitw": int(w in UNIT_LEX),
         "curw": int(w in CURW), "frac": int(w in FRAC), "len": min(len(w), 8), "comma": int(w == ",")}
    for d in (-3, -2, -1, 1, 2, 3):
        j = i + d
        v = toks[j] if 0 <= j < len(toks) else "<pad>"
        f[f"w{d}={v}"] = 1
        if abs(d) <= 2:
            f[f"d{d}"] = int(bool(re.fullmatch(r"\d+(\.\d+)?", v))); f[f"n{d}"] = int(v in NUMW)
            f[f"u{d}"] = int(v in UNIT_LEX); f[f"c{d}"] = int(v in CURW)
    f["bi-1=" + (toks[i-1] if i else "<s>") + "|" + w] = 1
    return f

def seg_products(toks, tags):
    """Product words of each item, cut the same way predict() cuts items (CONJ, then a repeated slot)."""
    out = []
    for grp in _groups(toks, tags, frozenset()):
        p = " ".join(toks[i] for i in grp if tags[i] in ("PROD_B", "PROD_I"))
        if p: out.append(p)
    return out

def train(rows, tag_rows=12000):
    t0 = time.time()
    X, y = [], []
    for r in rows[:tag_rows]:
        toks = tokenize(r["text"]); tags = r["tags"].split()
        assert len(toks) == len(tags), r["id"]
        for i in range(len(toks)): X.append(feats(toks, i)); y.append(tags[i])
    vec = DictVectorizer(dtype=np.float32); Xm = vec.fit_transform(X).tocsr(); Xm.indices = Xm.indices.astype(np.int32); Xm.indptr = Xm.indptr.astype(np.int32)
    tagger = SGDClassifier(loss="log_loss", alpha=1e-6, max_iter=15, tol=None, random_state=0, n_jobs=-1).fit(Xm, y)
    print("tagger trained", Xm.shape, round(time.time() - t0), "s")
    surf, lab = {}, []
    for r in rows:
        toks = tokenize(r["text"]); tags = r["tags"].split()
        ps = seg_products(toks, tags)
        if len(ps) == len(r["gold"]):
            for s, g in zip(ps, r["gold"]): surf[s] = g["product"]
    names = list(surf)
    prod = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4)), LogisticRegression(C=30, max_iter=300)).fit(names, [surf[n] for n in names])
    lang = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), max_features=60000), LogisticRegression(C=5, max_iter=200)).fit([r["text"] for r in rows[:20000]], [r["language"] for r in rows[:20000]])
    return {"vec": vec, "tagger": tagger, "prod": prod, "lang": lang, "thr": 0.5}

def predict(m, text):
    toks = tokenize(text)
    tags = list(m["tagger"].predict(m["vec"].transform([feats(toks, i) for i in range(len(toks))]))) if toks else []
    def pf(s):
        if s in EXACT_SPELLING: return EXACT_SPELLING[s], 1.0
        pr = m["prod"].predict_proba([s])[0]; k = pr.argmax()
        return (str(m["prod"].classes_[k]), pr[k]) if pr[k] >= m["thr"] else ("unknown", pr[k])
    items = [add_calculations(i) for i in assemble(toks, tags, pf, ALL_SPELLINGS)]
    lp = m["lang"].predict_proba([text])[0]; k = lp.argmax()
    return {"text": text, "language_guess": str(m["lang"].classes_[k]), "language_confidence": round(float(lp[k]), 3),
            "items": items, "needs_review": (not items) or any(i["needs_review"] for i in items)}

F = ["product", "qty", "unit", "price", "price_type", "price_per"]
def same(a, b, f):
    if f == "qty" or f == "price":
        if a is None or b is None: return a is None and b is None
        return abs(float(a) - float(b)) < 1e-9
    return a == b

def evaluate(m, rows, show=0, quiet=False):
    """Prints and returns a report: full sentences right, items right, per field, per language.

    report["wrong"] holds up to `show` sentences the model got wrong."""
    n_s = ok_s = n_i = ok_i = n_cnt = 0; fld = {f: [0, 0] for f in F}; bylang = {}; wrong = []
    for r in rows:
        out = predict(m, r["text"])["items"]; g = r["gold"]
        sent_ok = len(out) == len(g); n_cnt += sent_ok
        for k, gi in enumerate(g):
            n_i += 1; pi = out[k] if k < len(out) else None
            good = pi is not None
            for f in F:
                fld[f][1] += 1
                if pi is not None and same(pi[f], None if gi[f] is None else gi[f], f): fld[f][0] += 1
                else: good = False
            ok_i += good; sent_ok = sent_ok and good
        n_s += 1; ok_s += sent_ok
        b = bylang.setdefault(r["language"], [0, 0]); b[0] += sent_ok; b[1] += 1
        if not sent_ok and len(wrong) < show: wrong.append({"text": r["text"], "gold": r["items"], "got": out})
    rep = {"sentences": n_s, "items": n_i,
           "sentence_exact": round(ok_s / n_s, 4) if n_s else None,
           "item_exact": round(ok_i / n_i, 4) if n_i else None,
           "item_count_right": round(n_cnt / n_s, 4) if n_s else None,
           "per_field": {f: round(a / b, 4) if b else None for f, (a, b) in fld.items()},
           "per_language": {k: round(a / b, 4) for k, (a, b) in bylang.items()},
           "wrong": wrong}
    if not quiet:
        print(f"sentences exact: {rep['sentence_exact']} ({ok_s}/{n_s})  items exact: {rep['item_exact']} ({ok_i}/{n_i})")
        print("per field:", rep["per_field"])
        print("per language:", rep["per_language"])
    return rep

MODEL_VERSION = "v3"
MODEL_NAME = f"rozzy_nlu_{MODEL_VERSION}.joblib"


class ModelChecksumError(RuntimeError):
    pass


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def checksum_path(path):
    path = pathlib.Path(path)
    return path.with_name(path.name + ".sha256")


def save_model(m, path):
    """Saves the model and writes <name>.sha256 next to it ("<hash>  <name>", the sha256sum format)."""
    path = pathlib.Path(path)
    joblib.dump(m, path)
    checksum_path(path).write_text(f"{sha256_of(path)}  {path.name}\n", encoding="utf-8")
    return sha256_of(path)


def load_model(path, verify=True):
    """Loads a model saved by save_model(). Needs the same scikit-learn version it was trained with.

    With verify=True the file must match its .sha256 file, so a half-copied or swapped model never loads
    (joblib runs code from the file, so never load one you did not make)."""
    path = pathlib.Path(path)
    if verify:
        cp = checksum_path(path)
        if not cp.exists():
            raise ModelChecksumError(f"{cp.name} is missing. Save models with save_model().")
        want = cp.read_text(encoding="utf-8").split()[0]
        got = sha256_of(path)
        if got != want:
            raise ModelChecksumError(f"{path.name}: sha256 is {got}, {cp.name} says {want}")
    return joblib.load(path)
