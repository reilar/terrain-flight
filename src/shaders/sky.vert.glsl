#version 300 es
precision highp float;

layout(location = 0) in vec3 aPosition;

uniform mat4 uView;
uniform mat4 uProjection;

out vec3 vDirection;

void main() {
    vDirection = aPosition;
    // Strip translation from view matrix so the celestial dome remains centered at infinity
    mat4 staticView = mat4(mat3(uView));
    vec4 pos = uProjection * staticView * vec4(aPosition, 1.0);
    gl_Position = pos.xyww; // Force depth to z=1.0 (furthest possible)
}
