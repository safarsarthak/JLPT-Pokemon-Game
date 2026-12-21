import * as THREE from 'three';
import * as CANNON from 'cannon-es';

const mat = (color, roughness = 1) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true });

export class Playground {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.dynamicBodies = [];
    this.materials = {
      ground: new CANNON.Material('ground'),
      wood: new CANNON.Material('wood'),
      obstacle: new CANNON.Material('obstacle')
    };
    world.addContactMaterial(new CANNON.ContactMaterial(this.materials.ground, this.materials.wood, { friction: 0.68, restitution: 0.12 }));
    world.addContactMaterial(new CANNON.ContactMaterial(this.materials.ground, this.materials.obstacle, { friction: 0.82, restitution: 0.04 }));

    this.createGround();
    this.createRoads();
    this.createBoundary();
    this.createTrees();
    this.createCrates();
    this.createBrickWall();
    this.createRocks();
  }

  addStaticBox(position, halfExtents, visualSize, material) {
    const body = new CANNON.Body({ mass: 0, material: this.materials.obstacle });
    body.addShape(new CANNON.Box(new CANNON.Vec3(...halfExtents)));
    body.position.set(...position);
    this.world.addBody(body);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...visualSize), material);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.scene.add(mesh);
    return { body, mesh };
  }

  createGround() {
    const groundBody = new CANNON.Body({ mass: 0, material: this.materials.ground });
    groundBody.addShape(new CANNON.Plane());
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    groundBody.position.y = 0;
    this.world.addBody(groundBody);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 150, 1, 1),
      mat(0x83c978)
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // Broad grass patches and small clumps break up the flat test field.
    const patchMaterials = [mat(0x95d985), mat(0x76bd6b), mat(0xa4df8b)];
    for (let i = 0; i < 140; i++) {
      const patch = new THREE.Mesh(
        new THREE.CircleGeometry(0.45 + Math.random() * 1.2, 7),
        patchMaterials[i % patchMaterials.length]
      );
      patch.rotation.x = -Math.PI / 2;
      patch.position.set((Math.random() - 0.5) * 125, 0.012, (Math.random() - 0.5) * 125);
      this.scene.add(patch);
    }
  }

  createRoads() {
    const roadMat = mat(0x6f7e80);
    const lineMat = mat(0xfff0c9);
    const addRoad = (x, z, width, length) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, 0.06, length), roadMat);
      mesh.position.set(x, 0.025, z);
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    };
    addRoad(0, 0, 9, 115);
    addRoad(0, 0, 115, 9);
    addRoad(-35, 0, 6, 70);
    addRoad(35, 0, 6, 70);
    addRoad(0, -35, 70, 6);
    addRoad(0, 35, 70, 6);

    for (let n = -52; n <= 52; n += 5) {
      for (const [x, z, sx, sz] of [[0, n, 0.13, 1.5], [n, 0, 1.5, 0.13]]) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(sx, 0.018, sz), lineMat);
        dash.position.set(x, 0.07, z);
        this.scene.add(dash);
      }
    }
  }

  createBoundary() {
    const wallMat = mat(0x6c9270);
    const half = 59;
    const thickness = 1.5;
    const height = 2.5;
    const positions = [
      [0, height / 2, -half, half, height / 2, thickness / 2],
      [0, height / 2, half, half, height / 2, thickness / 2],
      [-half, height / 2, 0, thickness / 2, height / 2, half],
      [half, height / 2, 0, thickness / 2, height / 2, half]
    ];
    for (const [x, y, z, hx, hy, hz] of positions) {
      const body = new CANNON.Body({ mass: 0, material: this.materials.obstacle });
      body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      body.position.set(x, y, z);
      this.world.addBody(body);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2), wallMat);
      mesh.position.copy(body.position);
      mesh.castShadow = true;
      this.scene.add(mesh);
    }
  }

  createTrees() {
    const trunkMat = mat(0x795039);
    const foliage = [mat(0x319b58), mat(0x4eaf62), mat(0x80c96c)];
    const positions = [
      [-14, -13], [-19, 5], [-12, 18], [16, -15], [20, 9],
      [43, -19], [-43, 16], [45, 36], [-46, -37], [12, 43],
      [-16, 43], [44, -43], [-43, -9], [24, 47], [-27, -39]
    ];
    positions.forEach(([x, z], i) => this.createTree(x, z, 0.9 + (i % 3) * 0.16, trunkMat, foliage));
  }

  createTree(x, z, scale, trunkMat, foliage) {
    const trunkRadius = 0.34 * scale;
    const trunkHeight = 2.6 * scale;
    const trunkBody = new CANNON.Body({ mass: 0, material: this.materials.obstacle });
    trunkBody.addShape(new CANNON.Cylinder(trunkRadius, trunkRadius, trunkHeight, 10));
    trunkBody.position.set(x, trunkHeight / 2, z);
    this.world.addBody(trunkBody);

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(trunkRadius * 0.82, trunkRadius, trunkHeight, 10), trunkMat);
    trunk.position.copy(trunkBody.position);
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    this.scene.add(trunk);

    const crownGroup = new THREE.Group();
    crownGroup.position.set(x, trunkHeight + 0.85 * scale, z);
    this.scene.add(crownGroup);
    for (let i = 0; i < 4; i++) {
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry((1.05 - i * 0.08) * scale, 1),
        foliage[(i + Math.round(x + z)) % foliage.length]
      );
      crown.position.set(
        Math.sin(i * 2.1) * 0.52 * scale,
        (i % 2) * 0.45 * scale,
        Math.cos(i * 2.1) * 0.48 * scale
      );
      crown.scale.set(1, 1.05, 0.95);
      crown.castShadow = true;
      crownGroup.add(crown);
    }
  }

  createCrates() {
    const wood = mat(0x98603a);
    const trim = mat(0xd4a36a);
    const locations = [
      [-7, -13], [7, -13], [-13, 0], [13, 0], [-7, 14],
      [7, 14], [-18, -22], [19, 21], [-20, 19], [20, -20]
    ];
    locations.forEach(([x, z]) => {
      const size = 1.15;
      const body = new CANNON.Body({
        mass: 12,
        material: this.materials.wood,
        position: new CANNON.Vec3(x, size / 2, z),
        linearDamping: 0.24,
        angularDamping: 0.36
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(size / 2, size / 2, size / 2)));
      body.allowSleep = true;
      body.sleepSpeedLimit = 0.18;
      body.sleepTimeLimit = 0.8;
      this.world.addBody(body);

      const group = new THREE.Group();
      const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), wood);
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
      for (const side of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.13, size * 0.92, 0.035), trim);
        strip.position.set(0, 0, side * (size / 2 + 0.02));
        group.add(strip);
      }
      group.position.copy(body.position);
      this.scene.add(group);
      this.dynamicBodies.push({ body, mesh: group, type: 'crate' });
    });
  }

  createBrickWall() {
    const brickMat = mat(0xd7a16c);
    const mortar = mat(0xf0d2a6);
    const startX = -22;
    const startZ = 2;
    const rows = 4;
    const cols = 9;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const width = 0.92;
        const height = 0.58;
        const depth = 0.58;
        const x = startX + col * 0.94 + (row % 2) * 0.45;
        const y = height / 2 + row * 0.61;
        const z = startZ;
        const body = new CANNON.Body({
          mass: 2.8,
          material: this.materials.wood,
          position: new CANNON.Vec3(x, y, z),
          linearDamping: 0.22,
          angularDamping: 0.32
        });
        body.addShape(new CANNON.Box(new CANNON.Vec3(width / 2, height / 2, depth / 2)));
        body.allowSleep = true;
        body.sleepSpeedLimit = 0.16;
        body.sleepTimeLimit = 0.7;
        this.world.addBody(body);

        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), brickMat);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.position.copy(body.position);
        this.scene.add(mesh);
        this.dynamicBodies.push({ body, mesh, type: 'brick' });
      }
    }
  }

  createRocks() {
    const rockMat = mat(0x929f8a);
    const positions = [[-28, -17], [28, 15], [30, -27], [-32, 29], [43, 5], [-45, -22]];
    positions.forEach(([x, z], i) => {
      const r = 0.75 + (i % 3) * 0.25;
      const body = new CANNON.Body({ mass: 0, material: this.materials.obstacle });
      body.addShape(new CANNON.Sphere(r));
      body.position.set(x, r, z);
      this.world.addBody(body);
      const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), rockMat);
      mesh.position.copy(body.position);
      mesh.scale.y = 0.78;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.scene.add(mesh);
    });
  }

  update() {
    for (const item of this.dynamicBodies) {
      item.mesh.position.copy(item.body.position);
      item.mesh.quaternion.copy(item.body.quaternion);
    }
  }
}
