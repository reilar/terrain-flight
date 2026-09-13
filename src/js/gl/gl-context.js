/**
 * WebGL context and shader hlpers
 */

export class GLContext {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        if (!this.canvas) {
            throw new Error(`Canvas #${canvasId} not found`);
        }

        const options = {
            alpha: false,
            antialias: true,
            depth: true,
            stencil: false,
            powerPreference: 'high-performance'
        };

        this.gl = this.canvas.getContext('webgl2', options);
        if (!this.gl) {
            alert('WebGL 2.0 is required but not supported on this browser/GPU.');
            throw new Error('WebGL 2.0 not supported');
        }

        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
        const displayWidth = Math.floor(this.canvas.clientWidth * dpr);
        const displayHeight = Math.floor(this.canvas.clientHeight * dpr);

        if (this.canvas.width !== displayWidth || this.canvas.height !== displayHeight) {
            this.canvas.width = displayWidth;
            this.canvas.height = displayHeight;
        }
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    }

    get aspect() {
        return this.canvas.width / (this.canvas.height || 1);
    }
}

export class ShaderProgram {
    constructor(gl, vertexSource, fragmentSource) {
        this.gl = gl;
        this.program = this.createProgram(vertexSource, fragmentSource);
        this.uniformLocations = new Map();
        this.attributeLocations = new Map();
    }

    createShader(type, source) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source.trim());
        gl.compileShader(shader);

        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            const info = gl.getShaderInfoLog(shader);
            gl.deleteShader(shader);
            throw new Error(`Shader compilation error: ${info}`);
        }
        return shader;
    }

    createProgram(vertexSource, fragmentSource) {
        const gl = this.gl;
        const vertShader = this.createShader(gl.VERTEX_SHADER, vertexSource);
        const fragShader = this.createShader(gl.FRAGMENT_SHADER, fragmentSource);

        const program = gl.createProgram();
        gl.attachShader(program, vertShader);
        gl.attachShader(program, fragShader);
        gl.linkProgram(program);

        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const info = gl.getProgramInfoLog(program);
            gl.deleteProgram(program);
            throw new Error(`Program link error: ${info}`);
        }

        gl.deleteShader(vertShader);
        gl.deleteShader(fragShader);
        return program;
    }

    use() {
        this.gl.useProgram(this.program);
    }

    getUniformLocation(name) {
        if (!this.uniformLocations.has(name)) {
            this.uniformLocations.set(name, this.gl.getUniformLocation(this.program, name));
        }
        return this.uniformLocations.get(name);
    }

    getAttribLocation(name) {
        if (!this.attributeLocations.has(name)) {
            this.attributeLocations.set(name, this.gl.getAttribLocation(this.program, name));
        }
        return this.attributeLocations.get(name);
    }

    setMat4(name, mat4Array) {
        const loc = this.getUniformLocation(name);
        if (loc !== null) {
            this.gl.uniformMatrix4fv(loc, false, mat4Array);
        }
    }

    setVec3(name, x, y, z) {
        const loc = this.getUniformLocation(name);
        if (loc !== null) {
            if (x.length !== undefined) {
                this.gl.uniform3fv(loc, x);
            } else {
                this.gl.uniform3f(loc, x, y, z);
            }
        }
    }

    setFloat(name, val) {
        const loc = this.getUniformLocation(name);
        if (loc !== null) {
            this.gl.uniform1f(loc, val);
        }
    }

    setInt(name, val) {
        const loc = this.getUniformLocation(name);
        if (loc !== null) {
            this.gl.uniform1i(loc, val);
        }
    }
}
