#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;

uniform mat4 uModel;
uniform mat4 uView;
uniform mat4 uProjection;
uniform vec3 uCameraPos;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vDistance;

void main() {
    vec4 worldPos = uModel * vec4(aPosition, 1.0);
    vWorldPos = worldPos.xyz;
    
    // Normal matrix transformation
    mat3 normalMat = mat3(uModel);
    vNormal = normalize(normalMat * aNormal);
    
    vUv = aUv;
    vDistance = length(uCameraPos - worldPos.xyz);
    
    gl_Position = uProjection * uView * worldPos;
}
