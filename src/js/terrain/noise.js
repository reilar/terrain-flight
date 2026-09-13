/**
 * 2D simplex and fractal brownian motion (FBM) generator.
 * Used for both CPU terrain height sampling (collision/flight physics) and GPU heightmap generation.
 */

export class SimplexNoise {
    constructor(seed = 1337) {
        this.p = new Uint8Array(256);
        this.perm = new Uint8Array(512);
        this.permMod12 = new Uint8Array(512);

        let s = seed;
        const random = () => {
            s = (s * 9301 + 49297) % 233280;
            return s / 233280;
        };

        for (let i = 0; i < 256; i++) {
            this.p[i] = i;
        }

        for (let i = 255; i > 0; i--) {
            const r = Math.floor(random() * (i + 1));
            const tmp = this.p[i];
            this.p[i] = this.p[r];
            this.p[r] = tmp;
        }

        for (let i = 0; i < 512; i++) {
            this.perm[i] = this.p[i & 255];
            this.permMod12[i] = this.perm[i] % 12;
        }

        this.grad3 = [
            [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
            [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
            [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
        ];

        this.F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
        this.G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
    }

    noise2D(xin, yin) {
        let n0 = 0, n1 = 0, n2 = 0;
        const s = (xin + yin) * this.F2;
        const i = Math.floor(xin + s);
        const j = Math.floor(yin + s);
        const t = (i + j) * this.G2;
        const X0 = i - t;
        const Y0 = j - t;
        const x0 = xin - X0;
        const y0 = yin - Y0;

        let i1, j1;
        if (x0 > y0) {
            i1 = 1;
            j1 = 0;
        } else {
            i1 = 0;
            j1 = 1;
        }

        const x1 = x0 - i1 + this.G2;
        const y1 = y0 - j1 + this.G2;
        const x2 = x0 - 1.0 + 2.0 * this.G2;
        const y2 = y0 - 1.0 + 2.0 * this.G2;

        const ii = i & 255;
        const jj = j & 255;

        let gi0 = this.permMod12[ii + this.perm[jj]];
        let gi1 = this.permMod12[ii + i1 + this.perm[jj + j1]];
        let gi2 = this.permMod12[ii + 1 + this.perm[jj + 1]];

        let t0 = 0.5 - x0 * x0 - y0 * y0;
        if (t0 >= 0) {
            t0 *= t0;
            n0 = t0 * t0 * (this.grad3[gi0][0] * x0 + this.grad3[gi0][1] * y0);
        }

        let t1 = 0.5 - x1 * x1 - y1 * y1;
        if (t1 >= 0) {
            t1 *= t1;
            n1 = t1 * t1 * (this.grad3[gi1][0] * x1 + this.grad3[gi1][1] * y1);
        }

        let t2 = 0.5 - x2 * x2 - y2 * y2;
        if (t2 >= 0) {
            t2 *= t2;
            n2 = t2 * t2 * (this.grad3[gi2][0] * x2 + this.grad3[gi2][1] * y2);
        }

        return 70.0 * (n0 + n1 + n2);
    }
}

export class AlienTerrainGenerator {
    constructor(seed = 42) {
        this.simplex = new SimplexNoise(seed);
        this.warpNoise1 = new SimplexNoise(seed + 101);
        this.warpNoise2 = new SimplexNoise(seed + 202);
        this.ridgeNoise = new SimplexNoise(seed + 303);
        this.biomeNoise = new SimplexNoise(seed + 404);
        this.massifNoise = new SimplexNoise(seed + 505);
    }

    /**
     * Compute realistic alpine & alien mountain elevation at world coordinates (x, z)
     */
    getHeight(x, z) {
        // 1. Biome & continental macro-scale variance (broad plains, rolling hills, towering alpine zones)
        let biome = this.biomeNoise.noise2D(x * 0.000045, z * 0.000045);
        let biomeWeight = 0.5 + 0.5 * biome; // 0..1
        biomeWeight = Math.pow(biomeWeight, 1.6); // Sharpens contrast between lowlands and mountain clusters

        // Massive colossal peaks / mountain massif centers (super-tall alpine spires)
        let massif = Math.max(0.0, this.massifNoise.noise2D(x * 0.00008 + 5.0, z * 0.00008 + 15.0));
        let massifBoost = Math.pow(massif, 2.2) * 1600.0;

        // 2. Tectonic domain warping for natural mountain folding & curving ridgelines
        const warpScale1 = 0.00015;
        const qx = this.warpNoise1.noise2D(x * warpScale1, z * warpScale1);
        const qz = this.warpNoise1.noise2D((x + 600.0) * warpScale1, (z + 600.0) * warpScale1);

        const warpScale2 = 0.00045;
        const rx = this.warpNoise2.noise2D((x + qx * 400.0) * warpScale2, (z + qz * 400.0) * warpScale2);
        const rz = this.warpNoise2.noise2D((x + 1200.0 + qx * 400.0) * warpScale2, (z + 1200.0 + qz * 400.0) * warpScale2);

        const nx = x + rx * 350.0;
        const nz = z + rz * 350.0;

        // 3. High-resolution ridged multifractal spine & alpine peaks
        let height = 0;
        let freq = 0.00018;
        let amp = 850.0;
        let weight = 1.0;

        for (let octave = 0; octave < 6; octave++) {
            let n = this.simplex.noise2D(nx * freq, nz * freq);
            
            // Sharp knife-edge ridged multifractal: 1 - |n|
            let signal = 1.0 - Math.abs(n);
            signal = signal * signal;
            signal *= weight;

            // Multifractal property: higher peaks get more craggy detail
            weight = Math.min(1.0, signal * 1.8);
            if (weight < 0.05) weight = 0.05;

            height += signal * amp;

            // Octave progression
            freq *= 2.15;
            amp *= 0.44;
        }

        // 4. Secondary craggy mountain cross-ridges
        let crossRidge = 1.0 - Math.abs(this.ridgeNoise.noise2D(nx * 0.00035, nz * 0.00035));
        crossRidge = Math.pow(crossRidge, 2.8);
        height += crossRidge * 280.0;

        // 5. Apply mountain peaks
        height += massifBoost;

        // 6. Geological terracing with layered sedimentary mountain ledges
        let terraceStep = 50.0;
        let hTerrace = height / terraceStep;
        let fTerrace = hTerrace - Math.floor(hTerrace);
        let smoothTerrace = fTerrace * fTerrace * (3.0 - 2.0 * fTerrace);
        let terraceOffset = (smoothTerrace - fTerrace) * 5.5;
        height += terraceOffset;

        // 7. Glacial drainage valleys & chasms
        let valleyNoise = this.simplex.noise2D(x * 0.00009 + 10.0, z * 0.00009 + 20.0);
        let valleyMask = Math.pow(Math.abs(valleyNoise), 1.6);
        
        // Scale total height by biome mask for varied terrain elevation
        let finalHeight = (height * (0.20 + 1.10 * biomeWeight)) - 100.0;
        if (valleyMask < 0.18) {
            let chasmDepth = (0.18 - valleyMask) / 0.18;
            finalHeight -= chasmDepth * 220.0;
        }

        return finalHeight;
    }
}
