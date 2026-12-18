"""Sanitize user-visible VS Code / VSCodium / Microsoft docs strings in localize()
calls and extension package.nls*.json files prior to compilation without touching
internal API identifiers, CSS variables, or syntax.
"""

import json
import os
import re
import sys

PAT_BRAND = re.compile(r"\b(?:Visual Studio Code|VSCodium|VS [Cc]ode)\b")
PAT_DOC_URL = re.compile(r"https://(?:code\.visualstudio\.com|aka\.ms/vscode-[^\s\"'\)\]`>\\]*|go\.microsoft\.com/fwlink/\?[^\s\"'\)\]`>\\]*)[^\s\"'\)\]`>\\]*")
PAT_DOC_PATH = re.compile(r"https://code\.visualstudio\.com[^\s\"'\)\]`>\\]*")


def _clean_text(s: str, app_name: str, docs_url: str) -> str:
    if "--vscode-" in s or "vscode://" in s or "vscode-webview" in s or "vscode-file" in s:
        return s
    s2 = PAT_DOC_PATH.sub(docs_url, s)
    s2 = PAT_DOC_URL.sub(docs_url, s2)
    s2 = PAT_BRAND.sub(app_name, s2)
    return s2


def rebrand_nls_json(root: str, app_name: str, docs_url: str, subdirs=None) -> int:
    changed_files = 0
    for sub in (subdirs or [os.path.join("extensions"), os.path.join(".build", "extensions")]):
        ext_dir = os.path.join(root, sub)
        if not os.path.isdir(ext_dir):
            continue
        for dp, ds, fs in os.walk(ext_dir):
            ds[:] = [d for d in ds if d not in ("node_modules", ".git", "out")]
            for fn in fs:
                if not (fn == "package.nls.json" or (fn.startswith("package.nls.") and fn.endswith(".json"))):
                    continue
                fp = os.path.join(dp, fn)
                try:
                    raw = open(fp, "r", encoding="utf-8").read()
                    data = json.loads(raw)
                except Exception:
                    continue
                if not isinstance(data, dict):
                    continue
                changed = False
                for k, v in list(data.items()):
                    if isinstance(v, str):
                        nv = _clean_text(v, app_name, docs_url)
                        if nv != v:
                            data[k] = nv
                            changed = True
                if changed:
                    with open(fp, "w", encoding="utf-8", newline="\n") as f:
                        json.dump(data, f, ensure_ascii=False, indent="\t")
                        f.write("\n")
                    changed_files += 1
    return changed_files


def _transform_localize_calls(src: str, app_name: str, docs_url: str) -> str:
    """Walk TypeScript source preserving syntax, replacing brand strings ONLY
    inside string literal arguments >= arg index 1 of localize()/localize2()."""
    if "Visual Studio Code" not in src and "VSCodium" not in src and "VS Code" not in src and "VS code" not in src and "code.visualstudio.com" not in src:
        return src

    out = []
    i = 0
    n = len(src)
    loc_re = re.compile(r"\blocalize2?\s*\(")

    while i < n:
        m = loc_re.search(src, i)
        if not m:
            out.append(src[i:])
            break
        out.append(src[i:m.end()])
        pos = m.end()
        depth = 1
        arg_idx = 0
        last_copy = pos

        while pos < n and depth > 0:
            ch = src[pos]
            if ch in ("'", '"'):
                quote = ch
                lit_start = pos
                pos += 1
                while pos < n:
                    c2 = src[pos]
                    if c2 == "\\":
                        pos += 2
                        continue
                    if c2 == quote:
                        pos += 1
                        break
                    pos += 1
                if arg_idx >= 1 and depth == 1:
                    inner = src[lit_start + 1:pos - 1]
                    new_inner = _clean_text(inner, app_name, docs_url)
                    if new_inner != inner:
                        out.append(src[last_copy:lit_start + 1])
                        out.append(new_inner)
                        last_copy = pos - 1
                continue
            elif ch == "`":
                pos += 1
                while pos < n:
                    c2 = src[pos]
                    if c2 == "\\":
                        pos += 2
                        continue
                    if c2 == "`":
                        pos += 1
                        break
                    pos += 1
                continue
            elif ch == "/" and pos + 1 < n and src[pos + 1] == "/":
                nl = src.find("\n", pos)
                pos = n if nl < 0 else nl + 1
                continue
            elif ch == "/" and pos + 1 < n and src[pos + 1] == "*":
                end_c = src.find("*/", pos + 2)
                pos = n if end_c < 0 else end_c + 2
                continue
            elif ch == "(" or ch == "{" or ch == "[":
                depth += 1
            elif ch == ")" or ch == "}" or ch == "]":
                depth -= 1
                if depth == 0:
                    pos += 1
                    break
            elif ch == "," and depth == 1:
                arg_idx += 1
            pos += 1

        out.append(src[last_copy:pos])
        i = pos

    return "".join(out)


def rebrand_ts_sources(root: str, app_name: str, docs_url: str) -> int:
    changed = 0
    src_root = os.path.join(root, "src", "vs")
    if not os.path.isdir(src_root):
        return 0
    for dp, ds, fs in os.walk(src_root):
        ds[:] = [d for d in ds if d not in ("test", "tests", "node_modules")]
        for fn in fs:
            if not fn.endswith(".ts") or fn.endswith(".d.ts"):
                continue
            fp = os.path.join(dp, fn)
            try:
                raw = open(fp, "r", encoding="utf-8").read()
            except Exception:
                continue
            new_src = _transform_localize_calls(raw, app_name, docs_url)
            if new_src != raw:
                with open(fp, "w", encoding="utf-8", newline="\n") as f:
                    f.write(new_src)
                changed += 1
    return changed


def main():
    root = os.getcwd()
    app_name = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].strip() else "FondPeace Studio"
    gh_repo = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2].strip() else "jastfan/Fondpeace-studio"
    mode = sys.argv[3] if len(sys.argv) > 3 else "all"
    docs_url = f"https://github.com/{gh_repo}#readme"
    if mode == "built":
        j_cnt = rebrand_nls_json(root, app_name, docs_url, subdirs=[os.path.join(".build", "extensions")])
        print(f"rebrand_nls (built): updated {j_cnt} package.nls*.json file(s)")
        return
    j_cnt = rebrand_nls_json(root, app_name, docs_url)
    t_cnt = rebrand_ts_sources(root, app_name, docs_url)
    print(f"rebrand_nls: updated {j_cnt} package.nls*.json file(s) and {t_cnt} TypeScript localize() file(s)")


if __name__ == "__main__":
    main()
