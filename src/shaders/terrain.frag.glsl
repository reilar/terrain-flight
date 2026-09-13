#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vDistance;

uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uAmbientColor;
uniform vec3 uCameraPos;
uniform float uTime;

out vec4 fragColor;

// Fast 2D pseudo-random hash & value noise (ultra lightweight)
float hash2D(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float fastNoise2D(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    float a = hash2D(i);
    float b = hash2D(i + vec2(1.0, 0.0));
    float c = hash2D(i + vec2(0.0, 1.0));
    float d = hash2D(i + vec2(1.0, 1.0));

    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
    vec3 geomNormal = normalize(vNormal);
    vec3 L = normalize(uSunDir);
    vec3 V = normalize(uCameraPos - vWorldPos);

    float altitude = vWorldPos.y;

    // 1. Fast Micro-Rock and Crag Detail (2D projection based on dominant axis)
    vec2 uvXZ = vWorldPos.xz * 0.04;
    vec2 uvXY = vec2(vWorldPos.x + vWorldPos.z * 0.5, vWorldPos.y) * 0.04;
    
    // Blend planar projections according to surface normal
    float blendFactor = abs(geomNormal.y);
    float rockNoise = mix(fastNoise2D(uvXY), fastNoise2D(uvXZ), blendFactor);
    float microGrain = hash2D(vWorldPos.xz * 0.2);

    // 2. Slope & Curvature
    float slope = 1.0 - max(dot(geomNormal, vec3(0.0, 1.0, 0.0)), 0.0);
    float steepness = smoothstep(0.30, 0.70, slope);

    // 3. Geological Rock Strata & Sedimentary Terraces
    float strata = sin((vWorldPos.y + rockNoise * 6.0) * 0.20);
    float strataPattern = smoothstep(-0.2, 0.8, strata) * 0.22;

    // 4. Realistic Mountain Material Distribution (Brightened & Natural)
    // - Valley / Basalt bedrock: Soft dark slate
    // - Low slopes: Weathered stone & warm mineral scree
    // - Crags / Cliffs: Exposed rugged granite rock
    // - High alpine ridges: Light stone & crags
    // - High peaks: Crisp alpine snow cap
    vec3 basaltDeep   = vec3(0.080, 0.085, 0.105);
    vec3 valleyScree  = vec3(0.160, 0.155, 0.170);
    vec3 rockMid      = vec3(0.245, 0.235, 0.245);
    vec3 cliffGranite = vec3(0.125, 0.120, 0.135);
    vec3 alpineRidge  = vec3(0.290, 0.295, 0.315);
    vec3 snowPeak     = vec3(0.920, 0.940, 0.980);

    // Elevation-based base gradient (re-scaled for towering super-peaks up to 2500m)
    float hNorm = clamp((altitude + 50.0) / 1400.0, 0.0, 1.0);
    vec3 baseRock = mix(basaltDeep, valleyScree, smoothstep(0.0, 0.18, hNorm));
    baseRock = mix(baseRock, rockMid, smoothstep(0.18, 0.45, hNorm));
    baseRock = mix(baseRock, alpineRidge, smoothstep(0.45, 0.72, hNorm));

    // High alpine snow accumulation
    float snowMask = smoothstep(0.55, 0.88, hNorm) * (1.0 - steepness * 0.85);
    baseRock = mix(baseRock, snowPeak, snowMask);

    // Cliff faces reveal dark sheer granite rock + subtle strata lines
    baseRock = mix(baseRock, cliffGranite * (0.88 + strataPattern), steepness);

    // Add high-resolution micro-rock grain
    baseRock *= (0.82 + 0.26 * rockNoise + 0.08 * microGrain);

    // 5. Mountain Lighting Model
    float NdotL = dot(geomNormal, L);
    float wrapDiff = max(0.0, (NdotL + 0.25) / 1.25);
    
    // Ambient Occlusion in valleys and crevices
    float valleyAO = clamp((altitude + 60.0) / 200.0, 0.55, 1.0);
    float ao = valleyAO * (0.80 + 0.20 * rockNoise);

    // Specular highlight for crystalline snow & wet rock
    vec3 H = normalize(L + V);
    float specPow = mix(16.0, 48.0, snowMask);
    float specIntensity = mix(0.10, 0.60, snowMask);
    float spec = pow(max(dot(geomNormal, H), 0.0), specPow) * specIntensity;

    // Subtle planetary/ambient bounce light
    vec3 bounceLight = vec3(0.09, 0.08, 0.12) * max(-geomNormal.y * 0.5 + 0.5, 0.0);

    // Compose Lit Surface
    vec3 litColor = baseRock * (uAmbientColor * ao + uSunColor * wrapDiff * ao + bounceLight)
                  + uSunColor * spec;

    // 7. Atmospheric Depth Fog (Extended for vast panoramic horizon visibility)
    vec3 deepFogColor = vec3(0.045, 0.060, 0.115);
    vec3 sunScattering = vec3(0.42, 0.26, 0.32);
    
    float sunScatteringAmount = max(dot(-V, L), 0.0);
    vec3 finalFogColor = mix(deepFogColor, sunScattering, pow(sunScatteringAmount, 3.5) * 0.65);

    // Ultra-deep distance fog pushed out to ~35,000+ units
    float fogDensity = 0.000038;
    float fogFactor = 1.0 - exp(-pow(vDistance * fogDensity, 1.40));
    fogFactor = clamp(fogFactor, 0.0, 1.0);

    float lowHaze = clamp((160.0 - altitude) / 180.0, 0.0, 0.18);
    fogFactor = clamp(fogFactor + lowHaze * (1.0 - fogFactor), 0.0, 1.0);

    vec3 finalColor = mix(litColor, finalFogColor, fogFactor);

    fragColor = vec4(finalColor, 1.0);
}
