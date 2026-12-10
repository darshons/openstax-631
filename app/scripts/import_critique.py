"""Build the "Critique the AI" item bank from Group 6's Critical Lens page.

Re-run after any `git pull` in repos/g6:  python3 -I scripts/import_critique.py
Reads only; never writes into the repos. Writes:
  web/src/activities/critique/bank.generated.js    items + figure helpers (ES module)
  web/src/activities/critique/bank.generated.d.ts  types for the module
  data/activities.d/critique.json                  which concepts have items

The JavaScript (helpers and item literals, including their figure functions)
is copied as source text between fixed landmarks in the HTML, so nothing is
retyped by hand. This script only reads each item's header (id, title, lo,
fam, prompt) to attach canonical concept ids and a misconception label.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_HTML = ROOT.parent / "repos/g6/web/critical-lens-12-2.html"
OUT_DIR = ROOT / "web/src/activities/critique"
OUT_JS = OUT_DIR / "bank.generated.js"
OUT_DTS = OUT_DIR / "bank.generated.d.ts"
OUT_META = ROOT / "data/activities.d/critique.json"

# Landmarks in the G6 page. The copied block runs from START up to END.
START = "const SRC="
ITEMS_START = "const ITEMS=["
END = "window.CL_BANK="
ITEM_PREFIX = "cl-12-2-"
CANON = ["c%02d" % i for i in range(1, 11)]

# Item id -> (title as a guard against renumbering, canonical concepts, primary first).
# Concept ids are the spine in scripts/import.py:
#  c01 genes/alleles/ploidy  c02 genotype/phenotype/dominance  c03 monohybrid crosses
#  c04 test crosses  c05 pedigrees and carriers  c06 incomplete dominance  c07 codominance
#  c08 multiple alleles (rabbit series, wild type, mutant dominance, haploid parasite)
#  c09 X-linked  c10 lethal alleles
CONCEPTS = {
    1: ("Same look, different genes", ["c02"]),
    2: ("What “dominant” means", ["c02"]),
    3: ("A homologous pair, labeled", ["c01"]),
    4: ("The F1 self-cross", ["c03"]),
    5: ("Three violet seedlings in a row", ["c03"]),
    6: ("Mendel’s F3 check", ["c03"]),
    7: ("Reading a test cross", ["c04"]),
    8: ("Choosing a test-cross partner", ["c04"]),
    9: ("Three round offspring", ["c04"]),
    10: ("An alkaptonuria pedigree", ["c05"]),
    11: ("A pedigree with one label off", ["c05"]),
    12: ("What a carrier passes on", ["c02", "c01"]),
    13: ("Pink snapdragons", ["c06"]),
    14: ("Pink × white", ["c06"]),
    15: ("MN blood groups", ["c07"]),
    16: ("Three ways a heterozygote can look", ["c06", "c07"]),
    17: ("Rabbit coat-color alleles", ["c08"]),
    18: ("The Himalayan rabbit’s dark ears", ["c08"]),
    19: ("Legs where antennae should be", ["c08"]),
    20: ("One allele is enough", ["c08"]),
    21: ("White-eyed mother, red-eyed father", ["c09"]),
    22: ("Carrier female × white-eyed male", ["c09"]),
    23: ("Hemophilia risk for a carrier’s children", ["c09"]),
    24: ("When females are hemizygous", ["c09"]),
    25: ("Curly wings", ["c10"]),
    26: ("Reading the F2 square", ["c03"]),
    27: ("Which yellow plant is a carrier?", ["c03"]),
    28: ("Yellow × green", ["c04"]),
    29: ("Pink × pink", ["c06"]),
    30: ("A father with hemophilia", ["c09"]),
    31: ("A lethal allele that is passed on", ["c10"]),
    32: ("Two alleles per plant", ["c01"]),
    33: ("What a phenotype tells you", ["c02"]),
    34: ("Where the green seeds went", ["c02"]),
    35: ("Violet × white, true-breeding", ["c03"]),
    36: ("Counting alleles in the F2", ["c03", "c02"]),
    37: ("How violet is a heterozygote?", ["c02"]),
    38: ("One box too many?", ["c03"]),
    39: ("Comparing test-cross partners", ["c04"]),
    40: ("Eleven violet, one white", ["c04"]),
    41: ("Yellow × green, square and counts", ["c04"]),
    42: ("Unaffected parents, affected child", ["c05", "c02"]),
    43: ("An affected mother’s family", ["c05"]),
    44: ("A condition that skips the parents", ["c05"]),
    45: ("A test-cross flowchart", ["c04"]),
    46: ("Two siblings with a widow’s peak", ["c02"]),
    47: ("Pink × red", ["c06"]),
    48: ("Drawing the pink heterozygote", ["c06", "c07"]),
    49: ("An MN family pedigree", ["c07", "c05"]),
    50: ("Two MN parents", ["c07"]),
    51: ("A brown × Himalayan litter", ["c08"]),
    52: ("Alleles in a rabbit colony", ["c08"]),
    53: ("Color blindness in one family", ["c09", "c05"]),
    54: ("What a hemophilia carrier shows", ["c09"]),
    55: ("Who survives a lethal cross", ["c10"]),
    56: ("Charting pink × pink", ["c06"]),
    57: ("MN × MN, cell by cell", ["c07"]),
    58: ("Mating a brown rabbit with an albino", ["c08", "c04"]),
    59: ("Tracing X chromosomes to the offspring", ["c09"]),
    60: ("Carriers among the survivors", ["c10"]),
    61: ("“Expressed” and “latent” factors", ["c02"]),
    62: ("What the letters stand for", ["c02"]),
    63: ("Families from Table 12.4", ["c02"]),
    64: ("Eight plants versus four hundred", ["c03"]),
    65: ("What a heterozygote’s gametes carry", ["c01", "c03"]),
    66: ("Reciprocal crosses, two genes", ["c09", "c03"]),
    67: ("Mendel’s reciprocal result, extended", ["c09", "c03"]),
    68: ("Which allele is wild type?", ["c08"]),
    69: ("Two routes to a dominant phenotype", ["c08"]),
    70: ("Cold hutch, darker kits?", ["c08"]),
    71: ("A color-blind daughter", ["c09", "c05"]),
    72: ("The next child in an alkaptonuria family", ["c05", "c03"]),
    73: ("Two seeds from a test cross", ["c04"]),
    74: ("Uniform is not true-breeding", ["c02", "c03"]),
    75: ("Symptom-free at thirty", ["c10", "c02"]),
    76: ("Why lethal alleles persist", ["c10"]),
    77: ("How resistance spreads in the malaria parasite", ["c08"]),
    78: ("Where a son’s X comes from", ["c09"]),
}

# Fallback for items not in the table (new items after a pull, or a title that
# changed). First matching rule wins; matched against "fam | title | prompt".
RULES = [
    (r"lethal|huntington|curly", ["c10"]),
    (r"x-linked|sex-linked|hemizyg|hemophilia|color.?blind|white-eyed|red-eyed|reciprocal", ["c09"]),
    (r"rabbit|himalayan|chinchilla|albino|wild.?type|antennapedia|multiple alleles|plasmodium|malaria|haploid", ["c08"]),
    (r"codominan|\bmn\b|blood (type|group)", ["c07"]),
    (r"incomplete dominance|snapdragon|pink|blending", ["c06"]),
    (r"pedigree|carrier|alkaptonuria|cystic fibrosis", ["c05"]),
    (r"test.?cross", ["c04"]),
    (r"punnett|self-cross|\bf2\b|\bf3\b|ratio|3 ?: ?1|monohybrid", ["c03"]),
    (r"homolog|locus|ploid|gamete", ["c01"]),
    (r"genotype|phenotype|dominan|recessive|heterozyg|homozyg", ["c02"]),
]
LO_DEFAULT = {1: ["c02"], 2: ["c03"], 3: ["c04"]}  # LO4 spans c06..c10: no safe default

JS_STR = r"'((?:[^'\\\n]|\\.)*)'"
HEAD = re.compile(
    r"^/\*[^\n]*?\*/\s*\{id:(\d+),title:" + JS_STR + r",lo:(\d+),fmt:" + JS_STR
    + r",diff:(\d+),verdict:'(accurate|flawed)',fam:" + JS_STR + r",",
    re.M,
)
PROMPT = re.compile(r"^prompt:(?:" + JS_STR + r"|`((?:[^`\\]|\\.)*)`)", re.M)


def die(msg):
    sys.exit("import_critique: " + msg)


def unescape(s):
    return re.sub(r"\\(.)", r"\1", s)


def misconception_label(fam):
    """'Family · Sub-type' -> 'Family: sub-type'; '≠' spelled out; tidy spaces."""
    s = re.sub(r"\s+", " ", fam).strip()
    s = s.replace("≠", "is not")
    if "·" in s:
        family, sub = [p.strip() for p in s.split("·", 1)]
        s = f"{family}: {sub[:1].lower()}{sub[1:]}"
    return re.sub(r"\s+", " ", s)


def map_concepts(item):
    """Returns (concepts, how) where how is 'table', 'rule' or 'unmapped'."""
    entry = CONCEPTS.get(item["id"])
    if entry and entry[0] == item["title"]:
        return entry[1], "table"
    hay = " | ".join([item["fam"], item["title"], item["prompt"]]).lower()
    for pattern, concepts in RULES:
        if re.search(pattern, hay):
            return concepts, "rule"
    if item["lo"] in LO_DEFAULT:
        return LO_DEFAULT[item["lo"]], "rule"
    return [], "unmapped"


def main():
    if not SRC_HTML.exists():
        die(f"source not found: {SRC_HTML}")
    html = SRC_HTML.read_text(encoding="utf-8")

    # --- copy the JS block between landmarks ---
    for mark in (START, ITEMS_START, END):
        if html.count(mark) != 1:
            die(f"landmark {mark!r} occurs {html.count(mark)} times, expected exactly 1; the G6 page layout changed")
    a, m, b = html.index(START), html.index(ITEMS_START), html.index(END)
    if not a < m < b:
        die("landmarks are out of order; the G6 page layout changed")
    block = html[a:b].rstrip()
    if not block.endswith("];"):
        die("the ITEMS array does not end right before 'window.CL_BANK='; the G6 page layout changed")
    helpers_src, items_src = html[a:m], html[m:b]
    for forbidden in ("document.", "window.", "localStorage", "</script"):
        if forbidden in block:
            die(f"copied block unexpectedly contains {forbidden!r}; it would not be a self-contained module")

    # top-level names declared before ITEMS (SRC, SECTION, LO, g, gs, T, HIT, SVG, F, pea, ...)
    names = re.findall(r"^(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=", helpers_src, re.M)
    names += re.findall(r"^function\s+([A-Za-z_$][\w$]*)\s*\(", helpers_src, re.M)
    for need in ("SRC", "SECTION", "LO", "g", "gs", "T", "HIT", "SVG", "F"):
        if need not in names:
            die(f"helper {need!r} not found before the item bank")

    # --- light-theme figure palette: the first :root{...} block of the page's CSS ---
    root = re.search(r":root\s*\{(.*?)\}", html, re.S)
    if not root:
        die("no :root{...} CSS block found for the figure palette")
    fig_vars = {k: v.strip() for k, v in re.findall(r"(--[a-z0-9-]+)\s*:\s*([^;]+);", root.group(1)) if not k.startswith("--f-")}
    for need in ("--surface", "--ink", "--stroke", "--mark", "--flag"):
        if need not in fig_vars:
            die(f"figure palette is missing {need}")
    used = set(re.findall(r"var\(--([a-z0-9-]+)\)", block)) | set(re.findall(r"\bF\('([a-z0-9-]+)'\)", block))
    missing = sorted(v for v in used if "--" + v not in fig_vars)
    if missing:
        die(f"figures use colours not defined in the page's light palette: {missing}")

    # --- item headers ---
    heads = list(HEAD.finditer(items_src))
    n_literals = len(re.findall(r"\{id:\d+,title:", items_src))
    if not heads or len(heads) != n_literals:
        die(f"parsed {len(heads)} item headers but the bank has {n_literals} '{{id:N,title:' literals; header format changed")
    items = []
    for i, h in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else len(items_src)
        p = PROMPT.search(items_src, h.end(), end)
        if not p:
            die(f"item {h.group(1)} has no prompt line")
        items.append({
            "id": int(h.group(1)), "title": unescape(h.group(2)), "lo": int(h.group(3)),
            "fmt": unescape(h.group(4)), "diff": int(h.group(5)), "verdict": h.group(6),
            "fam": unescape(h.group(7)), "prompt": unescape(p.group(1) if p.group(1) is not None else p.group(2)),
        })
    ids = [it["id"] for it in items]
    if len(set(ids)) != len(ids):
        die("duplicate item ids in the bank")

    meta, counts, by_rule, unmapped = {}, {c: 0 for c in CANON}, [], []
    for it in items:
        concepts, how = map_concepts(it)
        if how == "rule":
            by_rule.append(it)
        if how == "unmapped":
            unmapped.append(it)
        assert all(c in CANON for c in concepts) and len(concepts) <= 2
        for c in concepts:
            counts[c] += 1
        meta[it["id"]] = {"key": f"{ITEM_PREFIX}{it['id']}", "concepts": concepts, "misconception": misconception_label(it["fam"])}

    # --- write the module ---
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    banner = (
        "// GENERATED by scripts/import_critique.py from repos/g6/web/critical-lens-12-2.html. Do not edit.\n"
        "// Item bank and figure helpers: Group 6, \"Critical Lens\" (OpenStax Biology 2e section 12.2).\n"
        "/* eslint-disable */\n"
    )
    tail = (
        "\n\n/* ---------- added by the importer ---------- */\n"
        "// key = stable item id for the learner model; concepts = canonical ids; misconception = cleaned fam label.\n"
        f"const META={json.dumps(meta, ensure_ascii=False, separators=(',', ':'))};\n"
        "for(const it of ITEMS){const m=META[it.id]||{};it.key=m.key||'" + ITEM_PREFIX + "'+it.id;it.concepts=m.concepts||[];it.misconception=m.misconception||it.fam;}\n"
        "// Light-theme colours the figures were drawn for (the figure sits on a white panel in both themes).\n"
        f"const FIG_VARS={json.dumps(fig_vars, ensure_ascii=False, indent=1)};\n"
        f"export {{ ITEMS, FIG_VARS, {', '.join(names)} }};\n"
    )
    OUT_JS.write_text(banner + block + tail, encoding="utf-8")

    helper_fns = [n for n in names if n not in ("SRC", "SECTION", "LO", "LOshort")]
    dts = (
        "// GENERATED by scripts/import_critique.py. Do not edit.\n"
        "export interface CritiqueItem {\n"
        "  id: number;\n  key: string;\n  title: string;\n  lo: number;\n  fmt: string;\n  diff: number;\n"
        "  verdict: \"accurate\" | \"flawed\";\n  fam: string;\n  misconception: string;\n  concepts: string[];\n"
        "  prompt: string;\n  fig?: () => string;\n  figHTML?: () => string;\n  cap?: () => string;\n"
        "  claims: [string, string][];\n  parts?: Record<string, string>;\n  errors: string[];\n"
        "  fb: { summary: string; correct?: string; evidence: string; principle: string; keys: string[]; transfer: { q: string; a: string } };\n"
        "  related?: number[];\n}\n"
        "export const ITEMS: CritiqueItem[];\n"
        "export const FIG_VARS: Record<string, string>;\n"
        "export const SRC: string;\nexport const SECTION: string;\n"
        "export const LO: Record<number, string>;\n"
        + ("export const LOshort: Record<number, string>;\n" if "LOshort" in names else "")
        + "".join(f"export const {n}: (...args: any[]) => string;\n" for n in helper_fns)
    )
    OUT_DTS.write_text(dts, encoding="utf-8")

    OUT_META.parent.mkdir(parents=True, exist_ok=True)
    present = [c for c in CANON if counts[c]]
    OUT_META.write_text(json.dumps({
        "concepts": present, "counts": {c: counts[c] for c in present},
        "source": "g6",
    }, indent=1) + "\n", encoding="utf-8")

    # --- report ---
    print(f"critique: {len(items)} items ({sum(i['verdict'] == 'flawed' for i in items)} flawed, "
          f"{sum(i['verdict'] == 'accurate' for i in items)} accurate), {len(names)} helpers, {len(fig_vars)} figure colours")
    print("per concept: " + ", ".join(f"{c}={counts[c]}" for c in CANON))
    for c in CANON:
        if not counts[c]:
            print(f"WARNING: no items for {c}")
    for it in by_rule:
        print(f"NOTE: item {it['id']} “{it['title']}” is not in the CONCEPTS table (or its title changed); "
              f"mapped by keyword rule to {meta[it['id']]['concepts']}. Add it to the table.")
    for it in unmapped:
        print(f"UNMAPPED: item {it['id']} “{it['title']}” (LO{it['lo']}, fam: {it['fam']}); it will not appear under any concept.")
    stale = sorted(set(CONCEPTS) - set(ids))
    if stale:
        print(f"NOTE: CONCEPTS table has ids no longer in the bank: {stale}")
    print(f"wrote {OUT_JS.relative_to(ROOT)}, {OUT_DTS.relative_to(ROOT)}, {OUT_META.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
