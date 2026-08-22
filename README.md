# Quantum Git

> Quantum-Inspired Git Intelligence, Commit Risk Analysis, and Portfolio Graph Visualization Platform.

---

## ⚡ Overview

**Quantum Git** is an open-source analytics engine and visualization tool that models software development velocity, commit risk factors, and developer portfolio topologies. Combining a high-performance Python/Flask/Socket.IO backend with a modern Vite + React interactive visualization layer, Quantum Git enables deep inspection of repository graphs, branch health, and collaborative code dynamics.

---

## 🌟 Key Features

- **Quantum-Inspired Graph Optimization**: Analyzes repository commit graphs and similarity networks with graph traversal and clustering heuristics.
- **Dynamic Portfolio Graph Generator**: Ingests GitHub user profiles and automatically constructs interactive skill, repository, and language correlation networks (`tools/build_portfolio_graph.py`).
- **Real-Time WebSocket State Sync**: Bi-directional event synchronization between client and backend via Socket.IO.
- **Interactive Visualizer**: 3D and 2D force-directed layout rendering repository dependencies and commit histories.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    subgraph Frontend ["React 18 + Vite Frontend"]
        A[Portfolio Graph View] --> B[Socket.IO Client]
        C[Repo Analytics Pane] --> B
    end

    subgraph Backend ["Python Backend (app.py)"]
        B <-->|WebSockets & REST| D[Flask / Socket.IO Server]
        D --> E[GitHub Ingest Tool]
        D --> F[Quantum Graph Engine]
    end
```

---

## 📋 Prerequisites

- **Python**: 3.9+
- **Node.js**: 18+ and npm
- **GitHub Token** *(optional)*: For higher rate limits when generating large portfolio graphs

---

## 🚀 Quick Start

### 1. Backend Setup

```bash
git clone https://github.com/PrachyatMisra/quantum-git.git
cd quantum-git

# Virtual environment
python3 -m venv .venv
source .venv/bin/activate

# Install requirements
pip install -r requirements.txt
pip install -r requirements-portfolio.txt

# Start backend server on port 5050 (avoids macOS AirPlay port 5000 conflict)
PORT=5050 python app.py
```

### 2. Frontend Setup

In a second terminal:

```bash
cd quantum-git/frontend
npm install
npm run dev
```

Open `http://localhost:3000` (or the port Vite outputs) in your browser.

---

## 📊 Generating Portfolio Graphs

To construct a static portfolio graph for any GitHub user:

```bash
python tools/build_portfolio_graph.py --username <github_username> --output frontend/public/data/portfolio_graph.json --threshold 0.45 --top-k 4
```

---

## 🔒 Security & Privacy

- API keys and tokens should be set in `.env` and never committed to source control.
- Socket communication is bound to local interface (`127.0.0.1`) by default.

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
