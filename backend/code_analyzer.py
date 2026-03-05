#!/usr/bin/env python3
# pyright: reportMissingImports=false, reportMissingModuleSource=false, reportAttributeAccessIssue=false, reportCallIssue=false, reportArgumentType=false, reportPossiblyUnboundVariable=false, reportOptionalMemberAccess=false
"""
Code Analyzer: Generate embeddings and complexity metrics for code
Uses free sentence-transformers models
"""

import re
import ast
import hashlib
from typing import Dict, List, Optional, Tuple
import numpy as np

try:
    from sentence_transformers import SentenceTransformer
    HAS_TRANSFORMERS = True
except ImportError:
    HAS_TRANSFORMERS = False
    print("⚠️  sentence-transformers not found, using fallback embeddings")

class CodeComplexityAnalyzer:
    """Analyze code complexity using AST"""
    
    @staticmethod
    def analyze_python(code: str) -> Dict:
        """Analyze Python code complexity"""
        metrics = {
            'cyclomatic_complexity': 0,
            'cognitive_complexity': 0,
            'lines_of_code': 0,
            'functions': 0,
            'classes': 0,
            'imports': 0,
            'nested_depth': 0,
            'has_errors': False
        }
        
        try:
            tree = ast.parse(code)
            metrics['lines_of_code'] = len(code.split('\n'))
            
            for node in ast.walk(tree):
                if isinstance(node, ast.FunctionDef):
                    metrics['functions'] += 1
                elif isinstance(node, ast.ClassDef):
                    metrics['classes'] += 1
                elif isinstance(node, (ast.Import, ast.ImportFrom)):
                    metrics['imports'] += 1
                elif isinstance(node, (ast.If, ast.While, ast.For)):
                    metrics['cyclomatic_complexity'] += 1
                elif isinstance(node, ast.Try):
                    metrics['cyclomatic_complexity'] += 1
                elif isinstance(node, (ast.And, ast.Or)):
                    metrics['cyclomatic_complexity'] += 1
            
            # Calculate nested depth
            metrics['nested_depth'] = CodeComplexityAnalyzer._max_depth(tree)
            
            # Cognitive complexity (simplified)
            metrics['cognitive_complexity'] = (
                metrics['cyclomatic_complexity'] * 2 +
                metrics['nested_depth'] * 3 +
                metrics['functions'] * 0.5
            )
            
        except SyntaxError:
            metrics['has_errors'] = True
            metrics['cyclomatic_complexity'] = 10  # High complexity for errors
        
        return metrics
    
    @staticmethod
    def _max_depth(node: ast.AST, depth: int = 0) -> int:
        """Calculate maximum nesting depth"""
        max_child_depth = depth
        
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.If, ast.While, ast.For, ast.With, 
                                 ast.Try, ast.FunctionDef, ast.ClassDef)):
                child_depth = CodeComplexityAnalyzer._max_depth(child, depth + 1)
                max_child_depth = max(max_child_depth, child_depth)
            else:
                child_depth = CodeComplexityAnalyzer._max_depth(child, depth)
                max_child_depth = max(max_child_depth, child_depth)
        
        return max_child_depth
    
    @staticmethod
    def analyze_javascript(code: str) -> Dict:
        """Analyze JavaScript code complexity (simplified)"""
        metrics = {
            'cyclomatic_complexity': 0,
            'lines_of_code': len(code.split('\n')),
            'functions': 0,
            'classes': 0,
            'has_errors': False
        }
        
        # Simple regex-based analysis
        metrics['functions'] = len(re.findall(r'\bfunction\b|\b=>\b', code))
        metrics['classes'] = len(re.findall(r'\bclass\b', code))
        metrics['cyclomatic_complexity'] = len(re.findall(
            r'\bif\b|\bfor\b|\bwhile\b|\bcase\b|\bcatch\b|\b\?\b', code
        ))
        
        return metrics


class CodeAnalyzer:
    """
    Main code analyzer combining embeddings and complexity metrics
    """
    
    def __init__(self, model_name: str = 'all-MiniLM-L6-v2'):
        self.complexity_analyzer = CodeComplexityAnalyzer()
        self.embedding_cache: Dict[str, np.ndarray] = {}
        
        if HAS_TRANSFORMERS:
            print(f"📚 Loading embedding model: {model_name}")
            self.model = SentenceTransformer(model_name)
            self.embedding_dim = self.model.get_sentence_embedding_dimension()
        else:
            self.model = None
            self.embedding_dim = 384
            print("📚 Using fallback hash-based embeddings")
    
    def get_embedding(self, text: str) -> np.ndarray:
        """Get embedding vector for text"""
        # Check cache
        cache_key = hashlib.md5(text.encode()).hexdigest()
        if cache_key in self.embedding_cache:
            return self.embedding_cache[cache_key]
        
        if self.model is not None:
            embedding = self.model.encode(text, convert_to_numpy=True)
        else:
            # Fallback: hash-based pseudo-embedding
            embedding = self._hash_embedding(text)
        
        self.embedding_cache[cache_key] = embedding
        return embedding
    
    def _hash_embedding(self, text: str) -> np.ndarray:
        """Generate pseudo-embedding from hash (fallback)"""
        # Create deterministic embedding from text hash
        hash_bytes = hashlib.sha256(text.encode()).digest()
        
        # Convert to floats
        embedding = np.zeros(self.embedding_dim)
        for i in range(min(len(hash_bytes), self.embedding_dim)):
            embedding[i] = (hash_bytes[i % len(hash_bytes)] - 128) / 128
        
        # Add some text features
        embedding[0] = len(text) / 1000  # Length
        embedding[1] = text.count('\n') / 100  # Lines
        embedding[2] = text.count('def ') / 10  # Functions
        embedding[3] = text.count('class ') / 10  # Classes
        embedding[4] = text.count('if ') / 20  # Conditionals
        
        # Normalize
        norm = np.linalg.norm(embedding)
        if norm > 0:
            embedding = embedding / norm
        
        return embedding
    
    def analyze(self, code: str, file_path: str = 'unknown') -> Dict:
        """
        Full code analysis: complexity + embeddings + particle properties
        """
        # Detect language
        if file_path.endswith('.py') or 'def ' in code:
            language = 'python'
            complexity = self.complexity_analyzer.analyze_python(code)
        elif file_path.endswith('.js') or file_path.endswith('.ts'):
            language = 'javascript'
            complexity = self.complexity_analyzer.analyze_javascript(code)
        else:
            language = 'unknown'
            complexity = {
                'cyclomatic_complexity': len(re.findall(r'\bif\b', code)),
                'lines_of_code': len(code.split('\n')),
                'has_errors': False
            }
        
        # Generate embedding
        embedding = self.get_embedding(code)
        
        # Calculate normalized complexity score (0-1)
        raw_complexity = (
            complexity.get('cyclomatic_complexity', 0) * 0.3 +
            complexity.get('nested_depth', 0) * 0.3 +
            (1 if complexity.get('has_errors') else 0) * 0.4
        )
        complexity_score = min(1.0, raw_complexity / 20)
        
        # Generate particle properties based on analysis
        particle_properties = self._generate_particle_properties(
            complexity_score, embedding, language
        )
        
        return {
            'file_path': file_path,
            'language': language,
            'complexity': complexity,
            'complexity_score': complexity_score,
            'embedding': embedding,
            'particle_properties': particle_properties
        }
    
    def _generate_particle_properties(
        self, 
        complexity_score: float, 
        embedding: np.ndarray,
        language: str
    ) -> Dict:
        """Generate visual particle properties from code analysis"""
        
        # Color based on complexity
        if complexity_score < 0.3:
            # Clean code: calm green
            color = [0.2, 0.8, 0.4]
            vibration = 0.1
            glow = 0.8
        elif complexity_score < 0.7:
            # Medium complexity: yellow
            color = [0.8, 0.8, 0.2]
            vibration = 0.3
            glow = 0.6
        else:
            # Complex/buggy: red
            color = [0.8, 0.2, 0.2]
            vibration = 0.8
            glow = 1.0
        
        # Size based on code size
        mass = 1.0 + np.linalg.norm(embedding[:10])
        
        # Language-specific charge
        language_charges = {
            'python': 1.0,
            'javascript': -1.0,
            'unknown': 0.0
        }
        charge = language_charges.get(language, 0.0)
        
        return {
            'color': color,
            'vibration': vibration,
            'glow_intensity': glow,
            'mass': float(mass),
            'charge': charge,
            'orbit_radius': 50 + 50 * (1 - complexity_score),
            'orbit_speed': 0.5 + complexity_score * 2
        }
    
    def compare_code(self, code1: str, code2: str) -> float:
        """Compare similarity between two code snippets"""
        emb1 = self.get_embedding(code1)
        emb2 = self.get_embedding(code2)
        
        # Cosine similarity
        similarity = np.dot(emb1, emb2) / (
            np.linalg.norm(emb1) * np.linalg.norm(emb2) + 1e-8
        )
        
        return float(similarity)
    
    def cluster_modules(self, modules: List[Dict]) -> List[List[Dict]]:
        """Cluster code modules by similarity"""
        from sklearn.cluster import DBSCAN
        
        if len(modules) < 2:
            return [modules]
        
        # Get embeddings
        embeddings = np.array([
            self.get_embedding(m['code']) for m in modules
        ])
        
        # Cluster
        clustering = DBSCAN(eps=0.5, min_samples=1, metric='cosine')
        labels = clustering.fit_predict(embeddings)
        
        # Group by cluster
        clusters = {}
        for i, label in enumerate(labels):
            if label not in clusters:
                clusters[label] = []
            clusters[label].append(modules[i])
        
        return list(clusters.values())