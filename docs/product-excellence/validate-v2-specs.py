#!/usr/bin/env python3
"""Static consistency validator for the Fault Line V2 specification set.

Usage (from any working directory, in a clone of the repository):

    python3 docs/product-excellence/validate-v2-specs.py

Reads only. Python 3.8+ standard library only. Paths are resolved relative to this file, so the script runs
unchanged in a clean clone. Exit status is 0 when every check passes and 1 otherwise. A one-line JSON summary
is printed last, for machine use.

The checks cover the repository-canonical specs in `.kiro/specs/fault-line-v2*/`, the V2 product documents in
`docs/product-excellence/v2-*.md`, and this script. The workspace research archive is not read.
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SPECDIR = REPO / ".kiro" / "specs"
DOCDIR = REPO / "docs" / "product-excellence"
FOLDERS = [
    "fault-line-v2",
    "fault-line-v2-design-system",
    "fault-line-v2-network-explorer",
    "fault-line-v2-concentration",
    "fault-line-v2-temporal-evidence",
    "fault-line-v2-investigation-workspace",
]
KINDS = ("requirements", "design", "tasks")
EXPECTED_REQUIREMENT_GROUPS = 67
EXPECTED_TASKS = 63
EXPECTED_ALLOWLIST = ["FS-01", "FS-02", "FS-03", "FS-05", "FS-10", "FS-11", "FS-12", "FS-22"]
ID = r"(?:V2|DS|NX|MC|TE|IW)"

results: list = []


def check(num: int, name: str, ok: bool, detail: str = "") -> None:
    results.append({"check": num, "name": name, "ok": bool(ok), "detail": detail})
    print(f"[{'PASS' if ok else 'FAIL'}] {num:>2}. {name}" + (f" -- {detail}" if detail else ""))


def rel(p: Path) -> str:
    try:
        return str(p.relative_to(REPO))
    except ValueError:
        return p.name


def read(p: Path) -> str:
    return p.read_text(encoding="utf-8")


# ---------------------------------------------------------------- load
missing_files = [f"{f}/{k}.md" for f in FOLDERS for k in KINDS if not (SPECDIR / f / f"{k}.md").is_file()]
if missing_files:
    print(f"Spec files missing under {rel(SPECDIR)}: {missing_files}")
    print(json.dumps({"passed": 0, "failed": "all", "reason": "spec files missing"}))
    sys.exit(1)
spec = {f: {k: read(SPECDIR / f / f"{k}.md") for k in KINDS} for f in FOLDERS}
spec_files = {SPECDIR / f / f"{k}.md": spec[f][k] for f in FOLDERS for k in KINDS}
doc_files = {p: read(p) for p in sorted(DOCDIR.glob("v2-*.md"))}
everything = {**spec_files, **doc_files}
P_REQ, P_DES, P_TASK = spec["fault-line-v2"]["requirements"], spec["fault-line-v2"]["design"], spec["fault-line-v2"]["tasks"]
NX_REQ, NX_DES, NX_TASK = (spec["fault-line-v2-network-explorer"][k] for k in KINDS)
MC_REQ, MC_DES, MC_TASK = (spec["fault-line-v2-concentration"][k] for k in KINDS)
TE_REQ, TE_DES, TE_TASK = (spec["fault-line-v2-temporal-evidence"][k] for k in KINDS)
IW_REQ, IW_DES, IW_TASK = (spec["fault-line-v2-investigation-workspace"][k] for k in KINDS)


def section(text: str, start_pat: str) -> str:
    """Text from a heading matching start_pat to the next heading of the same or higher level."""
    m = re.search(start_pat, text, re.M)
    if not m:
        return ""
    level = len(re.match(r"#+", text[m.start():]).group(0))
    nxt = re.search(r"^#{1,%d} " % level, text[m.end():], re.M)
    return text[m.start(): m.end() + (nxt.start() if nxt else len(text) - m.end())]


# ---------------------------------------------------------------- 1. folders and files
real_dirs = all((SPECDIR / f).is_dir() and not (SPECDIR / f).is_symlink() for f in FOLDERS)
check(1, "six spec folders and 18 spec files at the repository-canonical path", real_dirs and len(spec_files) == 18,
      f"{len(spec_files)} files under {rel(SPECDIR)}")

# ---------------------------------------------------------------- 2. requirement groups and tasks
req: dict = {}
dup_req: list = []
for f in FOLDERS:
    s = spec[f]["requirements"]
    for m in re.finditer(rf"^### ({ID}-R\d+)\b", s, re.M):
        start = m.end()
        nxt = re.search(r"^### |^## ", s[start:], re.M)
        block = s[start: start + (nxt.start() if nxt else len(s) - start)]
        if m.group(1) in req:
            dup_req.append(m.group(1))
        req[m.group(1)] = len(re.findall(r"^\d+\.", block, re.M))
tasks: dict = {}
dup_tasks: list = []
for f in FOLDERS:
    s = spec[f]["tasks"]
    heads = list(re.finditer(rf"^- \[ \] ({ID}-T\d+(?:\.\d+)?) (.*)$", s, re.M))
    for i, m in enumerate(heads):
        end = heads[i + 1].start() if i + 1 < len(heads) else len(s)
        nxt = re.search(r"^## |^- (?!\[)", s[m.end():end], re.M)
        block = s[m.start(): m.end() + (nxt.start() if nxt else end - m.end())]
        if m.group(1) in tasks:
            dup_tasks.append(m.group(1))
        tasks[m.group(1)] = (f, block, m.group(2))
check(2, f"requirement groups and task IDs unique; inventory {EXPECTED_REQUIREMENT_GROUPS} / {EXPECTED_TASKS}",
      not dup_req and not dup_tasks and len(req) == EXPECTED_REQUIREMENT_GROUPS and len(tasks) == EXPECTED_TASKS,
      f"requirement groups {len(req)} ({sum(req.values())} criteria), tasks {len(tasks)}, duplicates {dup_req + dup_tasks}")

# ---------------------------------------------------------------- 3. requirement references
REQ_REF = re.compile(rf"\b({ID}-R(\d+))(?:\.(\d+)(?:[–-](?:(\d+)\.)?(\d+))?)?(?:[–-]({ID}-R\d+))?")
bad3 = []
for p, s in everything.items():
    for m in REQ_REF.finditer(s):
        rid = m.group(1)
        if rid not in req:
            bad3.append((rel(p), m.group(0), "undefined"))
            continue
        if m.group(4) and m.group(4) != m.group(2):
            bad3.append((rel(p), m.group(0), "range crosses groups"))
        for x in (m.group(3), m.group(5)):
            if x and int(x) > req[rid]:
                bad3.append((rel(p), m.group(0), f"criterion > {req[rid]}"))
        if m.group(6) and m.group(6) not in req:
            bad3.append((rel(p), m.group(0), "range end undefined"))
check(3, "every requirement reference and range resolves", not bad3, f"{len(bad3)} issues {bad3[:6]}")

# ---------------------------------------------------------------- 4. design-section references
design_secs: dict = {}
for f in FOLDERS:
    s = spec[f]["design"]
    for m in re.finditer(rf"^##+ ({ID}-D§[\d.]+)", s, re.M):
        design_secs[m.group(1)] = f
    prefix = re.search(rf"^## ({ID}-D)§", s, re.M)
    for m in re.finditer(r"^### §([\d.]+)", s, re.M):
        if prefix:
            design_secs[f"{prefix.group(1)}§{m.group(1)}"] = f
bad4 = sorted({(rel(p), m.group(1)) for p, s in everything.items()
               for m in re.finditer(rf"\b({ID}-D§\d+(?:\.\d+)?)", s) if m.group(1) not in design_secs})
check(4, "every design-section reference resolves", not bad4, f"{len(design_secs)} sections; issues {bad4[:8]}")


# ---------------------------------------------------------------- 5. dependencies
def expand(text: str) -> list:
    ids = []
    for m in re.finditer(rf"({ID}-T)(\d+)(?:\.(\d+))?(?:[–-](?:{ID}-T)?(\d+)(?:\.(\d+))?)?", text):
        p, a, a2, b, b2 = m.groups()
        if b is None:
            ids.append(f"{p}{a}" + (f".{a2}" if a2 else ""))
        elif a2 is not None:
            ids += [f"{p}{a}.{k}" for k in range(int(a2), int(b2 or b) + 1)]
        else:
            ids += [f"{p}{k}" for k in range(int(a), int(b) + 1)]
    return ids


deps: dict = {}
bad5 = []
for t, (f, block, title) in tasks.items():
    m = re.search(r"\*\*Depends on:\*\*(.*)", block)
    deps[t] = [x for x in expand(m.group(1) if m else "") if x != t]
    bad5 += [(t, x) for x in deps[t] if x not in tasks]
state: dict = {}
cycles: list = []


def dfs(u: str, stack: list) -> None:
    state[u] = 1
    for v in deps.get(u, []):
        if v not in tasks:
            continue
        if state.get(v) == 1:
            cycles.append(stack + [v])
        elif not state.get(v):
            dfs(v, stack + [v])
    state[u] = 2


sys.setrecursionlimit(10000)
for t in tasks:
    if not state.get(t):
        dfs(t, [t])
edges = sum(len(v) for v in deps.values())
check(5, "every task dependency exists and the dependency graph is acyclic", not bad5 and not cycles,
      f"{edges} edges; missing {bad5[:5]}; cycles {cycles[:3]}")

# ---------------------------------------------------------------- 6. task format
REQ_FIELDS = ["**Objective:**", "**Depends on:**", "**Scope / files:**", "**Acceptance:**", "**Tests:**",
              "**Completion evidence:**", "_Requirements:", "_Design:"]
GATE_FIELDS = ["**Prerequisites:**", "**Checklist:**", "**Commands:**", "**Archive:**", "**Store hash:**",
               "**Gate record:**", "**Blocks:**"]
bad6, gates, no_auto_tests = [], [], []
for t, (f, block, title) in tasks.items():
    miss = [x for x in REQ_FIELDS if x not in block]
    if re.search(r"gate|go/no-go", title, re.I):
        gates.append(t)
        miss += [x for x in GATE_FIELDS if x not in block]
    if miss:
        bad6.append((t, miss))
    tl = re.search(r"\*\*Tests:\*\*(.*)", block)
    if tl and re.match(r"\s*none", tl.group(1), re.I):
        no_auto_tests.append(t)
check(6, f"all {len(tasks)} tasks have the complete format; gates carry gate fields", not bad6,
      f"{len(gates)} gates {gates}; tasks without automated tests {no_auto_tests}; issues {bad6[:4]}")

# ---------------------------------------------------------------- 7. parent inventory
inventory: list = []
for m in re.finditer(r"^- Child inventory[^:]*:(.*)$", P_TASK, re.M):
    inventory += expand(m.group(1))
child = {t for t, (f, _, _) in tasks.items() if f != "fault-line-v2"}
inv_missing, inv_extra = sorted(child - set(inventory)), sorted(set(inventory) - child)
inv_dups = sorted({x for x in inventory if inventory.count(x) > 1})
checkbox_inventory = re.search(rf"^- \[ \] (?:DS|NX|MC|TE|IW)-T\d+ …", P_TASK, re.M)
check(7, "parent inventory ranges equal the child task IDs", not (inv_missing or inv_extra or inv_dups or checkbox_inventory),
      f"inventory {len(inventory)}; missing {inv_missing}; extra {inv_extra}; duplicates {inv_dups}")


# ---------------------------------------------------------------- 8. phase order
def phase(t: str) -> int:
    if t.startswith("V2-T0."):
        return 0
    if t.startswith("DS-T"):
        return 0 if int(t[4:]) <= 4 else 1
    if t.startswith("NX-"):
        return 1
    if t.startswith("MC-"):
        return 2
    if t.startswith("TE-"):
        return 3
    if t.startswith("IW-T"):
        return 4 if int(t[4:]) <= 6 else 5
    if t == "V2-T5.0":
        return 5
    return 6


later = [(t, d) for t, ds in deps.items() for d in ds if d in tasks and phase(d) > phase(t)]
mc_iw = [(t, d) for t, ds in deps.items() for d in ds if t.startswith("MC-") and d.startswith("IW-")]
check(8, "no V2.2 task depends on V2.4 and no task depends on a later phase", not later and not mc_iw,
      f"later-phase {later}; MC->IW {mc_iw}")

# ---------------------------------------------------------------- 9. Dagre
forbidden9 = [r"Approved for V2: `@dagrejs/dagre", r"adds `@dagrejs/dagre@", r"Layered: dagre", r"layout/layered\.ts \(dagre\)",
              r"dagre for layered layouts", r"D-05 \| Add `@dagrejs/dagre"]
hits9 = [(rel(p), pat) for p, s in everything.items() for pat in forbidden9 if re.search(pat, s)]
QUAL = (r"not approved|not a dependency|Conditional|optional|no layout|not required|never added|isolated|not install|"
        r"No layout dependency|Dagre may|Dagre or|Dagre, Cytoscape|D-05|unless|superseded|outside this plan|adoption|so no `@dagrejs/")
mentions = [(rel(p), line.strip()) for p, s in everything.items() for line in s.splitlines() if re.search("dagre", line, re.I)]
unqualified = [(a, b[:100]) for a, b in mentions if not re.search(QUAL, b, re.I)]
check(9, "no Dagre runtime dependency is described as approved or mandatory", not hits9 and not unqualified,
      f"{len(mentions)} mentions; forbidden {hits9}; unqualified {unqualified[:3]}")

# ---------------------------------------------------------------- 10. evidence categories
bad10 = []
for p, s in everything.items():
    for line in s.splitlines():
        if (re.search(r"^\|\s*(`?path`?|`?evidenceRow`?|evidence row[^|]*|`?comparison`?)\s*\|", line)
                and "DIRECT_FACT" in line and "DERIVED_GRAPH_RESULT" not in line):
            bad10.append((rel(p), line[:90]))
        if re.search(r"(Path|path) → `?DIRECT_FACT|comparison rows? → `?DIRECT_FACT|stored path → \(1\)", line):
            bad10.append((rel(p), line[:90]))
cat_union = re.search(r'type Category = ([^;]+);', IW_DES)
cats = re.findall(r'"([A-Z_]+)"', cat_union.group(1)) if cat_union else []
sub_union = re.search(r'type DerivedSubtype = ([^;]+);', IW_DES)
subs = re.findall(r'"([A-Z_]+)"', sub_union.group(1)) if sub_union else []
ok10 = (not bad10 and len(cats) == 6 and "DERIVED_GRAPH_RESULT" in cats and sorted(subs) == ["AGGREGATE", "COMPARISON", "PATH"]
        and "never yield `DIRECT_FACT`" in IW_DES and "never `DIRECT_FACT`" in P_DES)
check(10, "six evidence categories; paths, evidence rows and comparisons are never DIRECT_FACT", ok10,
      f"categories {cats}; derived subtypes {subs}; issues {bad10[:3]}")

# ---------------------------------------------------------------- 11. graph budget
ok11 = all(x in P_REQ for x in ["24 first-ring visual node elements in total", "inline stored neighbour nodes **and** presentation group nodes",
                                 "250 visual node elements** (stored nodes plus presentation groups)",
                                 "500 visual edge elements** (stored relationships plus presentation connectors)"]) \
    and "at most 24 visual node elements in total" in NX_REQ and "reserve budget before changing the graph" in NX_REQ \
    and "allocateFirstRing" in NX_DES
check(11, "first ring counts inline nodes and groups (24); budgets count groups (250) and connectors (500); reservation before mutation", ok11)

# ---------------------------------------------------------------- 12. registrant-state wording
bad12 = []
for p, s in everything.items():
    for line in s.splitlines():
        if re.search(r'"none"\s*\||\| "none"|or "none"|or “none”|registrant: "any" \| "none"', line) \
                and not re.search(r'[Nn]ever "none"|never used|is rejected|rejected with 400|value `none`', line):
            bad12.append((rel(p), line.strip()[:100]))
states_ok = all(x in MC_REQ for x in ["`CURRENT_REGISTRANT`", "`NOT_IN_CURRENT_DECRS`", "`UNRESOLVED`", '**"None" is never used**'])
check(12, "registrant status uses the three named states and never an ambiguous 'none'", not bad12 and states_ok, f"issues {bad12[:3]}")

# ---------------------------------------------------------------- 13. version scope and registration basis fields
legacy13 = [(rel(p), m.group(0)) for p, s in spec_files.items()
            for m in re.finditer(r'snapshot: "current" \| "asof_2024_09_25" \| null|snapshot: Snapshot;|snapshot: string \| null', s)]
ok13 = all(x in P_DES for x in ["versionScope: VersionScope;          // never null", "registrationBasis: RegistrationBasis",
                                 "EXPLICIT_VERSION_PAIR", "versionPair"])
check(13, "provenance has an explicit, never-null version scope and a separate registration basis", ok13 and not legacy13, f"legacy fields {legacy13}")

# ---------------------------------------------------------------- 14. workspace provenance
ok14 = ("provenance: Provenance;" in IW_DES and "capturedAt: string;" in IW_DES and "template: string | string[];" in P_DES
        and "requestedAt: string;" in P_DES and "ms: number;" in P_DES and "template: string; params" not in IW_DES)
check(14, "workspace evidence reuses the shared Provenance DTO (multi-template, requestedAt, ms) plus capturedAt", ok14)

# ---------------------------------------------------------------- 15. cache keys
legacy15 = [(rel(p), m.group(0)) for p, s in spec_files.items() for m in re.finditer(r"keyed by `template \+ canonical params`", s)]
ok15 = ('storeSha256 + "|"' in P_DES and "`storeSha256 | template IDs | canonical params | versionScope`" in MC_DES
        and "Server cache keys SHALL consist of `storeSha256`" in P_REQ)
check(15, "server and client cache keys include the store hash", ok15 and not legacy15, f"legacy {legacy15}")

# ---------------------------------------------------------------- 16. truthful truncation
bad16 = [(rel(p), line.strip()[:100]) for p, s in everything.items() for line in s.splitlines()
         if re.search(r"N more|\d+ more —", line) and not re.search(r"NOT|No numeric|never|SHALL NOT", line)]
check(16, "search never states an exact 'N more' that only a sentinel row supports", not bad16, f"issues {bad16}")

# ---------------------------------------------------------------- 17. fixed statements and allowlist
catalogue = re.findall(r"^\| (FS-\d+) \| `([^`]+)` \| (.+?) \| (existing|new[^|]*) \| ([^|]*) \| (\*\*yes\*\*|no[^|]*) \|$", P_DES, re.M)
allow_ids = sorted(c[0] for c in catalogue if c[5] == "**yes**")
code: dict = {}
sem_path, exp_path = REPO / "shared" / "semantics.ts", REPO / "shared" / "explore.ts"
if sem_path.is_file() and exp_path.is_file():
    sem, exp = read(sem_path), read(exp_path)
    for k, v in re.findall(r'^\s+(\w+): "([^"]+)",?$', sem, re.M):
        code[f"SEMANTICS_NOTES.{k}"] = v
    m = re.search(r'export const SHORTAGE_NOTE = "([^"]+)"', sem)
    if m:
        code["SHORTAGE_NOTE"] = m.group(1)
    for k, v in re.findall(r'^\s+(\w+): "([^"]+)",$', exp, re.M):
        code[f"RELATIONSHIP_MEANING.{k}"] = v
mismatch = [(fs, const) for fs, const, text, status, _, _ in catalogue if status == "existing" and code.get(const) != text]
dup_fs = sorted({c[0] for c in catalogue if [x[0] for x in catalogue].count(c[0]) > 1})
ok17 = (allow_ids == EXPECTED_ALLOWLIST and not mismatch and not dup_fs and len(catalogue) >= 25
        and "exact equality after collapsing whitespace" in P_DES)
check(17, f"fixed-statement catalogue defined once; allowlist = {len(EXPECTED_ALLOWLIST)} exact statements; existing constants equal the code", ok17,
      f"catalogue {len(catalogue)}; allowlist {allow_ids}; code mismatches {mismatch}; duplicate IDs {dup_fs}")

# ---------------------------------------------------------------- 18. repository paths and documentation references
bad_links = []
for p, s in spec_files.items():
    for m in re.finditer(r"#\[\[file:([^\]]+)\]\]", s):
        if not (p.parent / m.group(1)).resolve().is_file():
            bad_links.append((rel(p), m.group(1)))
stale = [(rel(p), line.strip()[:90]) for p, s in everything.items() for line in s.splitlines()
         if re.search(r"\(workspace root\)|at the workspace root `\.kiro|`fault-line/\.kiro/specs|`fault-line/docs|`fault-line/web|`fault-line/server", line)
         and not re.search(r"At the time of the audit|historically|symlink|D-19 \|", line)]
# Optional workspace-level discovery links: verified only when the parent workspace has them (absent in a clean clone).
ws_specs = REPO.parent / ".kiro" / "specs"
link_issues, link_state = [], "not present (clean clone or other workspace): skipped"
if ws_specs.is_dir() and any((ws_specs / f).exists() or (ws_specs / f).is_symlink() for f in FOLDERS):
    link_state = "present and verified"
    for f in FOLDERS:
        q = ws_specs / f
        if not (q.is_symlink() and q.resolve() == (SPECDIR / f).resolve()):
            link_issues.append(f)
copies = [rel(p) for p in REPO.rglob("requirements.md")
          if "node_modules" not in p.parts and re.match(r"fault-line-v2", p.parent.name) and p.parent.parent != SPECDIR]
# Repository paths quoted in backticks must exist, or be created/named by some task (planned outputs).
PATH_RE = re.compile(r"`((?:server|web|shared|tests|scripts|docs|data|\.kiro)/[A-Za-z0-9_./{},@*-]+)`")


def brace(token: str) -> list:
    m = re.search(r"\{([^{}]*)\}", token)
    if not m:
        return [token]
    return [y for part in m.group(1).split(",") for y in brace(token[:m.start()] + part + token[m.end():])]


task_text = "\n".join(spec[f]["tasks"] for f in FOLDERS)
planned = {y.rstrip("/") for m in PATH_RE.finditer(task_text) for y in brace(m.group(1))}
planned |= {y.split("*")[0].rstrip("/") for y in list(planned) if "*" in y}  # directory part of glob outputs, e.g. tests/perf/*.perf.ts
planned |= {str(Path(y).parents[i]) for y in list(planned) for i in range(len(Path(y).parents) - 1)}  # directories of planned outputs
# References that are deliberately not repository files. Each is reported in the check detail.
NON_REPO_REFERENCES = {
    ".kiro/settings/mcp.json": "git-ignored local MCP config, named as an ignore rule",
    ".kiro/specs/fault-line-workbench": "historical workspace-level spec, outside this repository",
}
unresolved = set()
for p, s in everything.items():
    for m in PATH_RE.finditer(s):
        for y in brace(m.group(1)):
            y = y.rstrip("/.,")
            if "*" in y or "<" in y:
                continue
            if not (REPO / y).exists() and y not in planned and y not in NON_REPO_REFERENCES:
                unresolved.add((rel(p), y))
ok18 = not bad_links and not stale and not link_issues and not copies and not unresolved
check(18, "spec links resolve; repository paths exist or are task outputs; one editable spec copy", ok18,
      f"file links ok={not bad_links}; stale workspace-root references {stale[:2]}; workspace links {link_state}{'; issues ' + str(link_issues) if link_issues else ''}; "
      f"non-canonical copies {copies}; unresolved paths {sorted(unresolved)[:6]}; declared non-repository references {sorted(NON_REPO_REFERENCES)}")

# ---------------------------------------------------------------- 19. baseline audit register
audit_path = DOCDIR / "v2-baseline-audit.md"
audit = read(audit_path) if audit_path.is_file() else ""
register = re.findall(r"^\| (F-\d\d) \|", audit, re.M)
stale_ranges = [(rel(p), m.group(0)) for p, s in everything.items()
                for m in re.finditer(r"F-01\s*(?:…|\.\.\.|–)\s*F-(\d\d)", s) if m.group(1) != "22"]
check(19, "baseline audit register F-01…F-22 is unique and contiguous; range references are correct",
      register == [f"F-{i:02d}" for i in range(1, 23)] and not stale_ranges, f"register {len(register)}; stale ranges {stale_ranges}")

# ---------------------------------------------------------------- 20. absolute machine paths
ROOTS = ["home", "Users", "root", "mnt", "var", "opt", "tmp"]
ABS = re.compile(r"(?:^|[\s`(\"'=])(?:/(?:" + "|".join(ROOTS) + r")/|[A-Za-z]:\\)", re.M)
scan = dict(everything)
scan[Path(__file__).resolve()] = read(Path(__file__).resolve())
bad20 = sorted(rel(p) for p, s in scan.items() if ABS.search(s))
check(20, "no absolute machine paths in specs, V2 docs or this script", not bad20, f"files scanned {len(scan)}; offenders {bad20}")

# ---------------------------------------------------------------- 21. search-preview registration-basis rule
d6 = section(P_DES, r"^## V2-D§6 ")
p_search = re.search(r"^\| search \|.*$", d6, re.M)
nx3 = section(NX_DES, r"^## NX-D§3 ")
nx_search = re.search(r"^\| `GET /api/explore/search\?q&types` \|.*$", nx3, re.M)
nx2 = section(NX_DES, r"^## NX-D§2 ")
nx_r1 = section(NX_REQ, r"^### NX-R1 ")
nx_t2 = tasks.get("NX-T2", ("", "", ""))[1]
t02 = tasks.get("V2-T0.2", ("", "", ""))[1]
nx12 = section(NX_DES, r"^## NX-D§12 ")
sub21 = {
    "V2-D§6 states the registration-basis rule": "Registration-basis rule" in d6 and "contributes nothing" in d6,
    "V2-D§6 search row is conditional (DECRS iff an ok preview has REGISTERED_BY, else NOT_INCLUDED)":
        bool(p_search) and all(x in p_search.group(0) for x in ["DECRS_2026_12_04", "NOT_INCLUDED", "REGISTERED_BY", '"ok"', "unavailable"]),
    "NX-D§3 search row is conditional":
        bool(nx_search) and all(x in nx_search.group(0) for x in ["DECRS_2026_12_04", "NOT_INCLUDED", "REGISTERED_BY", "unavailable"]),
    "no unconditional NOT_INCLUDED search row": not re.search(r"^\| search \| `ALL_STORED_VERSIONS` \| `NOT_INCLUDED` \|$", P_DES, re.M)
        and "`ALL_STORED_VERSIONS` / `NOT_INCLUDED` |" not in NX_DES,
    "NX-D§2 preview DTO: includesRegistration, FS-05/FS-25 statementIds, unavailable variant without rows":
        all(x in nx2 for x in ["includesRegistration: boolean", '["FS-05", "FS-25"]', '{ status: "unavailable"; statementId: "FS-30" }',
                                'preview.status = "ok" && preview.includesRegistration']),
    "NX-R1.3 requires FS-05 + FS-25 on registration rows and the basis rule":
        all(x in nx_r1 for x in ["FS-05", "FS-25", "`provenance.registrationBasis`", "SHALL NOT imply"]),
    "NX-T2 acceptance covers North Cove DECRS, NOT_INCLUDED, failed preview and consistency":
        all(x in nx_t2 for x in ["`q=059140764`: the North Cove hit's preview contains `REGISTERED_BY → 1`, so `registrationBasis = DECRS_2026_12_04`",
                                 "`q=0338-0049`: no returned preview contains `REGISTERED_BY`, so `registrationBasis = NOT_INCLUDED`",
                                 "`q=059140764` with the Establishment preview failing (injected): FS-30 is shown, `registrationBasis = NOT_INCLUDED`",
                                 "Consistency: in every case above, FS-25 is rendered if and only if `registrationBasis = DECRS_2026_12_04`"]),
    "V2-T0.2 acceptance derives the basis from returned content (registrationBasisFor; vNext search NOT_INCLUDED)":
        "registrationBasisFor" in t02 and "`search?q=059140764` → `NOT_INCLUDED`" in t02,
    "NX-D§12 tests the three cases": all(x in nx12 for x in ["`registrationBasis = DECRS_2026_12_04`", "`registrationBasis = NOT_INCLUDED`",
                                                            'status: "unavailable"']),
    "NX-T15 gate checks the search registration basis": "Registration basis: North Cove preview" in tasks.get("NX-T15", ("", "", ""))[1],
}
fail21 = [k for k, v in sub21.items() if not v]
check(21, "search-preview registration-basis rule is consistent across contract, route tables, DTO, requirements and tasks", not fail21,
      f"{len(sub21) - len(fail21)}/{len(sub21)} sub-checks; failing {fail21}")

# ---------------------------------------------------------------- 22. registration statements and basis applied consistently
v2r2 = section(P_REQ, r"^### V2-R2 ")
fs = {c[0]: c for c in catalogue}
route_rows = re.findall(r"^\| (?!Route \|)(?!---)[^|]+\|[^|]+\|([^|]+)\|$", section(P_DES, r"^## V2-D§6 "), re.M)
sub22 = {
    "V2-R2.2 defines FS-05 as relationship level and FS-01 as status level":
        all(x in v2r2 for x in ["**Relationship level:**", "FS-05", "**Status level:**", "FS-01", "FS-25"]),
    "registration information is defined in the parent glossary": "| Registration information |" in P_REQ,
    "every V2-D§6 route row states a registration basis": bool(route_rows) and all(("DECRS_2026_12_04" in r or "NOT_INCLUDED" in r) for r in route_rows),
    "no registration path step or REGISTERED_BY step uses FS-01":
        not re.search(r"Registration segments SHALL carry FS-01|REGISTERED_BY: FS-01|FS-01/FS-25 \(registration\)", NX_REQ + NX_DES + NX_TASK),
    "no blanket DECRS basis claim for every concentration response":
        not re.search(r"Every response has `versionScope = CURRENT` and `registrationBasis = DECRS_2026_12_04`|registrationBasis = DECRS_2026_12_04` and complete provenance",
                      MC_DES + MC_TASK),
    "Temporal shows no registrant status (TE-R5.3 uses identity_basis, not FS-23)": "FS-23" not in TE_REQ and "identityBasis" in TE_DES,
    "catalogue lists NX-R1.3 for FS-05 and FS-25": "NX-R1.3" in fs.get("FS-05", ("",) * 6)[4] and "NX-R1.3" in fs.get("FS-25", ("",) * 6)[4],
    "old 'whenever registrant data is included' wording removed": "whenever registrant data is included" not in P_DES,
}
fail22 = [k for k, v in sub22.items() if not v]
check(22, "registration statements (FS-01 status, FS-05 relationship, FS-25 basis) and the basis rule are applied consistently", not fail22,
      f"{len(sub22) - len(fail22)}/{len(sub22)} sub-checks; failing {fail22}")

# ---------------------------------------------------------------- 23. route tables: row-level registration-basis coverage
def split_row(line: str) -> list:
    r"""Split a markdown table row on '|' outside backtick code spans; '\|' is a literal pipe."""
    cells, cur, in_code, i = [], "", False, 0
    body = line.strip()
    body = body[1:] if body.startswith("|") else body
    body = body[:-1] if body.endswith("|") and not body.endswith("\\|") else body
    while i < len(body):
        ch = body[i]
        if ch == "\\" and i + 1 < len(body) and body[i + 1] == "|":
            cur += "|"; i += 2; continue
        if ch == "`":
            in_code = not in_code
        if ch == "|" and not in_code:
            cells.append(cur.strip()); cur = ""
        else:
            cur += ch
        i += 1
    cells.append(cur.strip())
    return cells


def route_table(sec: str, basis_header: str) -> tuple:
    """Return (rows, problem): rows are (route, basis_cell) from the first table whose header has basis_header."""
    lines = sec.splitlines()
    for i, line in enumerate(lines):
        if line.startswith("|") and basis_header in line:
            header = split_row(line)
            col = next((k for k, h in enumerate(header) if basis_header in h), None)
            rows = []
            for row in lines[i + 2:]:
                if not row.startswith("|"):
                    break
                cells = split_row(row)
                if col is None or len(cells) != len(header):
                    return rows, f"malformed row ({len(cells)} cells, header has {len(header)}): {row[:60]}"
                rows.append((cells[0], cells[col]))
            return rows, None
    return [], f"no table with a '{basis_header}' column"


SCOPES = ["ALL_STORED_VERSIONS", "CURRENT", "NORTH_COVE_ASOF_2024_09_25", "EXPLICIT_VERSION_PAIR", "NOT_APPLICABLE"]
FALLBACK = re.compile(r"(?:otherwise|else),? `NOT_INCLUDED`")
CONDITIONAL = re.compile(r"`DECRS_2026_12_04` iff? ")
diag23 = []
tables23 = {"V2-D§6": route_table(section(P_DES, r"^## V2-D§6 "), "Registration basis"),
            "NX-D§3": route_table(section(NX_DES, r"^## NX-D§3 "), "Scope / registration basis")}
n_rows23 = 0
for tname, (rows, problem) in tables23.items():
    if problem:
        diag23.append(f"{tname}: {problem}")
    if not rows:
        diag23.append(f"{tname}: no route rows parsed")
    for route, cell in rows:
        n_rows23 += 1
        missing = []
        if tname == "NX-D§3" and not any(f"`{x}`" in cell for x in SCOPES):
            missing.append("version scope")
        if "DECRS_2026_12_04" not in cell and "NOT_INCLUDED" not in cell:
            missing.append("registration basis (DECRS_2026_12_04 or NOT_INCLUDED)")
        if CONDITIONAL.search(cell) and not FALLBACK.search(cell):
            missing.append("NOT_INCLUDED fallback for the conditional basis")
        if missing:
            diag23.append(f"{tname} row {route}: missing {missing}")
# The legacy vNext expand route must bind to the shared rule over BOTH returned edges and returned degree-summary rows.
EXPAND = "GET /api/explore/expand"
nx_rows = tables23["NX-D§3"][0]
expand_rows = [(r, c) for r, c in nx_rows if EXPAND in r]
if len(expand_rows) != 1:
    diag23.append(f"NX-D§3: expected exactly 1 `{EXPAND}` row, found {len(expand_rows)}")
else:
    route, cell = expand_rows[0]
    cond_m = re.search(r"`DECRS_2026_12_04` iff (.*?)(?:[;,] (?:otherwise|else),? `NOT_INCLUDED`|\(computed|\. |$)", cell)
    cond = cond_m.group(1) if cond_m else ""
    need = [
        ("version scope ALL_STORED_VERSIONS", "`ALL_STORED_VERSIONS`" in cell),
        ("DECRS_2026_12_04 conditional basis ('`DECRS_2026_12_04` iff ...')", bool(cond_m)),
        ("REGISTERED_BY in the condition", "REGISTERED_BY" in cond),
        ("returned-edges condition ('returned edges')", bool(re.search(r"returned edges", cond))),
        ("returned degree-summary condition ('returned degree-summary rows')", bool(re.search(r"returned degree[- ]summary rows", cond))),
        ("NOT_INCLUDED fallback ('otherwise `NOT_INCLUDED`')", bool(FALLBACK.search(cell))),
        ("binding to the shared rule (registrationBasisFor() or V2-D§6)", "registrationBasisFor()" in cell or "V2-D§6" in cell),
    ]
    missing = [name for name, ok in need if not ok]
    if missing:
        diag23.append(f"NX-D§3 row `{EXPAND}`: missing {missing}")
check(23, "route tables V2-D§6 and NX-D§3: every row states its basis, conditional rows fall back to NOT_INCLUDED, "
          "and the legacy expand row applies registrationBasisFor() to returned edges and returned degree-summary rows", not diag23,
      f"{n_rows23} route rows parsed; issues {diag23}")

# ---------------------------------------------------------------- summary
passed = sum(1 for r in results if r["ok"])
summary = {
    "checks": len(results), "passed": passed, "failed": [r["check"] for r in results if not r["ok"]],
    "requirement_groups": len(req), "requirement_criteria": sum(req.values()), "tasks": len(tasks), "gates": gates,
    "dependency_edges": edges, "design_sections": len(design_secs), "fixed_statements": len(catalogue), "allowlist": allow_ids,
    "tasks_without_automated_tests": no_auto_tests, "workspace_links": link_state,
}
print(json.dumps(summary))
sys.exit(0 if passed == len(results) else 1)
