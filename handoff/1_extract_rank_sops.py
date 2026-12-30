import io
p="app/services/copilot.py"
s=io.open(p,encoding="utf-8",newline="").read()
nl="\r\n" if "\r\n" in s else "\n"
s=s.replace("\r\n","\n")
a=s.index("    # BM25 retrieval across SOP corpus"); b=s.index("    direct_sop_hit = bool(scored_docs")
s=s[:a]+"    ranked_sops = rank_sops(message, sops)\n    matched_sops = [doc for _, doc in ranked_sops]\n"+s[b:]
s=s.replace("direct_sop_hit = bool(scored_docs and scored_docs[0][0] >= 3.0)","direct_sop_hit = bool(ranked_sops and ranked_sops[0][0] >= 3.0)")
s=s.replace('''    q_alnum = re.sub(r"[^a-z0-9]", "", q_lower)
    q_tokens = set(_tokenize(message))
''','''    q_tokens = set(_tokenize(message))
''',1)
fn='''def rank_sops(query: str, sops: List[Dict[str, Any]]) -> List[Tuple[float, Dict[str, Any]]]:
    """Matching SOP clauses as (score, clause), best first; clauses that share no term with the query are dropped.

    BM25 (k1=1.5, b=0.75) with boosts for document codes and keywords. At most two clauses of one document
    come first; any further clauses of that document follow at the end.
    """
    q_lower = query.lower().strip()
    q_alnum = re.sub(r"[^a-z0-9]", "", q_lower)
    q_tokens = set(_tokenize(query))
    n_docs = max(1, len(sops))
    doc_freq: Counter[str] = Counter()
    doc_term_counts: List[Counter[str]] = []
    for doc in sops:
        counts = Counter(
            _tokenize(
                f"{doc['doc_code']} {doc['title']} {doc['title']} {doc['clause']} {doc['excerpt']} {' '.join(doc['keywords'])}"
            )
        )
        doc_term_counts.append(counts)
        doc_freq.update(counts.keys())
    doc_lengths = [max(1, sum(counts.values())) for counts in doc_term_counts]
    avg_dl = sum(doc_lengths) / n_docs

    k1, b = 1.5, 0.75
    scored: List[Tuple[float, Dict[str, Any]]] = []
    for doc, counts, dl in zip(sops, doc_term_counts, doc_lengths):
        score = 0.0
        doc_code_low = doc["doc_code"].lower()
        doc_code_alnum = re.sub(r"[^a-z0-9]", "", doc_code_low)
        if doc_code_low in q_lower or (doc_code_alnum and doc_code_alnum in q_alnum):
            score += 6.0
        for kw in doc.get("keywords", []):
            kw_low = kw.lower()
            if kw_low and kw_low in q_lower:
                score += 1.5
        for tok in q_tokens:
            tf = counts.get(tok, 0)
            if tf > 0:
                df = doc_freq[tok]
                idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))
                denom = tf + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
                score += idf * ((tf * (k1 + 1.0)) / denom)
        if score > 0:
            scored.append((score, doc))
    scored.sort(key=lambda item: item[0], reverse=True)

    first: List[Tuple[float, Dict[str, Any]]] = []
    overflow: List[Tuple[float, Dict[str, Any]]] = []
    per_doc: Counter[str] = Counter()
    for item in scored:
        code = item[1]["doc_code"]
        per_doc[code] += 1
        (first if per_doc[code] <= 2 else overflow).append(item)
    return first + overflow


'''
s=s.replace("def _run_grounded_copilot(",fn+"def _run_grounded_copilot(",1)
io.open(p,"w",encoding="utf-8",newline="").write(s.replace("\n",nl))
