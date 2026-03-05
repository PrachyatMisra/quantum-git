# GitHub Portfolio Graph Pipeline

This pipeline builds a force-graph JSON from a GitHub user's public repositories and integrates with the frontend `Portfolio View`.

## 1) Install portfolio pipeline dependencies

```bash
source /Users/prachyatmisra/nin_env/bin/activate
cd /Users/prachyatmisra/Documents/quantum-git
pip install -r requirements-portfolio.txt
```

## 2) Generate graph JSON

```bash
source /Users/prachyatmisra/nin_env/bin/activate
cd /Users/prachyatmisra/Documents/quantum-git
python tools/build_portfolio_graph.py \
  --username YOUR_GITHUB_USERNAME \
  --output frontend/public/data/portfolio_graph.json \
  --threshold 0.45 \
  --top-k 4
```

Optional private rate-limit relief:

```bash
export GITHUB_TOKEN=ghp_xxx
python tools/build_portfolio_graph.py --username YOUR_GITHUB_USERNAME
```

## Output format

The script outputs JSON:

- `nodes[]`: includes `id`, `label`, `language`, `size`, `color`, `x`, `y`, `z`, metrics
- `links[]`: includes `source`, `target`, `weight`, `color`

This shape is compatible with Three.js force-graph style rendering and is consumed by `frontend/src/components/PortfolioForceGraph.jsx`.

## Frontend mode

In the UI, use the status-bar toggle:

- `Portfolio View` -> renders repo graph
- `Quantum View` -> renders the split-lobe multi-window atom system
