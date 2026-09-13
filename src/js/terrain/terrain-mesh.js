/**
 * Dynamic infinite terrain system
 * Streams a grid of terrain chunks dynamically around the ship position
 */

import { Mat4 } from '../gl/matrix.js';

export class TerrainChunk {
    constructor(gl, generator, gridX, gridZ, size, resolution) {
        this.gl = gl;
        this.generator = generator;
        this.gridX = gridX;
        this.gridZ = gridZ;
        this.size = size;
        this.resolution = resolution;
        this.modelMatrix = Mat4.create();

        this.vao = null;
        this.vbo = null;
        this.nbo = null;
        this.ubo = null;
        this.ibo = null;
        this.indexCount = 0;

        this.initMesh();
        this.updatePosition(gridX, gridZ);
    }

    initMesh() {
        const gl = this.gl;
        const res = this.resolution;
        const vertexCount = (res + 1) * (res + 1);

        this.positions = new Float32Array(vertexCount * 3);
        this.normals = new Float32Array(vertexCount * 3);
        this.uvs = new Float32Array(vertexCount * 2);

        this.indices = new Uint32Array(res * res * 6);
        let ptr = 0;
        for (let z = 0; z < res; z++) {
            for (let x = 0; x < res; x++) {
                let row1 = z * (res + 1) + x;
                let row2 = (z + 1) * (res + 1) + x;

                this.indices[ptr++] = row1;
                this.indices[ptr++] = row2;
                this.indices[ptr++] = row1 + 1;

                this.indices[ptr++] = row1 + 1;
                this.indices[ptr++] = row2;
                this.indices[ptr++] = row2 + 1;
            }
        }
        this.indexCount = this.indices.length;

        this.vao = gl.createVertexArray();
        gl.bindVertexArray(this.vao);

        // Position buffer
        this.vbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
        gl.bufferData(gl.ARRAY_BUFFER, this.positions, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

        // Normal buffer
        this.nbo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.nbo);
        gl.bufferData(gl.ARRAY_BUFFER, this.normals, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

        // UV buffer
        this.ubo = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.ubo);
        gl.bufferData(gl.ARRAY_BUFFER, this.uvs, gl.STATIC_DRAW);
        gl.enableVertexAttribArray(2);
        gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

        // Index buffer
        this.ibo = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this.indices, gl.STATIC_DRAW);

        gl.bindVertexArray(null);
    }

    rebuild(gridX, gridZ) {
        this.gridX = gridX;
        this.gridZ = gridZ;

        const gl = this.gl;
        const res = this.resolution;
        const step = this.size / res;
        const startX = gridX * this.size;
        const startZ = gridZ * this.size;

        let vIdx = 0;
        let uvIdx = 0;

        // Generate vertices
        for (let iz = 0; iz <= res; iz++) {
            const worldZ = startZ + iz * step;
            for (let ix = 0; ix <= res; ix++) {
                const worldX = startX + ix * step;
                const height = this.generator.getHeight(worldX, worldZ);

                this.positions[vIdx] = worldX;
                this.positions[vIdx + 1] = height;
                this.positions[vIdx + 2] = worldZ;

                this.uvs[uvIdx] = ix / res;
                this.uvs[uvIdx + 1] = iz / res;

                vIdx += 3;
                uvIdx += 2;
            }
        }

        // Compute smooth normals using vertex grid differences
        const rowStride = res + 1;
        for (let iz = 0; iz <= res; iz++) {
            const zPrev = Math.max(0, iz - 1);
            const zNext = Math.min(res, iz + 1);
            for (let ix = 0; ix <= res; ix++) {
                const xPrev = Math.max(0, ix - 1);
                const xNext = Math.min(res, ix + 1);

                const currentIdx = (iz * rowStride + ix) * 3;
                const leftIdx = (iz * rowStride + xPrev) * 3;
                const rightIdx = (iz * rowStride + xNext) * 3;
                const downIdx = (zPrev * rowStride + ix) * 3;
                const upIdx = (zNext * rowStride + ix) * 3;

                const dx = this.positions[rightIdx] - this.positions[leftIdx];
                const dyx = this.positions[rightIdx + 1] - this.positions[leftIdx + 1];
                const dz = this.positions[upIdx + 2] - this.positions[downIdx + 2];
                const dyz = this.positions[upIdx + 1] - this.positions[downIdx + 1];

                let nx = -dyx * dz;
                let ny = dx * dz;
                let nz = -dyz * dx;
                let len = Math.hypot(nx, ny, nz);

                if (len > 0.0001) {
                    let inv = 1.0 / len;
                    this.normals[currentIdx] = nx * inv;
                    this.normals[currentIdx + 1] = ny * inv;
                    this.normals[currentIdx + 2] = nz * inv;
                } else {
                    this.normals[currentIdx] = 0;
                    this.normals[currentIdx + 1] = 1.0;
                    this.normals[currentIdx + 2] = 0;
                }
            }
        }

        // Upload to GPU
        gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.positions);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.nbo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.normals);

        gl.bindBuffer(gl.ARRAY_BUFFER, this.ubo);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.uvs);
    }

    updatePosition(gridX, gridZ) {
        this.rebuild(gridX, gridZ);
    }

    draw(shader) {
        const gl = this.gl;
        shader.setMat4('uModel', this.modelMatrix);
        gl.bindVertexArray(this.vao);
        gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);
        gl.bindVertexArray(null);
    }

    destroy() {
        const gl = this.gl;
        gl.deleteBuffer(this.vbo);
        gl.deleteBuffer(this.nbo);
        gl.deleteBuffer(this.ubo);
        gl.deleteBuffer(this.ibo);
        gl.deleteVertexArray(this.vao);
    }
}

export class TerrainManager {
    constructor(gl, generator, chunkSize = 600, gridDimension = 7, resolution = 40) {
        this.gl = gl;
        this.generator = generator;
        this.chunkSize = chunkSize;
        this.gridDimension = gridDimension; // 7x7 = 49 active chunks
        this.resolution = resolution;

        this.chunks = new Map();
        this.centerChunkX = 0;
        this.centerChunkZ = 0;
    }

    getChunkKey(cx, cz) {
        return `${cx},${cz}`;
    }

    update(playerX, playerZ) {
        const currentCenterChunkX = Math.floor((playerX + this.chunkSize * 0.5) / this.chunkSize);
        const currentCenterChunkZ = Math.floor((playerZ + this.chunkSize * 0.5) / this.chunkSize);

        if (this.centerChunkX === currentCenterChunkX && this.centerChunkZ === currentCenterChunkZ && this.chunks.size > 0) {
            return;
        }

        this.centerChunkX = currentCenterChunkX;
        this.centerChunkZ = currentCenterChunkZ;

        const halfDim = Math.floor(this.gridDimension / 2);
        const neededKeys = new Set();

        for (let dz = -halfDim; dz <= halfDim; dz++) {
            for (let dx = -halfDim; dx <= halfDim; dx++) {
                const cx = currentCenterChunkX + dx;
                const cz = currentCenterChunkZ + dz;
                const key = this.getChunkKey(cx, cz);
                neededKeys.add(key);

                if (!this.chunks.has(key)) {
                    const chunk = new TerrainChunk(this.gl, this.generator, cx, cz, this.chunkSize, this.resolution);
                    this.chunks.set(key, chunk);
                }
            }
        }

        // Cleanup out-of-range chunks
        for (const [key, chunk] of this.chunks.entries()) {
            if (!neededKeys.has(key)) {
                chunk.destroy();
                this.chunks.delete(key);
            }
        }
    }

    draw(shader) {
        for (const chunk of this.chunks.values()) {
            chunk.draw(shader);
        }
    }
}
