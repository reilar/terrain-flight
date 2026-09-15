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

        // Filtered mouse velocity for jitter-free tracking
        this.mouseVelX = 0.0;
        this.mouseVelY = 0.0;

        this.cameraPos = Vec3.create(0, 0, 0);
        this.cameraLookTarget = Vec3.create(0, 0, 0);
        this.cameraUp = Vec3.create(0, 1, 0);
        this.viewMatrix = Mat4.create();
        this.cameraInitialized = false;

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
        
        // Calculate instantaneous mouse velocity (pixels / sec)
        const safeDt = Math.max(dt, 0.001);
        const instantVx = dx / safeDt;
        const instantVy = dy / safeDt;

        // Low-pass exponential filter to eliminate mouse polling & RAF aliasing jitter
        const mouseFilter = 1.0 - Math.exp(-22.0 * dt);
        this.mouseVelX += (instantVx - this.mouseVelX) * mouseFilter;
        this.mouseVelY += (instantVy - this.mouseVelY) * mouseFilter;

        // Sensitivity in radians per pixel (smooth, responsive angular control)
        const mouseSensitivity = 0.0020;
        targetPitch -= this.mouseVelY * mouseSensitivity;
        targetYaw -= this.mouseVelX * mouseSensitivity;

        // Smooth angular rates with inertia (frame-rate independent smoothing)
        const pitchSmooth = 1.0 - Math.exp(-14.0 * dt);
        const yawSmooth = 1.0 - Math.exp(-14.0 * dt);
        const rollSmooth = 1.0 - Math.exp(-12.0 * dt);
        this.pitchRate += (targetPitch - this.pitchRate) * pitchSmooth;
        this.rollRate += (targetRoll - this.rollRate) * rollSmooth;
        this.yawRate += (targetYaw - this.yawRate) * yawSmooth;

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

        let targetLook = Vec3.create();
        Vec3.scaleAndAdd(targetLook, this.position, this.forward, 35.0);

        if (!this.cameraInitialized) {
            Vec3.copy(this.cameraPos, targetCamPos);
            Vec3.copy(this.cameraLookTarget, targetLook);
            Vec3.copy(this.cameraUp, this.up);
            this.cameraInitialized = true;
        } else {
            const camFollowDamp = 1.0 - Math.exp(-16.0 * dt);
            Vec3.lerp(this.cameraPos, this.cameraPos, targetCamPos, camFollowDamp);
            Vec3.lerp(this.cameraLookTarget, this.cameraLookTarget, targetLook, camFollowDamp);
            Vec3.lerp(this.cameraUp, this.cameraUp, this.up, camFollowDamp);
        }

        Mat4.lookAt(this.viewMatrix, this.cameraPos, this.cameraLookTarget, this.cameraUp);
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
        this.mouseVelX = 0;
        this.mouseVelY = 0;
        this.cameraInitialized = false;
        this.currentSpeed = 100.0;
        this.throttle = 0.5;
    }
}
