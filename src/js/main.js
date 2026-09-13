/**
 * Main
 * Orchestrates WebGL context, shaders, infinite terrain, skybox, flight dynamics, and HUD. And a cup of coffee.
 */

import { GLContext, ShaderProgram } from './gl/gl-context.js';
import { Mat4 } from './gl/matrix.js';
import { AlienTerrainGenerator } from './terrain/noise.js';
import { TerrainManager } from './terrain/terrain-mesh.js';
import { SkyDome } from './sky/sky-dome.js';
import { FlightControls } from './flight/controls.js';
import { FlightPhysics } from './flight/flight-physics.js';
import { FlightHUD } from './ui/hud.js';
import terrainVert from '../shaders/terrain.vert.glsl';
import terrainFrag from '../shaders/terrain.frag.glsl';
import skyVert from '../shaders/sky.vert.glsl';
import skyFrag from '../shaders/sky.frag.glsl';

class Application {
    constructor() {
        this.glCtx = new GLContext('gl-canvas');
        this.gl = this.glCtx.gl;

        this.hud = new FlightHUD('hud-canvas');
        this.controls = new FlightControls(this.glCtx.canvas);
        
        this.terrainGen = new AlienTerrainGenerator(42);
        this.flight = new FlightPhysics(this.terrainGen);
        this.sky = new SkyDome(this.gl);
        this.terrain = new TerrainManager(this.gl, this.terrainGen, 3200, 11, 36);

        this.projMatrix = Mat4.create();
        this.lastTime = performance.now();
        this.totalTime = 0;
    }

    async init() {
        this.terrainShader = new ShaderProgram(this.gl, terrainVert, terrainFrag);
        this.skyShader = new ShaderProgram(this.gl, skyVert, skyFrag);

        // WebGL base state
        const gl = this.gl;
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LESS);
        gl.enable(gl.CULL_FACE);
        gl.cullFace(gl.BACK);

        // Start render loop
        requestAnimationFrame((t) => this.render(t));
    }

    render(currentTime) {
        const dt = Math.min((currentTime - this.lastTime) / 1000.0, 0.1);
        this.lastTime = currentTime;
        this.totalTime += dt;

        // 1. Update physics & cControls
        this.flight.update(dt, this.controls);

        // 2. Stream terraincChunks around spaceship
        this.terrain.update(this.flight.position[0], this.flight.position[2]);

        // 3. Update camera matrices
        const gl = this.gl;
        this.glCtx.resize();
        Mat4.perspective(this.projMatrix, 65 * (Math.PI / 180), this.glCtx.aspect, 0.5, 50000.0);

        // Lighting parameters for landscape
        const sunDir = [0.65, 0.35, -0.65];
        const sunColor = [1.10, 0.70, 0.45]; // Brighter warm sunlight
        const ambientColor = [0.15, 0.18, 0.26]; // Brighter ambient fill

        // 4. Render skybox
        gl.clearColor(0.02, 0.03, 0.06, 1.0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        this.skyShader.use();
        this.skyShader.setMat4('uProjection', this.projMatrix);
        this.skyShader.setMat4('uView', this.flight.viewMatrix);
        this.skyShader.setVec3('uSunDir', sunDir);
        this.skyShader.setVec3('uSunColor', sunColor);
        this.skyShader.setFloat('uTime', this.totalTime);
        this.sky.draw(this.skyShader);

        // 5. Render terrain
        this.terrainShader.use();
        this.terrainShader.setMat4('uProjection', this.projMatrix);
        this.terrainShader.setMat4('uView', this.flight.viewMatrix);
        this.terrainShader.setVec3('uCameraPos', this.flight.cameraPos);
        this.terrainShader.setVec3('uSunDir', sunDir);
        this.terrainShader.setVec3('uSunColor', sunColor);
        this.terrainShader.setVec3('uAmbientColor', ambientColor);
        this.terrainShader.setFloat('uTime', this.totalTime);

        this.terrain.draw(this.terrainShader);

        // 6. Draw HUD overlay
        this.hud.draw(this.flight, this.controls);

        requestAnimationFrame((t) => this.render(t));
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const app = new Application();
    app.init().catch(err => {
        console.error('Initialization error:', err);
    });
});
