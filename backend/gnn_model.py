#!/usr/bin/env python3
# pyright: reportMissingImports=false, reportAttributeAccessIssue=false, reportCallIssue=false, reportArgumentType=false, reportPossiblyUnboundVariable=false, reportOptionalMemberAccess=false
"""
Graph Neural Network for Particle Physics
Learns particle interaction patterns from embeddings
"""

import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np
from typing import List, Dict, Tuple, Optional

# Check if torch_geometric is available
try:
    from torch_geometric.nn import GCNConv, GATConv, MessagePassing
    from torch_geometric.data import Data, Batch
    HAS_TORCH_GEOMETRIC = True
except ImportError:
    HAS_TORCH_GEOMETRIC = False
    print("⚠️  torch_geometric not found, using fallback GNN")

class FallbackGNN(nn.Module):
    """Fallback GNN implementation without torch_geometric"""
    
    def __init__(self, input_dim: int = 16, hidden_dim: int = 64, output_dim: int = 3):
        super().__init__()
        
        self.node_encoder = nn.Sequential(
            nn.Linear(input_dim, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim)
        )
        
        self.edge_network = nn.Sequential(
            nn.Linear(hidden_dim * 2, hidden_dim),
            nn.ReLU(),
            nn.Linear(hidden_dim, hidden_dim)
        )
        
        self.force_decoder = nn.Sequential(
            nn.Linear(hidden_dim, hidden_dim // 2),
            nn.ReLU(),
            nn.Linear(hidden_dim // 2, output_dim)
        )
        
    def forward(self, node_features: torch.Tensor, edge_index: torch.Tensor) -> torch.Tensor:
        # Encode nodes
        h = self.node_encoder(node_features)
        
        # Message passing
        num_nodes = h.shape[0]
        messages = torch.zeros_like(h)
        
        for i in range(edge_index.shape[1]):
            src, dst = edge_index[0, i], edge_index[1, i]
            edge_features = torch.cat([h[src], h[dst]], dim=-1)
            message = self.edge_network(edge_features)
            messages[dst] += message
        
        # Update and decode
        h = h + messages
        forces = self.force_decoder(h)
        
        return forces


if HAS_TORCH_GEOMETRIC:
    class ParticleInteractionLayer(MessagePassing):
        """Custom message passing layer for particle interactions"""
        
        def __init__(self, in_channels: int, out_channels: int):
            super().__init__(aggr='add')
            
            self.lin_msg = nn.Linear(in_channels * 2, out_channels)
            self.lin_update = nn.Linear(in_channels + out_channels, out_channels)
            
        def forward(self, x: torch.Tensor, edge_index: torch.Tensor, 
                    edge_attr: Optional[torch.Tensor] = None) -> torch.Tensor:
            return self.propagate(edge_index, x=x, edge_attr=edge_attr)
        
        def message(self, x_i: torch.Tensor, x_j: torch.Tensor, 
                    edge_attr: Optional[torch.Tensor]) -> torch.Tensor:
            # Compute message from j to i
            msg = torch.cat([x_i, x_j], dim=-1)
            return F.relu(self.lin_msg(msg))
        
        def update(self, aggr_out: torch.Tensor, x: torch.Tensor) -> torch.Tensor:
            # Update node features
            combined = torch.cat([x, aggr_out], dim=-1)
            return F.relu(self.lin_update(combined))

    class FullGNN(nn.Module):
        """Full GNN with torch_geometric"""
        
        def __init__(self, input_dim: int = 16, hidden_dim: int = 64, output_dim: int = 3):
            super().__init__()
            
            self.encoder = nn.Linear(input_dim, hidden_dim)
            
            self.conv1 = GATConv(hidden_dim, hidden_dim, heads=4, concat=False)
            self.conv2 = ParticleInteractionLayer(hidden_dim, hidden_dim)
            self.conv3 = GCNConv(hidden_dim, hidden_dim)
            
            self.force_head = nn.Sequential(
                nn.Linear(hidden_dim, hidden_dim // 2),
                nn.ReLU(),
                nn.Linear(hidden_dim // 2, output_dim)
            )
            
            self.energy_head = nn.Sequential(
                nn.Linear(hidden_dim, hidden_dim // 2),
                nn.ReLU(),
                nn.Linear(hidden_dim // 2, 1)
            )
        
        def forward(self, x: torch.Tensor, edge_index: torch.Tensor) -> Tuple[torch.Tensor, torch.Tensor]:
            h = F.relu(self.encoder(x))
            
            h = F.relu(self.conv1(h, edge_index))
            h = F.relu(self.conv2(h, edge_index))
            h = F.relu(self.conv3(h, edge_index))
            
            forces = self.force_head(h)
            energies = self.energy_head(h)
            
            return forces, energies


class ParticleGNN:
    """
    GNN-based particle physics engine
    Uses learned interactions instead of hand-coded forces
    """
    
    def __init__(self, embedding_dim: int = 384):
        self.device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
        print(f"🧠 GNN using device: {self.device}")
        
        # Input: [x, y, z, vx, vy, vz, mass, charge, complexity, embedding...]
        self.input_dim = 9 + min(embedding_dim, 7)  # Cap embedding contribution
        
        if HAS_TORCH_GEOMETRIC:
            self.model = FullGNN(
                input_dim=self.input_dim,
                hidden_dim=64,
                output_dim=3
            ).to(self.device)
        else:
            self.model = FallbackGNN(
                input_dim=self.input_dim,
                hidden_dim=64,
                output_dim=3
            ).to(self.device)
        
        self.optimizer = torch.optim.Adam(self.model.parameters(), lr=0.001)
        self.model.eval()
        
        # Initialize with pre-trained weights or random
        self._initialize_weights()
    
    def _initialize_weights(self):
        """Initialize weights for physics-like behavior"""
        for name, param in self.model.named_parameters():
            if 'weight' in name:
                nn.init.xavier_uniform_(param)
            elif 'bias' in name:
                nn.init.zeros_(param)
    
    def _particles_to_tensor(self, particles: List[Dict]) -> Tuple[torch.Tensor, torch.Tensor]:
        """Convert particle list to graph tensors"""
        n = len(particles)
        
        # Build node features
        features = []
        for p in particles:
            pos = p.get('position', [0, 0, 0])
            vel = p.get('velocity', [0, 0, 0])
            
            feat = [
                pos[0] / 500,  # Normalize position
                pos[1] / 500,
                pos[2] / 500 if len(pos) > 2 else 0,
                vel[0] / 10,   # Normalize velocity
                vel[1] / 10,
                vel[2] / 10 if len(vel) > 2 else 0,
                p.get('mass', 1.0),
                p.get('charge', 0.0),
                p.get('complexity_score', 0.5)
            ]
            
            # Add embedding if available (truncated)
            embedding = p.get('embedding', [0] * 7)
            feat.extend(embedding[:7])
            
            features.append(feat)
        
        # Pad features to input_dim
        features = np.array(features)
        if features.shape[1] < self.input_dim:
            padding = np.zeros((n, self.input_dim - features.shape[1]))
            features = np.concatenate([features, padding], axis=1)
        
        x = torch.tensor(features, dtype=torch.float32, device=self.device)
        
        # Build fully connected edge index
        edge_index = []
        for i in range(n):
            for j in range(n):
                if i != j:
                    edge_index.append([i, j])
        
        if edge_index:
            edge_index = torch.tensor(edge_index, dtype=torch.long, device=self.device).T
        else:
            edge_index = torch.zeros((2, 0), dtype=torch.long, device=self.device)
        
        return x, edge_index
    
    def compute_forces(self, particles: List[Dict]) -> np.ndarray:
        """Compute forces for all particles using GNN"""
        if len(particles) < 2:
            return np.zeros((len(particles), 3))
        
        with torch.no_grad():
            x, edge_index = self._particles_to_tensor(particles)
            
            if HAS_TORCH_GEOMETRIC:
                forces, energies = self.model(x, edge_index)
            else:
                forces = self.model(x, edge_index)
            
            # Add some physics priors
            forces = forces.cpu().numpy()
            
            # Apply damping and scaling
            forces = forces * 10  # Scale forces
            
            # Add random quantum fluctuations
            fluctuations = np.random.randn(*forces.shape) * 0.1
            forces += fluctuations
            
            return forces
    
    def compute_entanglement_strength(
        self, 
        particles1: List[Dict], 
        particles2: List[Dict]
    ) -> float:
        """Compute quantum entanglement strength between particle groups"""
        if not particles1 or not particles2:
            return 0.0
        
        # Use embedding similarity
        embeddings1 = np.array([
            p.get('embedding', np.zeros(7))[:7] 
            for p in particles1
        ]).mean(axis=0)
        
        embeddings2 = np.array([
            p.get('embedding', np.zeros(7))[:7] 
            for p in particles2
        ]).mean(axis=0)
        
        # Cosine similarity
        norm1 = np.linalg.norm(embeddings1)
        norm2 = np.linalg.norm(embeddings2)
        
        if norm1 > 0 and norm2 > 0:
            similarity = np.dot(embeddings1, embeddings2) / (norm1 * norm2)
            return float((similarity + 1) / 2)  # Map to [0, 1]
        
        return 0.5
    
    def train_step(self, particles: List[Dict], target_forces: np.ndarray):
        """Train GNN on observed particle behavior"""
        self.model.train()
        
        x, edge_index = self._particles_to_tensor(particles)
        target = torch.tensor(target_forces, dtype=torch.float32, device=self.device)
        
        self.optimizer.zero_grad()
        
        if HAS_TORCH_GEOMETRIC:
            pred_forces, _ = self.model(x, edge_index)
        else:
            pred_forces = self.model(x, edge_index)
        
        loss = F.mse_loss(pred_forces, target)
        loss.backward()
        self.optimizer.step()
        
        self.model.eval()
        return loss.item()