# Quantum Git Commands

This file contains copy-paste commands to run Quantum Git locally on macOS.

## 1) First-time setup (root)

```bash
cd /Users/prachyatmisra/Documents/quantum-git
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -r requirements-portfolio.txt
```

## 2) Build static portfolio graph JSON (optional but useful)

```bash
cd /Users/prachyatmisra/Documents/quantum-git
source .venv/bin/activate
python tools/build_portfolio_graph.py --username <github_username> --output frontend/public/data/portfolio_graph.json --threshold 0.45 --top-k 4
```

Example:

```bash
python tools/build_portfolio_graph.py --username octocat --output frontend/public/data/portfolio_graph.json
```

## 3) Run backend API + socket server

Recommended command (unified backend):

```bash
cd /Users/prachyatmisra/Documents/quantum-git
source .venv/bin/activate
PORT=5050 python app.py
```

Notes:
- `5050` is recommended on macOS because port `5000` can be occupied by AirPlay/AirTunes.
- This backend provides socket sync and `/api/github/<username>` endpoints used by the portfolio graph panel.

## 4) Run frontend (Vite)

```bash
cd /Users/prachyatmisra/Documents/quantum-git/frontend
npm install
npm run dev
```

Open:
- `http://localhost:3000`

## 5) Production frontend build

```bash
cd /Users/prachyatmisra/Documents/quantum-git/frontend
npm run build
npm run preview
```

## 6) Optional env vars for frontend

If you want explicit API/socket endpoints, run Vite with these:

```bash
cd /Users/prachyatmisra/Documents/quantum-git/frontend
VITE_SOCKET_URL=http://127.0.0.1:5050 VITE_API_URL=http://127.0.0.1:5050 npm run dev
```

## 7) Quick full run order

In Terminal A:

```bash
cd /Users/prachyatmisra/Documents/quantum-git
source .venv/bin/activate
PORT=5050 python app.py
```

In Terminal B:

```bash
cd /Users/prachyatmisra/Documents/quantum-git/frontend
npm install
npm run dev
```

In Terminal C (optional static graph refresh):

```bash
cd /Users/prachyatmisra/Documents/quantum-git
source .venv/bin/activate
python tools/build_portfolio_graph.py --username <github_username>
```
