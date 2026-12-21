# JLPT World — Milestone 1: Vehicle Lab

This is the first engineering milestone for JLPT World. It is a standalone driving and physics playground, not the finished open world.

## Included

- Three.js rendering with an elevated, smoothly tracking camera.
- cannon-es physics world with a raycast vehicle.
- Four suspension-driven wheels, steering, rear-wheel drive and braking.
- Collision bodies for trees, rocks, crates, boundary walls and individual bricks.
- Dynamic rigid-body crates and brick wall pieces.
- Procedural red / white / black Jeep visual with separate animated wheel meshes.
- Synthesized engine, tyre-squeal and impact audio (no external sound files required).
- Keyboard and touch controls.

## Run locally

Requirements: Node.js 18+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

To create a production build:

```bash
npm run build
npm run preview
```

## Controls

- W / Up: accelerate
- S / Down: reverse / brake
- A / Left and D / Right: steer
- Space: handbrake
- R: reset

On touch screens, use the on-screen steering and pedal controls.

## Important scope notes

This milestone intentionally focuses on vehicle feel and physics. The Jeep is a detailed procedural placeholder, not yet a production GLB vehicle asset. The environment is a test arena, not the final high-detail Japanese open world. Audio is synthesized for functional feedback; recorded engine, tyre, gravel, suspension and impact samples should replace it during sound production.

The next milestone should replace the Jeep visual with a properly modelled, licensed GLB while preserving the `VehiclePhysics` interface, then tune the suspension and handling against the actual asset dimensions.
