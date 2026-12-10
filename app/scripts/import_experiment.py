"""Bring Group 3's "Hypothesis Bench" into the app as the Experiment activity.

Re-run after any `git pull` in repos/g3:  python3 -I scripts/import_experiment.py
Reads repos/g3/hypothesis-bench.html (never writes there) and writes
  data/embed/g3/index.html        the page with the small patches below
  data/activities.d/experiment.json   which concept each 12.2 plot feeds

Every patch names an anchor that must occur exactly once in the source. If the
group changes that line, the importer stops with the patch name so it can be
fixed here instead of shipping a half-patched page.
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT.parent / "repos" / "g3" / "hypothesis-bench.html"
OUT = ROOT / "data" / "embed" / "g3" / "index.html"
META = ROOT / "data" / "activities.d" / "experiment.json"

# The two plots on Biology 2e section 12.2, keyed by the ?plot= name.
# Concepts are the canonical ids from scripts/import.py.
#   testcross: pick a partner, predict, grow seeds, commit to RR / Rr / can't tell yet  -> c04
#   inside:    two copies per cell and one per gamete (c01), genotype -> phenotype and
#              RR vs Rr look alike (c02), Punnett square for Rr x Rr and 40 seeds (c03)
# "events" maps a graded log event of that plot to the concept it is evidence for.
PLOTS = {
    "testcross": {
        "title": "Test cross: RR or Rr?",
        "blurb": "Your plant has round peas. Choose a cross, predict, grow seeds and commit to a verdict.",
        "concepts": ["c04"],
        "events": {"verdict": ["c04"], "prediction": ["c04"]},
    },
    "inside": {
        "title": "Inside the pea",
        "blurb": "Look inside a pea plant: two gene copies, one per pollen grain or egg, and the Punnett square.",
        "concepts": ["c01", "c02", "c03"],
        "events": {"build": ["c02"], "xray": ["c02"], "pollen": ["c01"], "grid": ["c03"], "share": ["c03"]},
    },
}
# Hypothesis Bench also has plots outside section 12.2. They are not mapped and not reachable with ?plot=.
OUT_OF_SCOPE = {
    "toaster": "Broken toaster (Biology 2e 1.1)",
    "enzyme": "Enzyme lab (6.5)",
    "linkage": "Linked genes (13.1 / 12.3)",
    "dna": "DNA copying (14.3)",
    "intro": "Find the hidden pea (no-biology intro round)",
}

MARK = "/* [merged-app patch: %s] */"


def once(html, name, anchor):
    n = html.count(anchor)
    if n != 1:
        sys.exit(f"import_experiment: patch '{name}' expected its anchor exactly once, found {n}:\n  {anchor[:160]!r}")


def after(html, name, anchor, code):
    once(html, name, anchor)
    return html.replace(anchor, anchor + "\n  " + MARK % name + "\n" + code)


def before(html, name, anchor, code):
    once(html, name, anchor)
    return html.replace(anchor, "  " + MARK % name + "\n" + code + "\n" + anchor)


def swap(html, name, anchor, code):
    once(html, name, anchor)
    return html.replace(anchor, code)


def patch(html):
    names = "|".join(PLOTS)

    # b1. ?plot=<name>: read the switch first, hide the title and the ways back to the farm.
    html = after(html, "plot-switch",
        "(function(){\n  'use strict';\n  var $ = function(id){ return document.getElementById(id); };",
        "  var HB_PLOT = (function(){ var m = /[?&]plot=(" + names + r")(?:&|$)/.exec(location.search); return m ? m[1] : null; })();" + "\n"
        "  function hbPost(event, data){   // tell the page that embeds this one; same origin only\n"
        "    try { if (window.parent !== window) window.parent.postMessage({source: 'hypothesis-bench', event: event, data: data}, location.origin); } catch (err){}\n"
        "  }\n"
        "  if (HB_PLOT){\n"
        "    document.documentElement.classList.add('hb-plot');\n"
        "    var hbCss = document.createElement('style');\n"
        "    hbCss.textContent = 'html.hb-plot #title, html.hb-plot #hudHome, html.hb-plot #hudSave, html.hb-plot #meetBack, html.hb-plot #in1 .corner-back{display:none !important}';\n"
        "    document.head.appendChild(hbCss);\n"
        "  }")

    # a. every answer, screen change and reward also goes to the embedding page.
    html = after(html, "log-postmessage", "    LOG.push(e);",
        "    hbPost(event, e);")

    # b2. in plot mode there is no farm: "back to the farm" reports plot-done and starts the same plot again.
    html = swap(html, "plot-done",
        "  function toFarm(){ go('farm', FARM.ok ? $('plotBtn') : $('plotBtnFlat')); }",
        "  " + MARK % "plot-done" + "\n"
        "  function toFarm(){\n"
        "    if (HB_PLOT){\n"
        "      if (busy) return;   // a screen change is already under way (go() would ignore this call too)\n"
        "      hbPost('plot-done', {plot: HB_PLOT, session: SESSION, finished: current === 'reveal' || current === 'in8'});\n"
        "      if (HB_PLOT === 'inside') playInside(); else playPlot();\n"
        "      return;\n"
        "    }\n"
        "    go('farm', FARM.ok ? $('plotBtn') : $('plotBtnFlat'));\n"
        "  }")

    # b3. the buttons that used to say "Back to farm" offer a replay instead.
    html = swap(html, "replay-label",
        "$('againBtn').textContent = tcRewardPending ? 'Collect your reward' : 'Back to farm';",
        "$('againBtn').textContent = tcRewardPending ? 'Collect your reward' : HB_PLOT ? 'Play again' : 'Back to farm'; " + MARK % "replay-label")

    # b4. open the plot straight away (no title, no intro round, no farm), the way the farm's own buttons do.
    html = before(html, "plot-start",
        "  // ?farm (demo/test switch): skip the introductory round and start on the farm with the reward already given",
        "  if (HB_PLOT){\n"
        "    wallet.welcomed = true; showSun(wallet.sun);\n"
        "    $('in8Done').textContent = 'Play again';\n"
        "    if (HB_PLOT === 'inside') playInside(); else playPlot();\n"
        "  }")

    # c. the credit link went through an email-security redirect; point it at openstax.org directly.
    wrapped = re.findall(r'https://urldefense\.com/v3/__(https://openstax\.org/[^"]*?)__;[^"]*', html)
    if len(wrapped) != 1 or html.count("urldefense") != 1:
        sys.exit(f"import_experiment: patch 'credit-link' expected one urldefense link, found {html.count('urldefense')}")
    html = re.sub(r'https://urldefense\.com/v3/__(https://openstax\.org/[^"]*?)__;[^"]*', lambda m: m.group(1), html)
    return html


def main():
    src = SRC.read_text(encoding="utf-8")
    out = patch(src)
    assert "urldefense" not in out
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(out, encoding="utf-8")

    concepts = sorted({c for p in PLOTS.values() for c in p["concepts"]})
    META.parent.mkdir(parents=True, exist_ok=True)
    META.write_text(json.dumps({
        "concepts": concepts,
        "plots": PLOTS,
        "source": "g3",
        "embed": "embed/g3/index.html",
        "notMapped": OUT_OF_SCOPE,
    }, indent=1) + "\n", encoding="utf-8")
    print(f"experiment: {OUT.relative_to(ROOT)} ({len(out):,} bytes, {out.count('[merged-app patch:')} marked patches + credit link), "
          f"{len(PLOTS)} plots on concepts {', '.join(concepts)}")


if __name__ == "__main__":
    main()
