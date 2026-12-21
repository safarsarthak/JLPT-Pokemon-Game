import * as THREE from 'three';

/**
 * Procedural prototype Jeep. The geometry is intentionally grouped into
 * replaceable visual subassemblies. In the art-production pass this visual
 * can be swapped for a licensed GLB without changing the physics vehicle.
 */
export class JeepVisual {
  constructor(scene) {
    this.root = new THREE.Group();
    this.root.name = 'JeepVisual';
    scene.add(this.root);
    this.wheels = [];
    this.suspensionLinks = [];

    const paint = new THREE.MeshStandardMaterial({ color: 0xb91f2a, metalness: 0.48, roughness: 0.34 });
    const paintLight = new THREE.MeshStandardMaterial({ color: 0xe23a40, metalness: 0.42, roughness: 0.3 });
    const ivory = new THREE.MeshStandardMaterial({ color: 0xf2eee2, metalness: 0.2, roughness: 0.42 });
    const black = new THREE.MeshStandardMaterial({ color: 0x171b1d, roughness: 0.72 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x17191a, roughness: 0.95 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x6eabb8, metalness: 0.2, roughness: 0.12, transmission: 0.12, transparent: true, opacity: 0.86 });
    const chrome = new THREE.MeshStandardMaterial({ color: 0x9ca8a6, metalness: 0.85, roughness: 0.24 });
    const lamp = new THREE.MeshStandardMaterial({ color: 0xffe8a8, emissive: 0x8b5d1c, emissiveIntensity: 0.55, roughness: 0.2 });
    const redLamp = new THREE.MeshStandardMaterial({ color: 0xff3434, emissive: 0x7a0909, emissiveIntensity: 0.4 });

    const addBox = (parent, size, position, material, bevel = false) => {
      let geometry = new THREE.BoxGeometry(...size);
      if (bevel) {
        geometry = new THREE.BoxGeometry(...size, 2, 2, 2);
      }
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const addCylinder = (parent, radius, depth, position, material, radial = 16) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, radial), material);
      mesh.rotation.z = Math.PI / 2;
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };

    // Main body and bonnet.
    addBox(this.root, [2.02, 0.58, 3.62], [0, 0.92, 0.02], paint, true);
    addBox(this.root, [1.96, 0.18, 1.2], [0, 1.28, -1.08], paintLight, true);
    addBox(this.root, [2.02, 0.32, 0.62], [0, 0.72, 1.48], black);
    addBox(this.root, [2.2, 0.24, 0.24], [0, 0.53, -1.88], black);
    addBox(this.root, [2.2, 0.24, 0.24], [0, 0.53, 1.86], black);

    // Cabin, roof and glazing. Front of the Jeep points toward local -Z.
    addBox(this.root, [1.82, 1.18, 1.9], [0, 1.78, 0.22], ivory, true);
    addBox(this.root, [1.92, 0.16, 2.02], [0, 2.43, 0.22], black, true);
    addBox(this.root, [1.66, 0.82, 0.055], [0, 1.83, -0.755], glass);
    addBox(this.root, [1.66, 0.82, 0.055], [0, 1.83, 1.19], glass);
    for (const side of [-1, 1]) {
      addBox(this.root, [0.055, 0.94, 1.72], [side * 0.91, 1.83, 0.22], ivory);
      addBox(this.root, [0.045, 0.65, 0.78], [side * 0.944, 1.83, 0.22], glass);
      addBox(this.root, [0.12, 0.1, 0.28], [side * 1.03, 1.35, -0.38], black);
      addBox(this.root, [0.16, 0.1, 0.2], [side * 1.1, 1.39, -0.38], chrome);
    }

    // Front grille with individual slots and round headlights.
    addBox(this.root, [1.28, 0.48, 0.075], [0, 1.05, -1.86], black);
    for (let i = -2; i <= 2; i++) {
      addBox(this.root, [0.055, 0.31, 0.035], [i * 0.19, 1.05, -1.91], chrome);
    }
    for (const side of [-1, 1]) {
      const headlight = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 20), lamp);
      headlight.rotation.x = Math.PI / 2;
      headlight.position.set(side * 0.77, 1.18, -1.9);
      this.root.add(headlight);
      addBox(this.root, [0.34, 0.16, 0.07], [side * 0.72, 0.78, -1.91], redLamp);
      addBox(this.root, [0.3, 0.18, 0.07], [side * 0.72, 0.78, 1.83], redLamp);
    }

    // Hood details, door handles, side steps and fender flares.
    for (const side of [-1, 1]) {
      addBox(this.root, [0.12, 0.07, 0.55], [side * 0.78, 1.39, -1.22], black);
      addBox(this.root, [0.16, 0.06, 0.24], [side * 1.02, 0.72, 0.05], black);
      addBox(this.root, [0.12, 0.08, 1.1], [side * 1.08, 0.48, 0.2], black);
      addBox(this.root, [0.1, 0.1, 0.22], [side * 0.94, 1.8, -0.18], chrome);
    }
    for (const z of [-1.22, 1.22]) {
      const flare = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.085, 8, 24, Math.PI), black);
      flare.rotation.y = Math.PI / 2;
      flare.rotation.z = Math.PI;
      flare.position.set(-1.015, 0.66, z);
      this.root.add(flare);
      const flare2 = flare.clone();
      flare2.position.x = 1.015;
      this.root.add(flare2);
    }

    // Roof rack, lamps and spare tyre.
    addBox(this.root, [1.55, 0.07, 1.5], [0, 2.58, 0.22], black);
    for (const side of [-1, 1]) {
      addBox(this.root, [0.08, 0.19, 1.65], [side * 0.72, 2.69, 0.22], chrome);
    }
    for (let i = -1; i <= 1; i++) {
      const roofLamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.14, 12), lamp);
      roofLamp.rotation.x = Math.PI / 2;
      roofLamp.position.set(i * 0.45, 2.72, -0.58);
      this.root.add(roofLamp);
    }
    const spare = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.15, 10, 24), rubber);
    spare.position.set(0, 1.42, 1.98);
    spare.rotation.y = Math.PI / 2;
    this.root.add(spare);
    const spareHub = addCylinder(this.root, 0.2, 0.35, [0, 1.42, 1.98], chrome, 12);
    spareHub.rotation.z = 0;
    spareHub.rotation.x = Math.PI / 2;

    // Four visual tyres. Physics wheel transforms are applied every frame.
    for (let i = 0; i < 4; i++) {
      const wheelGroup = new THREE.Group();
      this.root.add(wheelGroup);
      const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 24, 1), rubber);
      tire.rotation.z = Math.PI / 2;
      tire.castShadow = true;
      wheelGroup.add(tire);

      const outerRim = new THREE.Mesh(new THREE.CylinderGeometry(0.285, 0.285, 0.345, 20), chrome);
      outerRim.rotation.z = Math.PI / 2;
      wheelGroup.add(outerRim);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.36, 12), paint);
      hub.rotation.z = Math.PI / 2;
      wheelGroup.add(hub);

      // Raised tread blocks around the tyre circumference.
      for (let t = 0; t < 18; t++) {
        const a = (t / 18) * Math.PI * 2;
        const tread = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.075, 0.34), black);
        tread.position.set(Math.cos(a) * 0.47, Math.sin(a) * 0.47, 0);
        tread.rotation.z = a;
        wheelGroup.add(tread);
      }
      this.wheels.push(wheelGroup);
    }
  }

  syncWheel(index, worldPosition, worldQuaternion) {
    const wheel = this.wheels[index];
    this.root.updateMatrixWorld(true);
    wheel.position.copy(this.root.worldToLocal(worldPosition.clone()));
    wheel.quaternion.copy(this.root.quaternion.clone().invert().multiply(worldQuaternion));
  }

  syncChassis(position, quaternion) {
    // The visual model's origin is at the underside of its body, while the
    // physics chassis origin is near the centre of mass.
    this.root.position.copy(position);
    this.root.quaternion.copy(quaternion);
    this.root.updateMatrixWorld(true);
  }
}
