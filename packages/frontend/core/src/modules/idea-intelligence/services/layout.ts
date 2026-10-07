import { Service } from '@toeverything/infra';
import type { Doc } from '@affine/core/modules/doc';

// Basic 2D point interface
export interface Point {
  x: number;
  y: number;
}

// A node in the idea graph
export interface IdeaNode {
  id: string;
  position: Point;
  velocity: Point;
  isLocked: boolean; // True if manually placed by user
  mass: number;
  embedding?: number[]; // Vector embedding for similarity
}

export class IdeaLayoutService extends Service {
  // Simple force-directed layout implementation
  // It repels all nodes from each other, but attracts nodes with high similarity
  
  applyForceLayout(
    nodes: IdeaNode[], 
    similarities: Map<string, number>, 
    width: number = 2000, 
    height: number = 2000
  ): IdeaNode[] {
    const k = 100; // Optimal distance
    const attractionFactor = 0.05;
    const repulsionFactor = 10000;
    const damping = 0.85; // Friction
    
    // Create deep copy so we don't mutate the original directly until applying
    const nextNodes = nodes.map(n => ({
      ...n,
      position: { ...n.position },
      velocity: { ...n.velocity },
    }));

    for (let iteration = 0; iteration < 50; iteration++) {
      // Calculate repulsive forces
      for (let i = 0; i < nextNodes.length; i++) {
        for (let j = i + 1; j < nextNodes.length; j++) {
          const nodeA = nextNodes[i];
          const nodeB = nextNodes[j];
          
          const dx = nodeA.position.x - nodeB.position.x;
          const dy = nodeA.position.y - nodeB.position.y;
          let distanceSq = dx * dx + dy * dy;
          if (distanceSq === 0) {
            distanceSq = 1;
            // Add some jitter if identical
            nodeA.position.x += Math.random() * 10;
            nodeA.position.y += Math.random() * 10;
          }
          
          const distance = Math.sqrt(distanceSq);
          
          // Repulsion
          const forceRepel = repulsionFactor / distanceSq;
          const fx = (dx / distance) * forceRepel;
          const fy = (dy / distance) * forceRepel;
          
          if (!nodeA.isLocked) {
            nodeA.velocity.x += fx;
            nodeA.velocity.y += fy;
          }
          if (!nodeB.isLocked) {
            nodeB.velocity.x -= fx;
            nodeB.velocity.y -= fy;
          }
          
          // Attraction based on similarity
          const simKey = `${nodeA.id}-${nodeB.id}`;
          const reverseSimKey = `${nodeB.id}-${nodeA.id}`;
          const sim = similarities.get(simKey) || similarities.get(reverseSimKey) || 0;
          
          if (sim > 0.5) { // Only attract if highly similar
            const forceAttract = (distanceSq / k) * attractionFactor * sim;
            const ax = -(dx / distance) * forceAttract;
            const ay = -(dy / distance) * forceAttract;
            
            if (!nodeA.isLocked) {
              nodeA.velocity.x += ax;
              nodeA.velocity.y += ay;
            }
            if (!nodeB.isLocked) {
              nodeB.velocity.x -= ax;
              nodeB.velocity.y -= ay;
            }
          }
        }
      }

      // Apply velocities and dampening
      for (const node of nextNodes) {
        if (!node.isLocked) {
          node.position.x += node.velocity.x;
          node.position.y += node.velocity.y;
          node.velocity.x *= damping;
          node.velocity.y *= damping;
        }
      }
    }
    
    return nextNodes;
  }
}
