"""Build app/data/*.json from the group repos in ~/elec631/repos.

Re-run after any `git pull` in a group repo:  python3 -I scripts/import.py
Reads only; never writes into the repos.
"""
import csv
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPOS = ROOT.parent / "repos"
OUT = ROOT / "data"
G2 = REPOS / "g2/src/features/adaptivepath/data/biology-12-2"
G1 = REPOS / "g1/packs/concepts/bio2e-12-2-hex-settlers.concepts.json"
TF = REPOS / "g6-rasch/openstax_biology_ch12_2_true_false_100.csv"

# One concept list for Biology 2e section 12.2. Group 2's ten concepts are the
# spine; Group 1's twelve concepts and the four textbook learning objectives
# (used by Groups 1 and 6) are mapped onto it.
LO = {
    1: "Explain the relationship between genotypes and phenotypes in dominant and recessive gene systems",
    2: "Develop a Punnett square to calculate the expected proportions of genotypes and phenotypes in a monohybrid cross",
    3: "Explain the purpose and methods of a test cross",
    4: "Identify non-Mendelian inheritance patterns such as incomplete dominance, codominance, recessive lethals, multiple alleles, and sex linkage",
}
SPINE = [
    # id, slug, short name, LO, Group 1 concept ids
    ("c01", "genes-alleles", "Genes, alleles and ploidy", 1, []),
    ("c02", "genotype-phenotype", "Genotype, phenotype and dominance", 1, ["genotype-phenotype"]),
    ("c03", "monohybrid-cross", "Monohybrid crosses and Punnett squares", 2, ["monohybrid-cross"]),
    ("c04", "test-cross", "Test crosses", 3, ["test-cross"]),
    ("c05", "pedigrees", "Pedigrees and carriers", 3, ["pedigree-analysis"]),
    ("c06", "incomplete-dominance", "Incomplete dominance", 4, ["incomplete-dominance"]),
    ("c07", "codominance", "Codominance", 4, ["codominance"]),
    ("c08", "multiple-alleles", "Multiple alleles", 4, ["multiple-alleles", "haploid-inheritance"]),
    ("c09", "x-linked", "X-linked inheritance", 4, ["x-linked", "zw-sex-linkage"]),
    ("c10", "lethal-alleles", "Lethal alleles", 4, ["recessive-lethal", "dominant-lethal"]),
]
TF_TOPIC = {
    "Core terminology": "c02",
    "Applying inheritance patterns": "c03",
    "Incomplete dominance": "c06",
    "Codominance": "c07",
    "Multiple alleles and ABO": "c08",
    "Sex-linked inheritance": "c09",
    "Lethal alleles": "c10",
    # "Pleiotropy" and "Epistasis and gene interactions" are outside 12.2's ten concepts: skipped.
}
DIFF = {"easy": 2, "medium": 3, "hard": 4}


def load(path):
    data = json.loads(Path(path).read_text(encoding="utf-8"))
    if isinstance(data, dict):
        for key in ("concepts", "questions", "chunks", "figures"):
            if key in data and isinstance(data[key], list):
                return data[key]
    return data


def main():
    OUT.mkdir(exist_ok=True)
    g2_concepts = load(G2 / "concepts.json")
    g2id = {c["id"]: SPINE[i][0] for i, c in enumerate(g2_concepts)}
    assert len(g2_concepts) == len(SPINE), "Group 2 concept list changed; update SPINE"
    g1 = json.loads(G1.read_text(encoding="utf-8"))
    g1id = {g: cid for cid, _, _, _, gs in SPINE for g in gs}

    concepts = []
    for (cid, slug, name, lo, g1ids), src in zip(SPINE, g2_concepts):
        concepts.append({
            "id": cid, "slug": slug, "name": name, "lo": lo,
            "objective": src["learning_objective"],
            "prereqs": [g2id[p] for p in src["prerequisite_ids"]],
            "sources": {"g2": src["id"], "g1": g1ids},
        })
    (OUT / "graph.json").write_text(json.dumps({
        "book": "OpenStax Biology 2e", "section": "12.2",
        "title": "Characteristics and Traits",
        "learningObjectives": LO, "concepts": concepts,
    }, indent=1))

    # Textbook passages and figures (Group 2's extraction), grouped by concept.
    figures = {}
    figdir = OUT / "figures"
    figdir.mkdir(exist_ok=True)
    for f in load(G2 / "figures.json"):
        src = G2 / f["image_path"]
        if src.exists():
            shutil.copyfile(src, figdir / src.name)
        figures[f["id"]] = {
            "id": f["id"], "label": f.get("label"), "caption": f.get("caption"),
            "credit": f.get("credit"), "file": src.name,
            "width": f.get("image_width"), "height": f.get("image_height"),
        }
    reading, chunk_text = [], {}
    for ch in load(G2 / "chunks.json"):
        chunk_text[ch["id"]] = ch["normalized_text"]
        if ch["kind"] not in ("paragraph", "heading", "figure_caption", "table"):
            continue
        reading.append({
            "id": ch["id"], "kind": ch["kind"], "page": ch.get("printed_page"),
            "subsection": ch.get("subsection"), "text": ch["normalized_text"],
            "concepts": [g2id[c] for c in ch.get("concept_ids", []) if c in g2id],
            "figures": [f for f in ch.get("figure_ids", []) if f in figures],
        })
    (OUT / "reading.json").write_text(json.dumps({"chunks": reading, "figures": figures}))

    # Practice pool: Group 2's multiple choice plus the Rasch team's true/false items.
    items = []
    for path in sorted((G2 / "questions").glob("*.json")):
        for q in load(path):
            items.append({
                "id": q["id"], "source": "g2", "type": "mcq",
                "concepts": [g2id[c] for c in q["concept_ids"] if c in g2id],
                "primary": g2id.get(q["primary_concept_id"]),
                "integrated": q["question_type"] == "integrated",
                "difficulty": DIFF.get(q["difficulty"], 3),
                "prompt": q["question"], "options": q["options"],
                "answer": q["correct_answer"], "explanation": q["explanation"],
                "optionExplanations": q.get("option_explanations", {}),
                "evidence": [{"chunk": e["chunk_id"], "quote": e["quote"]} for e in q.get("evidence", [])],
                "figures": [f for f in q.get("figure_ids", []) if f in figures],
            })
    skipped = 0
    with open(TF, encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            cid = TF_TOPIC.get(row["topic"])
            if not cid:
                skipped += 1
                continue
            truth = row["correct_answer_true_false"].strip().lower() == "true"
            items.append({
                "id": f"tf-{int(row['id']):03d}", "source": "g6-rasch", "type": "tf",
                "concepts": [cid], "primary": cid, "integrated": False,
                "difficulty": int(row["difficulty_1_to_5"]),
                "prompt": row["statement"],
                "options": [{"id": "T", "text": "True"}, {"id": "F", "text": "False"}],
                "answer": "T" if truth else "F", "explanation": row["explanation"],
                "optionExplanations": {}, "evidence": [], "figures": [],
            })
    (OUT / "practice.json").write_text(json.dumps(items))

    # Quoted textbook facts (Group 1's concept map).
    facts = [{
        "id": f["id"], "concept": g1id[f["concept"]], "kind": f["kind"],
        "statement": f["statement"], "quote": f.get("quote"), "passage": f.get("passage"),
    } for f in g1["facts"] if f["concept"] in g1id]
    (OUT / "facts.json").write_text(json.dumps(facts))

    by = lambda xs, key: {c[0]: sum(1 for x in xs if key(x) == c[0]) for c in SPINE}
    print(f"concepts {len(concepts)} | passages {len(reading)} | figures {len(figures)}")
    print(f"practice {len(items)} (true/false skipped as out of scope: {skipped}) | facts {len(facts)}")
    print("practice per concept:", by(items, lambda x: x["primary"]))
    print("facts per concept:   ", by(facts, lambda x: x["concept"]))


if __name__ == "__main__":
    main()
