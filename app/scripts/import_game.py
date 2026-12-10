"""Write app/data/activities.d/game.json: which concepts Group 1's 12.2 game asks about.

Re-run after a `git pull` in repos/g1:  python3 -I scripts/import_game.py
Reads only; never writes into the repos. The concept mapping is SPINE in scripts/import.py.

Hex Settlers asks one kind of question per level, and each level of the shipped pack names its
Group 1 concept, so the game's concepts are its levels' concepts. (The pack's concept map also has
pedigree-analysis, zw-sex-linkage and haploid-inheritance, but no level asks about them.)
"""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT.parent / "repos/g1/games/shipped/hex-settlers-island-crosses"
OUT = ROOT / "data/activities.d/game.json"


def spine():
    """Group 1 concept id -> canonical id, from scripts/import.py (loaded by path: `import` is a keyword)."""
    spec = importlib.util.spec_from_file_location("elec631_import", Path(__file__).with_name("import.py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return {g: cid for cid, _, _, _, gs in module.SPINE for g in gs}


def main():
    ref = json.loads((GAME / "game.json").read_text(encoding="utf-8"))
    pack = json.loads((GAME / "pack/pack.json").read_text(encoding="utf-8"))
    concept_map = json.loads((GAME / "pack" / pack["concepts"]).read_text(encoding="utf-8"))
    manifest = json.loads((GAME / "engine/manifest.json").read_text(encoding="utf-8"))
    known = {c["id"] for c in concept_map["concepts"]}
    to_canonical = spine()

    levels, unmapped = [], []
    for lv in pack["levels"]:
        g1 = lv["concept"]
        assert g1 in known, f"level {lv['id']} names a concept the pack's concept map lacks: {g1}"
        if g1 not in to_canonical:
            unmapped.append(g1)
            continue
        levels.append({"id": lv["id"], "name": lv["name"], "kind": lv["kind"], "region": lv["region"], "g1": g1, "concept": to_canonical[g1]})
    asked = sorted({lv["concept"] for lv in levels})
    not_asked = sorted(c for c in known if c in to_canonical and c not in {lv["g1"] for lv in levels})

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "concepts": asked,
        "game": {"id": ref["game_id"], "name": ref["title"], "engine": manifest.get("name", ref["engine"]), "section": pack["section"]},
        "source": "g1",
        # In play order. The client uses these to say what the game covers and to start a game at a concept's level.
        "levels": levels,
    }, indent=1) + "\n", encoding="utf-8")
    print(f"game {ref['game_id']} | levels {len(levels)} | concepts {asked}")
    if not_asked:
        print("in the pack's concept map but never asked by a level:", not_asked)
    if unmapped:
        print("level concepts with no canonical id (update SPINE):", unmapped)


if __name__ == "__main__":
    main()
