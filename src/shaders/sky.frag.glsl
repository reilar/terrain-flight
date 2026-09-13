#version 300 es
precision highp float;

in vec3 vDirection;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uTime;

out vec4 fragColor;

// 3D procedural pseudo-random noise
float hash31(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.1, 0.1));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash31(i + vec3(0,0,0)), hash31(i + vec3(1,0,0)), f.x),
                   mix(hash31(i + vec3(0,1,0)), hash31(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash31(i + vec3(0,0,1)), hash31(i + vec3(1,0,1)), f.x),
                   mix(hash31(i + vec3(0,1,1)), hash31(i + vec3(1,1,1)), f.x), f.y), f.z);
}

float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    vec3 shift = vec3(100.0);
    for (int i = 0; i < 4; ++i) {
        v += a * noise(p);
        p = p * 2.0 + shift;
        a *= 0.5;
    }
    return v;
}

// 3D Voronoi / Cellular noise for irregular, natural crater distribution
vec2 voronoi3D(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    float minDist = 10.0;
    float secondDist = 10.0;

    for (int z = -1; z <= 1; z++) {
        for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
                vec3 neighbor = vec3(float(x), float(y), float(z));
                // Jittered random cell center
                vec3 rnd = vec3(
                    hash31(i + neighbor),
                    hash31(i + neighbor + vec3(17.1, 31.7, 47.3)),
                    hash31(i + neighbor + vec3(53.2, 71.9, 11.4))
                );
                vec3 diff = neighbor + rnd - f;
                float dist = length(diff);
                if (dist < minDist) {
                    secondDist = minDist;
                    minDist = dist;
                } else if (dist < secondDist) {
                    secondDist = dist;
                }
            }
        }
    }
    return vec2(minDist, secondDist);
}

void main() {
    vec3 dir = normalize(vDirection);
    vec3 sun = normalize(uSunDir);

    // Deep space gradient: zenith (dark cosmic black) to horizon (deep indigo haze)
    float horizonFactor = clamp(dir.y, 0.0, 1.0);
    vec3 zenithColor = vec3(0.01, 0.015, 0.03);
    vec3 midSkyColor = vec3(0.03, 0.04, 0.08);
    vec3 horizonColor = vec3(0.06, 0.08, 0.15);

    vec3 sky = mix(horizonColor, midSkyColor, smoothstep(0.0, 0.3, horizonFactor));
    sky = mix(sky, zenithColor, smoothstep(0.3, 1.0, horizonFactor));

    // Cosmic Nebula Veil
    float neb = fbm(dir * 3.5 + vec3(0.0, uTime * 0.005, 0.0));
    vec3 nebColor1 = vec3(0.25, 0.05, 0.35); // Magenta/crimson cosmic cloud
    vec3 nebColor2 = vec3(0.04, 0.20, 0.30); // Deep cyan gas
    vec3 nebula = mix(nebColor1, nebColor2, fbm(dir * 2.0)) * pow(neb, 2.5) * 1.5;
    sky += nebula;

    // Alien Primary Sun
    float sunAngle = max(dot(dir, sun), 0.0);
    float sunCore = pow(sunAngle, 500.0);
    float sunCorona = pow(sunAngle, 12.0) * 0.5;
    float sunAtmosphere = pow(sunAngle, 3.0) * 0.2;
    sky += (uSunColor * sunCore * 2.0) + (vec3(1.0, 0.5, 0.2) * sunCorona) + (vec3(0.4, 0.1, 0.2) * sunAtmosphere);

    // Realistic Cratered Moon
    vec3 moonDir = normalize(vec3(-0.6, 0.45, -0.65));
    float cosMoonRadius = 0.970; // Angular size of the moon
    float moonAngle = dot(dir, moonDir);
    
    if (moonAngle > cosMoonRadius) {
        // Build tangent coordinate frame for the moon sphere
        vec3 moonForward = moonDir;
        vec3 moonRight = normalize(cross(moonForward, vec3(0.0, 1.0, 0.0)));
        vec3 moonUp = cross(moonRight, moonForward);

        float sinRadius = sqrt(1.0 - cosMoonRadius * cosMoonRadius);
        vec2 uvDisk = vec2(dot(dir, moonRight), dot(dir, moonUp)) / sinRadius;
        float r2 = dot(uvDisk, uvDisk);

        if (r2 <= 1.0) {
            float zSphere = sqrt(max(0.0, 1.0 - r2));
            // 3D Normal on Moon surface
            vec3 moonNormal = normalize(uvDisk.x * moonRight + uvDisk.y * moonUp + zSphere * moonForward);

            // 3D Coordinates on Moon surface for procedural craters & maria
            vec3 pMoon = moonNormal * 6.0;

            // 1. Realistic Lunar Maria (large dark basaltic plains like Sea of Tranquility, Oceanus Procellarum)
            float mariaNoise = fbm(pMoon * 0.40 + vec3(1.8, 3.2, 5.7));
            float mariaDetail = fbm(pMoon * 1.2 + vec3(4.1, 2.5, 0.9)) * 0.25;
            float mariaMask = smoothstep(0.44, 0.64, mariaNoise + mariaDetail);

            // Natural lunar albedo palette (soft ash-grey highlands, charcoal-grey basalt maria)
            vec3 highlandColor = vec3(0.74, 0.75, 0.77); // Diffuse lunar regolith highlands
            vec3 mariaColor    = vec3(0.28, 0.29, 0.31); // Dark basaltic maria
            vec3 moonAlbedo = mix(highlandColor, mariaColor, mariaMask);

            // 2. Subtle & Sparse Impact Craters (like Tycho, Copernicus, Kepler with ray ejecta)
            vec3 warpP = pMoon + vec3(
                fbm(pMoon * 0.5),
                fbm(pMoon * 0.5 + vec3(5.2, 1.3, 2.8)),
                fbm(pMoon * 0.5 + vec3(1.7, 9.2, 4.1))
            ) * 0.35;

            float craterDetail = 0.0;
            float ejectaRays = 0.0;

            // A few prominent, sparse landmark craters (Tycho / Copernicus style)
            vec2 v1 = voronoi3D(warpP * 0.45 + vec3(7.3, 2.1, 4.5));
            // Only create craters in a fraction of cells for natural sparsity
            float cellHash1 = hash31(floor(warpP * 0.45 + vec3(7.3, 2.1, 4.5)));
            if (cellHash1 > 0.45) {
                float rBasin = 0.22 + 0.08 * cellHash1;
                float rim1 = smoothstep(0.04, 0.0, abs(v1.x - rBasin)) * 0.22;
                float bowl1 = smoothstep(rBasin, 0.0, v1.x) * -0.10;
                float peak1 = smoothstep(0.04, 0.0, v1.x) * 0.08;
                craterDetail += (rim1 + bowl1 + peak1);

                // Subtle bright ray ejecta radiating from large impact sites
                float rayPattern = pow(max(0.0, sin(atan(v1.y, v1.x) * 8.0 + cellHash1 * 12.0)), 6.0);
                ejectaRays += rayPattern * smoothstep(0.9, 0.1, v1.x) * 0.18;
            }

            // Scattered medium craters (sparse)
            vec2 v2 = voronoi3D(warpP * 1.1 + vec3(15.4, 8.8, 12.2));
            float cellHash2 = hash31(floor(warpP * 1.1 + vec3(15.4, 8.8, 12.2)));
            if (cellHash2 > 0.60) {
                float rMed = 0.16 + 0.06 * cellHash2;
                float rim2 = smoothstep(0.03, 0.0, abs(v2.x - rMed)) * 0.14;
                float bowl2 = smoothstep(rMed, 0.0, v2.x) * -0.06;
                craterDetail += (rim2 + bowl2);
            }

            // Fine regolith surface micro-variation
            float regolith = noise(pMoon * 3.5) * 0.04;
            craterDetail += regolith;

            // Subtle normal perturbation for soft shadow on crater rims
            vec3 perturbedNormal = normalize(moonNormal + vec3(craterDetail * 0.18));

            // Apply subtle ejecta brightness & micro-texture
            moonAlbedo += vec3(ejectaRays + max(0.0, craterDetail) * 0.12);
            moonAlbedo *= (0.92 + 0.16 * fbm(pMoon * 1.5));

            // 3. Realistic Lunar Lighting Model (Lambertian diffuse + soft terminator line)
            float NdotL = dot(perturbedNormal, sun);
            // Non-linear limb & diffuse roll-off characteristic of lunar regolith retroreflection
            float moonDiffuse = smoothstep(-0.02, 0.85, NdotL);
            
            // Subtle dark side earthshine
            vec3 darkSideGlow = vec3(0.012, 0.015, 0.025);

            vec3 litMoon = moonAlbedo * (moonDiffuse * vec3(1.02, 1.01, 0.99) + darkSideGlow);

            // Anti-aliased smooth limb transition
            float edgeFade = smoothstep(1.0, 0.97, sqrt(r2));
            sky = mix(sky, litMoon, edgeFade);
        }
    }

    fragColor = vec4(sky, 1.0);
}
