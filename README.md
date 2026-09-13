# Terrain Flight

An offline procedural 3D landscape flight simulator built from vanilla JavaScript and WebGL 2.0 with custom GLSL shaders.

## Features
- **Procedural Alien Mountain Range:** Infinite multi-octave FBM, domain-warping, and ridged fractal terrain generation with volcanic chasms and crystalline ridges.
- **Dynamic Chunk Streaming:** Seamless infinite terrain grid updated around the spaceship position in real time.
- **Skybox & Atmosphere:** Procedural cosmic nebulas, glowing sun, atmospheric depth fog and an off-worldly moon.
- **Flight Simulator Physics:** Realistic flight inertia, pitch/roll, throttle acceleration, speed boost and terrain collision detection.
- **HUD Overlay:** Real-time vector flight instruments including pitch ladder, airspeed tape, ASL/AGL altitude gauge, compass heading and ground proximity warnings.

## Flight Controls
- **Mouse Movement:** Pan Left / Right (Yaw) and Up / Down (Pitch)
- **A / D:** Roll Left / Right
- **W:** Increase Speed / Accelerate
- **S:** Decrease Speed / Decelerate
- **Left Shift:** Afterburner Boost
- **Q / E:** Extra Rudder Yaw Trim

## Running Locally
Simply open `index.html` in any modern web browser, or serve locally:
```bash
npx serve -l 8080
```
Then navigate to `http://localhost:8080`.
