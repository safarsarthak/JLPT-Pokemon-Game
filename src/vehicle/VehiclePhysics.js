import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export class VehiclePhysics {
  constructor(world, jeepVisual, audio, onImpact) {
    this.world = world;
    this.visual = jeepVisual;
    this.audio = audio;
    this.onImpact = onImpact;
    this.keys = new Set();
    this.throttle = 0;
    this.steering = 0;
    this.handbrake = false;
    this.speed = 0;
    this.lastImpactTime = 0;

    const chassisMaterial = new CANNON.Material('jeepChassis');
    const wheelMaterial = new CANNON.Material('jeepWheels');
    const groundMaterial = world.bodies.find((body) => body.mass === 0)?.material;

    world.addContactMaterial(new CANNON.ContactMaterial(chassisMaterial, groundMaterial, {
      friction: 0.48,
      restitution: 0.02
    }));
    world.addContactMaterial(new CANNON.ContactMaterial(wheelMaterial, groundMaterial, {
      friction: 0.92,
      restitution: 0.02
    }));

    this.chassisBody = new CANNON.Body({
      mass: 420,
      material: chassisMaterial,
      position: new CANNON.Vec3(0, 2.15, 10),
      linearDamping: 0.04,
      angularDamping: 0.34
    });
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.91, 0.48, 1.68)));
    this.chassisBody.addShape(new CANNON.Box(new CANNON.Vec3(0.78, 0.36, 0.9)), new CANNON.Vec3(0, 0.65, 0.12));
    this.chassisBody.allowSleep = false;
    world.addBody(this.chassisBody);

    this.vehicle = new CANNON.RaycastVehicle({
      chassisBody: this.chassisBody,
      indexRightAxis: 0,
      indexUpAxis: 1,
      indexForwardAxis: 2
    });

    const wheelOptions = {
      radius: 0.48,
      directionLocal: new CANNON.Vec3(0, -1, 0),
      axleLocal: new CANNON.Vec3(-1, 0, 0),
      suspensionStiffness: 34,
      suspensionRestLength: 0.34,
      frictionSlip: 4.8,
      dampingRelaxation: 2.3,
      dampingCompression: 4.4,
      maxSuspensionForce: 100000,
      rollInfluence: 0.035,
      maxSuspensionTravel: 0.28,
      customSlidingRotationalSpeed: -30,
      useCustomSlidingRotationalSpeed: true,
      chassisConnectionPointLocal: new CANNON.Vec3()
    };

    const connectionPoints = [
      [-0.92, 0.05, -1.18],
      [0.92, 0.05, -1.18],
      [-0.92, 0.05, 1.18],
      [0.92, 0.05, 1.18]
    ];
    connectionPoints.forEach(([x, y, z]) => {
      wheelOptions.chassisConnectionPointLocal.set(x, y, z);
      this.vehicle.addWheel({ ...wheelOptions, chassisConnectionPointLocal: new CANNON.Vec3(x, y, z) });
    });
    this.vehicle.addToWorld(world);

    this.vehicle.wheelInfos.forEach((wheel) => {
      wheel.customSlidingRotationalSpeed = -30;
    });

    this.chassisBody.addEventListener('collide', (event) => {
      const impact = event.contact.getImpactVelocityAlongNormal();
      if (Math.abs(impact) > 1.5) {
        const now = performance.now();
        if (now - this.lastImpactTime > 100) {
          this.audio.impact(Math.abs(impact));
          this.lastImpactTime = now;
          this.onImpact?.(Math.abs(impact));
        }
      }
    });
  }

  setControl(name, pressed) {
    if (pressed) this.keys.add(name);
    else this.keys.delete(name);
  }

  update(dt) {
    const forward = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.keys.has('accelerate');
    const reverse = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.keys.has('brake');
    const left = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.keys.has('left');
    const right = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.keys.has('right');
    this.handbrake = this.keys.has('Space') || this.keys.has('handbrake');

    this.throttle = forward ? 1 : 0;
    const speed = this.chassisBody.velocity.length();
    const direction = this.chassisBody.vectorToLocalFrame(this.chassisBody.velocity).z;

    let engineForce = 0;
    if (forward) engineForce = -1900;
    else if (reverse) engineForce = direction < -0.6 ? 0 : 950;

    const steeringTarget = (left ? 1 : 0) - (right ? 1 : 0);
    this.steering += (steeringTarget * 0.42 - this.steering) * Math.min(1, dt * 8);

    this.vehicle.setSteeringValue(this.steering, 0);
    this.vehicle.setSteeringValue(this.steering, 1);

    // Rear-wheel drive; engine torque fades slightly at top speed.
    const speedFactor = Math.max(0.22, 1 - speed / 23);
    this.vehicle.applyEngineForce(engineForce * speedFactor, 2);
    this.vehicle.applyEngineForce(engineForce * speedFactor, 3);

    let brakeForce = this.handbrake ? 42 : (reverse && direction < -0.6 ? 22 : 0);
    if (!forward && !reverse && speed > 0.4) brakeForce = 1.6;
    for (let i = 0; i < 4; i++) this.vehicle.setBrake(brakeForce, i);
    if (this.handbrake) {
      this.vehicle.setBrake(55, 2);
      this.vehicle.setBrake(55, 3);
    }

    this.speed = speed;
    this.audio.update({
      speed,
      throttle: this.throttle,
      steering: this.steering,
      handbrake: this.handbrake,
      grounded: this.vehicle.wheelInfos.some((wheel) => wheel.isInContact)
    });
  }

  syncVisual() {
    const p = this.chassisBody.position;
    const q = this.chassisBody.quaternion;
    // The visual model is centred slightly above the physics chassis.
    this.visual.syncChassis(
      new THREE.Vector3(p.x, p.y - 0.92, p.z),
      new THREE.Quaternion(q.x, q.y, q.z, q.w)
    );

    for (let i = 0; i < this.vehicle.wheelInfos.length; i++) {
      this.vehicle.updateWheelTransform(i);
      const transform = this.vehicle.wheelInfos[i].worldTransform;
      this.visual.syncWheel(
        i,
        new THREE.Vector3(transform.position.x, transform.position.y, transform.position.z),
        new THREE.Quaternion(transform.quaternion.x, transform.quaternion.y, transform.quaternion.z, transform.quaternion.w)
      );
    }
  }

  reset() {
    this.chassisBody.position.set(0, 2.15, 10);
    this.chassisBody.quaternion.set(0, 0, 0, 1);
    this.chassisBody.velocity.set(0, 0, 0);
    this.chassisBody.angularVelocity.set(0, 0, 0);
    this.chassisBody.force.set(0, 0, 0);
    this.chassisBody.torque.set(0, 0, 0);
    this.steering = 0;
    this.speed = 0;
    this.vehicle.wheelInfos.forEach((wheel) => {
      wheel.suspensionLength = wheel.suspensionRestLength;
      wheel.rotation = 0;
      wheel.deltaRotation = 0;
    });
  }
}
