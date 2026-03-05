#!/usr/bin/env python3
"""Build a Three.js force-graph JSON from GitHub repositories.

Pipeline:
1) Fetch public repos for a GitHub username.
2) Fetch each README and metadata.
3) Encode READMEs with sentence-transformers.
4) Compute cosine similarity graph.
5) Export graph JSON (nodes + links) for frontend visualization.
"""

from __future__ import annotations

import argparse
import base64
import json
import math
import os
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import requests
from sentence_transformers import SentenceTransformer
from sklearn.metrics.pairwise import cosine_similarity

GITHUB_API = "https://api.github.com"

LANG_COLORS = {
    "Python": "#4caf50",
    "TypeScript": "#2f6feb",
    "JavaScript": "#f7df1e",
    "Go": "#00add8",
    "Rust": "#dea584",
    "Java": "#f89820",
    "C++": "#4f5d95",
    "C": "#555555",
    "HTML": "#e34f26",
    "CSS": "#563d7c",
    "Shell": "#89e051",
    "Jupyter Notebook": "#da5b0b",
}


@dataclass
class RepoRecord:
    name: str
    full_name: str
    html_url: str
    language: str
    stars: int
    forks: int
    open_issues: int
    watchers: int
    size_kb: int
    readme: str


def _headers(token: Optional[str]) -> Dict[str, str]:
    headers = {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def fetch_repositories(username: str, token: Optional[str], max_repos: Optional[int]) -> List[Dict[str, Any]]:
    repos: List[Dict[str, Any]] = []
    page = 1
    headers = _headers(token)

    while True:
        url = f"{GITHUB_API}/users/{username}/repos"
        params = {
            "per_page": 100,
            "page": page,
            "type": "public",
            "sort": "updated",
        }
        response = requests.get(url, headers=headers, params=params, timeout=30)
        response.raise_for_status()
        data = response.json()
        if not data:
            break

        repos.extend(data)
        if max_repos is not None and len(repos) >= max_repos:
            repos = repos[:max_repos]
            break
        page += 1

    return repos


def fetch_readme(owner: str, repo: str, token: Optional[str]) -> str:
    headers = _headers(token)
    url = f"{GITHUB_API}/repos/{owner}/{repo}/readme"
    response = requests.get(url, headers=headers, timeout=30)

    if response.status_code == 404:
        return ""

    if response.status_code == 403:
        # Preserve useful output while rate limited.
        return ""

    response.raise_for_status()
    payload = response.json()

    content = payload.get("content", "")
    encoding = payload.get("encoding", "base64")

    if not content:
        return ""

    if encoding == "base64":
        decoded = base64.b64decode(content)
        return decoded.decode("utf-8", errors="ignore")

    return str(content)


def repo_to_record(repo: Dict[str, Any], readme: str) -> RepoRecord:
    return RepoRecord(
        name=repo.get("name", "unknown"),
        full_name=repo.get("full_name", "unknown/unknown"),
        html_url=repo.get("html_url", ""),
        language=repo.get("language") or "Unknown",
        stars=int(repo.get("stargazers_count", 0) or 0),
        forks=int(repo.get("forks_count", 0) or 0),
        open_issues=int(repo.get("open_issues_count", 0) or 0),
        watchers=int(repo.get("watchers_count", 0) or 0),
        size_kb=int(repo.get("size", 0) or 0),
        readme=readme,
    )


def encode_readmes(records: List[RepoRecord], model_name: str) -> np.ndarray:
    docs = [
        (r.readme.strip() or f"Repository {r.full_name}. Language: {r.language}. Stars: {r.stars}.")[:12000]
        for r in records
    ]

    model = SentenceTransformer(model_name)
    embeddings = model.encode(docs, convert_to_numpy=True, normalize_embeddings=True)
    return embeddings


def compute_edges(sim_matrix: np.ndarray, threshold: float, top_k: int) -> List[Tuple[int, int, float]]:
    n = sim_matrix.shape[0]
    pair_map: Dict[Tuple[int, int], float] = {}

    for i in range(n):
        sims = [(j, float(sim_matrix[i, j])) for j in range(n) if j != i]
        sims.sort(key=lambda item: item[1], reverse=True)

        for j, score in sims[:top_k]:
            if score < threshold:
                continue
            a, b = sorted((i, j))
            pair_map[(a, b)] = max(score, pair_map.get((a, b), -1.0))

    # Also include all strong pairs above threshold.
    for i in range(n):
        for j in range(i + 1, n):
            score = float(sim_matrix[i, j])
            if score >= threshold:
                pair_map[(i, j)] = max(score, pair_map.get((i, j), -1.0))

    return [(a, b, round(score, 4)) for (a, b), score in sorted(pair_map.items(), key=lambda kv: kv[1], reverse=True)]


def project_embeddings_3d(embeddings: np.ndarray) -> np.ndarray:
    if embeddings.shape[0] == 1:
        return np.array([[0.0, 0.0, 0.0]], dtype=float)

    centered = embeddings - embeddings.mean(axis=0, keepdims=True)
    _, _, vt = np.linalg.svd(centered, full_matrices=False)
    basis = vt[:3].T
    coords = centered @ basis

    max_abs = np.max(np.abs(coords))
    if max_abs > 0:
        coords = coords / max_abs * 8.0

    if coords.shape[1] < 3:
        pad = np.zeros((coords.shape[0], 3 - coords.shape[1]), dtype=float)
        coords = np.concatenate([coords, pad], axis=1)

    return coords[:, :3]


def node_size(rec: RepoRecord) -> float:
    popularity = rec.stars * 2 + rec.forks + rec.watchers * 0.5
    complexity_hint = min(5.0, len(rec.readme) / 5000.0)
    return round(4.0 + math.log1p(max(1.0, popularity)) * 1.7 + complexity_hint, 3)


def node_color(language: str) -> str:
    return LANG_COLORS.get(language, "#8aa4ff")


def build_graph_json(
    username: str,
    records: List[RepoRecord],
    embeddings: np.ndarray,
    edges: List[Tuple[int, int, float]],
    similarity_threshold: float,
    model_name: str,
) -> Dict[str, Any]:
    coords = project_embeddings_3d(embeddings)

    nodes = []
    for idx, rec in enumerate(records):
        nodes.append(
            {
                "id": rec.full_name,
                "label": rec.name,
                "fullName": rec.full_name,
                "url": rec.html_url,
                "language": rec.language,
                "stars": rec.stars,
                "forks": rec.forks,
                "watchers": rec.watchers,
                "openIssues": rec.open_issues,
                "size": node_size(rec),
                "color": node_color(rec.language),
                "readmeLength": len(rec.readme),
                "x": round(float(coords[idx, 0]), 4),
                "y": round(float(coords[idx, 1]), 4),
                "z": round(float(coords[idx, 2]), 4),
            }
        )

    links = []
    for a, b, weight in edges:
        links.append(
            {
                "source": records[a].full_name,
                "target": records[b].full_name,
                "weight": weight,
                "color": "#6ff2c7" if weight >= 0.65 else "#4ea5ff",
            }
        )

    return {
        "metadata": {
            "username": username,
            "repoCount": len(records),
            "edgeCount": len(links),
            "model": model_name,
            "similarityThreshold": similarity_threshold,
            "generatedAt": int(time.time()),
        },
        "nodes": nodes,
        "links": links,
    }


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build GitHub portfolio force-graph JSON")
    parser.add_argument("--username", required=True, help="GitHub username")
    parser.add_argument(
        "--output",
        default="frontend/public/data/portfolio_graph.json",
        help="Output JSON path",
    )
    parser.add_argument("--token", default=os.getenv("GITHUB_TOKEN"), help="GitHub token (optional)")
    parser.add_argument("--model", default="all-MiniLM-L6-v2", help="Sentence-Transformer model name")
    parser.add_argument("--threshold", type=float, default=0.45, help="Similarity threshold for edges")
    parser.add_argument("--top-k", type=int, default=4, help="Minimum top-K links per node")
    parser.add_argument("--max-repos", type=int, default=None, help="Optional cap on repositories")
    return parser.parse_args()


def main() -> None:
    args = parse_args()

    repos = fetch_repositories(args.username, args.token, args.max_repos)
    if not repos:
        raise RuntimeError(f"No public repositories found for user '{args.username}'")

    records: List[RepoRecord] = []
    for repo in repos:
        owner = repo.get("owner", {}).get("login", args.username)
        name = repo.get("name", "")
        readme = fetch_readme(owner, name, args.token)
        records.append(repo_to_record(repo, readme))

    embeddings = encode_readmes(records, args.model)
    sim_matrix = cosine_similarity(embeddings)
    edges = compute_edges(sim_matrix, args.threshold, args.top_k)

    graph = build_graph_json(
        username=args.username,
        records=records,
        embeddings=embeddings,
        edges=edges,
        similarity_threshold=args.threshold,
        model_name=args.model,
    )

    output_path = args.output
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as file:
        json.dump(graph, file, indent=2)

    print(
        f"Generated {output_path} with {len(graph['nodes'])} nodes and {len(graph['links'])} links"
    )


if __name__ == "__main__":
    main()
