#!/usr/bin/env python3
# pyright: reportMissingImports=false, reportAttributeAccessIssue=false, reportCallIssue=false, reportArgumentType=false, reportPossiblyUnboundVariable=false, reportOptionalMemberAccess=false
"""
Particle Engine: Core physics simulation for quantum particles
"""

import numpy as np
from dataclasses import dataclass, field
from typing import List, Dict, Optional, Tuple
import time

@dataclass
class Particle:
    """Represents a single quantum particle"""
    id: str
    position: np.ndarray  # [x, y, z]
    velocity: np.ndarray  # [vx, vy, vz]
    mass: float = 1.0
    charge: float = 0.0
    
    # Visual properties
    color: np.ndarray = field(default_factory=lambda: np.array([0.2, 0.8, 0.4]))
    glow_intensity: float = 1.0
    vibration: float = 0.0
    
    # Code-related properties
    code_embedding: Optional[np.ndarray] = None
    complexity_score: float = 0.0
    module_name: str = ""
    
    def to_dict(self) -> Dict:
        return {
            'id': self.id,
            'position': self.position.tolist(),
            'velocity': self.velocity.tolist(),
            'mass': self.mass,
            'charge': self.charge,
            'color': self.color.tolist(),
            'glow_intensity': self.glow_intensity,
            'vibration': self.vibration,
            'complexity_score': self.complexity_score,
            'module_name': self.module_name
        }
    
    @classmethod
    def from_dict(cls, data: Dict) -> 'Particle':
        return cls(
            id=data['id'],
            position=np.array(data['position']),
            velocity=np.array(data.get('velocity', [0, 0, 0])),
            mass=data.get('mass', 1.0),
            charge=data.get('charge', 0.0),
            color=np.array(data.get('color', [0.2, 0.8, 0.4])),
            glow_intensity=data.get('glow_intensity', 1.0),
            vibration=data.get('vibration', 0.0),
            complexity_score=data.get('complexity_score', 0.0),
            module_name=data.get('module_name', '')
        )

class ParticleEngine:
    """Physics simulation engine for particles"""
    
    def __init__(self):
        self.particles: Dict[str, Particle] = {}
        self.dt = 1/60  # Time step (60 FPS)
        self.damping = 0.98  # Velocity damping
        
        # Force constants
        self.gravity_constant = 0.5
        self.repulsion_constant = 50.0
        self.bond_strength = 2.0
        self.bond_distance = 100.0
        
    def add_particle(self, particle: Particle):
        self.particles[particle.id] = particle
    
    def remove_particle(self, particle_id: str):
        if particle_id in self.particles:
            del self.particles[particle_id]
    
    def compute_forces(self, particles: List[Particle]) -> Dict[str, np.ndarray]:
        """Compute all forces acting on particles"""
        forces = {p.id: np.zeros(3) for p in particles}
        
        for i, p1 in enumerate(particles):
            for p2 in particles[i+1:]:
                # Calculate distance vector
                r = p2.position - p1.position
                dist = np.linalg.norm(r)
                
                if dist < 0.1:  # Prevent division by zero
                    continue
                
                r_hat = r / dist  # Unit vector
                
                # Gravitational attraction (based on embeddings similarity)
                if p1.code_embedding is not None and p2.code_embedding is not None:
                    similarity = np.dot(p1.code_embedding, p2.code_embedding)
                    gravity = self.gravity_constant * similarity * p1.mass * p2.mass / (dist ** 2)
                else:
                    gravity = self.gravity_constant * p1.mass * p2.mass / (dist ** 2)
                
                # Short-range repulsion
                if dist < 50:
                    repulsion = -self.repulsion_constant / (dist ** 2)
                else:
                    repulsion = 0
                
                # Quantum bond force (spring-like when close)
                if dist < self.bond_distance:
                    bond_force = self.bond_strength * (dist - self.bond_distance * 0.5)
                else:
                    bond_force = 0
                
                # Total force
                total_force = (gravity + repulsion + bond_force) * r_hat
                
                forces[p1.id] += total_force
                forces[p2.id] -= total_force  # Newton's third law
        
        return forces
    
    def step(self, particles: List[Particle]) -> List[Particle]:
        """Advance simulation by one time step"""
        forces = self.compute_forces(particles)
        
        for particle in particles:
            # Update velocity
            acceleration = forces[particle.id] / particle.mass
            particle.velocity += acceleration * self.dt
            particle.velocity *= self.damping
            
            # Update position
            particle.position += particle.velocity * self.dt
            
            # Update vibration based on complexity
            if particle.complexity_score > 0.7:
                particle.vibration = 0.5 + 0.5 * np.sin(time.time() * 10)
                particle.color = np.array([0.8, 0.2, 0.2])  # Red for complex
            elif particle.complexity_score < 0.3:
                particle.vibration = 0.1
                particle.color = np.array([0.2, 0.8, 0.4])  # Green for clean
            else:
                particle.vibration = 0.3
                particle.color = np.array([0.8, 0.8, 0.2])  # Yellow for medium
        
        return particles
    
    def create_entanglement_particles(
        self,
        window1_pos: Dict,
        window2_pos: Dict,
        strength: float
    ) -> List[Dict]:
        """Create visual particles for entanglement bond"""
        # Calculate bond midpoint
        mid_x = (window1_pos['x'] + window2_pos['x']) / 2
        mid_y = (window1_pos['y'] + window2_pos['y']) / 2
        
        # Generate particles along the bond
        num_particles = int(10 * strength)
        bond_particles = []
        
        for i in range(num_particles):
            t = i / max(num_particles - 1, 1)
            
            # Interpolate position
            x = window1_pos['x'] + t * (window2_pos['x'] - window1_pos['x'])
            y = window1_pos['y'] + t * (window2_pos['y'] - window1_pos['y'])
            
            # Add some oscillation
            offset = 10 * np.sin(time.time() * 5 + i * 0.5) * strength
            
            bond_particles.append({
                'position': [x + offset, y + offset, 0],
                'color': [0.2 + 0.6 * (1-t), 0.8 * strength, 0.2 + 0.6 * t],
                'size': 5 * strength,
                'glow': strength
            })
        
        return bond_particles

class QuantumBond:
    """Represents an entanglement bond between particles"""
    
    def __init__(self, particle1: Particle, particle2: Particle):
        self.particle1 = particle1
        self.particle2 = particle2
        self.strength = 1.0
        self.created_at = time.time()
        
    def calculate_bond_energy(self) -> float:
        """Calculate the quantum bond energy"""
        dist = np.linalg.norm(self.particle1.position - self.particle2.position)
        
        # Embedding similarity affects bond stability
        if (self.particle1.code_embedding is not None and 
            self.particle2.code_embedding is not None):
            similarity = np.dot(
                self.particle1.code_embedding,
                self.particle2.code_embedding
            )
        else:
            similarity = 0.5
        
        return self.strength * similarity * np.exp(-dist / 100)
    
    def get_visual_properties(self) -> Dict:
        """Get properties for rendering the bond"""
        energy = self.calculate_bond_energy()
        age = time.time() - self.created_at
        
        # Color transitions from green (stable) to red (unstable)
        if energy > 0.7:
            color = [0.2, 0.8, 0.4, energy]  # Green
        elif energy > 0.3:
            color = [0.8, 0.8, 0.2, energy]  # Yellow
        else:
            color = [0.8, 0.2, 0.2, energy]  # Red
        
        return {
            'start': self.particle1.position.tolist(),
            'end': self.particle2.position.tolist(),
            'color': color,
            'width': 2 + 3 * energy,
            'glow': energy,
            'pulse_phase': (age * 2) % (2 * np.pi)
        }