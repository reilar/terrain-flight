/**
 * 6-degrees-of-freedom flight dynamics & camera controller
 */

import { Vec3, Mat4, Quat } from '../gl/matrix.js';

export class FlightPhysics {
    constructor(terrainGenerator) {
        this.terrain = terrainGenerator;

        // Position & orientation
        const startGround = this.terrain.getHeight(0, 0);
        this.position = Vec3.create(0, startGround + 150.0, 0);
        this.orientation = Quat.create(); // Current craft orientation
        
        // Velocity & speeds
        this.throttle = 0.5; // 0.0 to 1.0
        this.minSpeed = 60.0;
        this.maxSpeed = 780.0;     // 3x (from 260.0)
        this.boostSpeed = 1350.0;  // 3x (from 450.0)
        this.currentSpeed = 360.0;
        
        // Dynamic rates
        this.pitchRate = 0.0;
        this.rollRate = 0.0;
        this.yawRate = 0.0;

        this.cameraPos = Vec3.create(0, 0, 0);
        this.viewMatrix = Mat4.create();

        // Local vectors
        this.forward = Vec3.create(0, 0, -1);
        this.up = Vec3.create(0, 1, 0);
        this.right = Vec3.create(1, 0, 0);

        // Ground proximity & crash state
        this.altitudeASL = 220;
        this.altitudeAGL = 100;
        this.groundHeight = 0;
        this.proximityWarning = false;
        this.hasCrashed = false;
        this.crashTimer = 0;
    }

    update(dt, controls) {
        if (this.hasCrashed) {
            this.crashTimer -= dt;
            if (this.crashTimer <= 0) {
                this.respawn();
            }
            return;
        }

        // 1. Speed/Throttle controls
        let isBoosting = controls.isPressed('ShiftLeft') || controls.isPressed('ShiftRight');
        
        if (controls.isPressed('KeyW')) {
            this.throttle = Math.min(1.0, this.throttle + dt * 0.45);
        }
        if (controls.isPressed('KeyS')) {
            this.throttle = Math.max(0.0, this.throttle - dt * 0.45);
        }

        let targetSpeed = this.minSpeed + this.throttle * (this.maxSpeed - this.minSpeed);
        if (isBoosting) {
            targetSpeed = this.boostSpeed;
        }
        this.currentSpeed += (targetSpeed - this.currentSpeed) * (dt * 3.0);

        // 2. Flight controls
        // Mouse: Pan Up/Down (Pitch) and Pan Left/Right (Yaw)
        // A / D: Roll Left / Right
        let targetPitch = 0.0;
        let targetRoll = 0.0;
        let targetYaw = 0.0;

        // Roll:
        if (controls.isPressed('KeyA') || controls.isPressed('ArrowLeft')) targetRoll -= 2.4;
        if (controls.isPressed('KeyD') || controls.isPressed('ArrowRight')) targetRoll += 2.4;

        // Secondary arrow pitch keys 
        if (controls.isPressed('ArrowUp')) targetPitch -= 1.4;
        if (controls.isPressed('ArrowDown')) targetPitch += 1.4;

        // Secondary Yaw keys 
        if (controls.isPressed('KeyQ')) targetYaw += 1.2;
        if (controls.isPressed('KeyE')) targetYaw -= 1.2;

        // Mouse controls: dy -> Pitch (look up/down - inverted), dx -> Yaw (pan left/right)
        const { dx, dy } = controls.consumeMouseDelta();
        targetPitch -= dy * 0.0080; // Inverted pitch with increased sensitivity
        targetYaw -= dx * 0.0080;   // Increased yaw sensitivity

        // Smooth angular rates with inertia
        this.pitchRate += (targetPitch - this.pitchRate) * (dt * 14.0);
        this.rollRate += (targetRoll - this.rollRate) * (dt * 12.0);
        this.yawRate += (targetYaw - this.yawRate) * (dt * 14.0);

        // 3. Apply rotations to orientation quaternion
        const qPitch = Quat.create();
        const qRoll = Quat.create();
        const qYaw = Quat.create();

        Quat.setAxisAngle(qPitch, [1, 0, 0], this.pitchRate * dt);
        Quat.setAxisAngle(qRoll, [0, 0, 1], -this.rollRate * dt);
        Quat.setAxisAngle(qYaw, [0, 1, 0], this.yawRate * dt);

        let deltaRot = Quat.create();
        Quat.multiply(deltaRot, qYaw, qPitch);
        Quat.multiply(deltaRot, deltaRot, qRoll);

        Quat.multiply(this.orientation, this.orientation, deltaRot);
        Quat.normalize(this.orientation, this.orientation);

        // 4. Update direction vectors from orientation
        Quat.transformVec3(this.forward, [0, 0, -1], this.orientation);
        Quat.transformVec3(this.up, [0, 1, 0], this.orientation);
        Quat.transformVec3(this.right, [1, 0, 0], this.orientation);

        // 5. Move ship forward
        Vec3.scaleAndAdd(this.position, this.position, this.forward, this.currentSpeed * dt);

        // 6. Terrain collision & proximity detection
        this.groundHeight = this.terrain.getHeight(this.position[0], this.position[2]);
        this.altitudeASL = this.position[1];
        this.altitudeAGL = this.altitudeASL - this.groundHeight;

        this.proximityWarning = (this.altitudeAGL < 40.0 && this.altitudeAGL > 0);

        if (this.altitudeAGL <= 2.0) {
            this.handleCrash();
        }

        // 7. Update camera & view matrix
        this.updateCamera(dt);
    }

    updateCamera(dt) {
        // Chase cam: trailing smoothly behind and slightly above
        let targetCamPos = Vec3.create();
        Vec3.copy(targetCamPos, this.position);
        Vec3.scaleAndAdd(targetCamPos, targetCamPos, this.forward, -18.0);
        Vec3.scaleAndAdd(targetCamPos, targetCamPos, this.up, 5.5);

        // Prevent chase camera from clipping under the terrain
        let camGround = this.terrain.getHeight(targetCamPos[0], targetCamPos[2]);
        if (targetCamPos[1] < camGround + 3.0) {
            targetCamPos[1] = camGround + 3.0;
        }

        // Smooth camera follow
        Vec3.lerp(this.cameraPos, this.cameraPos, targetCamPos, Math.min(1.0, dt * 12.0));

        let lookTarget = Vec3.create();
        Vec3.scaleAndAdd(lookTarget, this.position, this.forward, 35.0);
        Mat4.lookAt(this.viewMatrix, this.cameraPos, lookTarget, this.up);
    }

    handleCrash() {
        this.hasCrashed = true;
        this.crashTimer = 1.8;
    }

    respawn() {
        this.hasCrashed = false;
        this.position[1] = Math.max(this.groundHeight + 150.0, 180.0);
        Quat.identity(this.orientation);
        this.pitchRate = 0;
        this.rollRate = 0;
        this.yawRate = 0;
        this.currentSpeed = 100.0;
        this.throttle = 0.5;
    }
}
