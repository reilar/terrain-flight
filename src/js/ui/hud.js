/**
 * Canvas 2D flight HUD
 */

export class FlightHUD {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d');
        this.resize();
        window.addEventListener('resize', () => this.resize());
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        this.width = window.innerWidth;
        this.height = window.innerHeight;
        this.canvas.width = this.width * dpr;
        this.canvas.height = this.height * dpr;
        this.ctx.scale(dpr, dpr);
    }

    draw(flight, controls) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;
        const cx = w / 2;
        const cy = h / 2;

        ctx.clearRect(0, 0, w, h);

        // HUD Color Schemes
        const primaryColor = flight.proximityWarning ? '#ff3344' : '#00e5ff';
        const dimColor = flight.proximityWarning ? 'rgba(255,51,68,0.35)' : 'rgba(0,229,255,0.35)';

        ctx.strokeStyle = primaryColor;
        ctx.fillStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.font = '12px "Courier New", monospace';

        // 1. Center flight reticle & crosshair
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(cx - 30, cy);
        ctx.lineTo(cx - 18, cy);
        ctx.moveTo(cx + 18, cy);
        ctx.lineTo(cx + 30, cy);
        ctx.moveTo(cx, cy - 30);
        ctx.lineTo(cx, cy - 18);
        ctx.moveTo(cx, cy + 18);
        ctx.lineTo(cx, cy + 30);
        ctx.stroke();

        // 2. Airspeed tape (left side)
        const speedX = cx - 220;
        const currentSpeed = flight.currentSpeed;

        // Vertical boundary line
        ctx.strokeStyle = primaryColor;
        ctx.beginPath();
        ctx.moveTo(speedX, cy - 120);
        ctx.lineTo(speedX, cy + 120);
        ctx.stroke();

        // Header label
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.fillStyle = primaryColor;
        ctx.fillText('IAS KTS', speedX - 60, cy - 130);

        // Fixed-interval smooth scrolling ticks (every 20 kts)
        const speedStep = 20;
        const minSpeedTick = Math.max(0, Math.floor((currentSpeed - 120) / speedStep) * speedStep);
        const maxSpeedTick = Math.ceil((currentSpeed + 120) / speedStep) * speedStep;

        ctx.font = '11px "Courier New", monospace';
        for (let v = minSpeedTick; v <= maxSpeedTick; v += speedStep) {
            let sy = cy - (v - currentSpeed) * 1.5;
            if (sy < cy - 120 || sy > cy + 120) continue;

            // Draw tick line
            ctx.beginPath();
            ctx.moveTo(speedX - 8, sy);
            ctx.lineTo(speedX, sy);
            ctx.stroke();

            // Suppress background tick number when it scrolls behind the center box
            if (Math.abs(sy - cy) > 18) {
                let txt = `${v}`;
                let tw = ctx.measureText(txt).width;
                ctx.fillText(txt, speedX - 14 - tw, sy + 4);
            }
        }

        // Speed readout box with solid opaque background to block background digits
        ctx.fillStyle = 'rgba(2, 8, 18, 0.92)';
        ctx.fillRect(speedX - 68, cy - 16, 68, 32);
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(speedX - 68, cy - 16, 68, 32);

        // Arrow pointer towards tape line
        ctx.beginPath();
        ctx.moveTo(speedX, cy);
        ctx.lineTo(speedX - 6, cy - 5);
        ctx.lineTo(speedX - 6, cy + 5);
        ctx.closePath();
        ctx.fillStyle = primaryColor;
        ctx.fill();

        // Current speed number centered inside box
        ctx.fillStyle = primaryColor;
        ctx.font = 'bold 15px "Courier New", monospace';
        let speedStr = `${Math.round(currentSpeed)}`;
        let stw = ctx.measureText(speedStr).width;
        ctx.fillText(speedStr, speedX - 38 - stw / 2, cy + 5);

        // 3. Altitude tape (right side - ASL & AGL)
        const altX = cx + 220;
        const currentAlt = flight.altitudeASL;

        // Vertical boundary line
        ctx.beginPath();
        ctx.moveTo(altX, cy - 120);
        ctx.lineTo(altX, cy + 120);
        ctx.stroke();

        // Header label
        ctx.font = 'bold 11px "Courier New", monospace';
        ctx.fillText('ASL (M)', altX + 6, cy - 130);

        // Fixed-interval smooth scrolling ticks (every 50m)
        const altStep = 50;
        const minAltTick = Math.floor((currentAlt - 150) / altStep) * altStep;
        const maxAltTick = Math.ceil((currentAlt + 150) / altStep) * altStep;

        ctx.font = '11px "Courier New", monospace';
        for (let v = minAltTick; v <= maxAltTick; v += altStep) {
            let ay = cy - (v - currentAlt) * 0.9;
            if (ay < cy - 120 || ay > cy + 120) continue;

            // Draw tick line
            ctx.beginPath();
            ctx.moveTo(altX, ay);
            ctx.lineTo(altX + 8, ay);
            ctx.stroke();

            // Suppress background tick number when it scrolls behind the center box
            if (Math.abs(ay - cy) > 18) {
                ctx.fillText(`${v}`, altX + 14, ay + 4);
            }
        }

        // Altitude readout box with solid opaque background to block background digits
        ctx.fillStyle = 'rgba(2, 8, 18, 0.92)';
        ctx.fillRect(altX, cy - 16, 75, 32);
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(altX, cy - 16, 75, 32);

        // Arrow pointer towards tape line
        ctx.beginPath();
        ctx.moveTo(altX, cy);
        ctx.lineTo(altX + 6, cy - 5);
        ctx.lineTo(altX + 6, cy + 5);
        ctx.closePath();
        ctx.fillStyle = primaryColor;
        ctx.fill();

        // Current altitude number centered inside box
        ctx.fillStyle = primaryColor;
        ctx.font = 'bold 15px "Courier New", monospace';
        let altStr = `${Math.round(currentAlt)}`;
        let atw = ctx.measureText(altStr).width;
        ctx.fillText(altStr, altX + 40 - atw / 2, cy + 5);

        // Radar altitude (AGL)
        ctx.font = '12px "Courier New", monospace';
        ctx.fillText(`RADAR AGL: ${Math.max(0, Math.round(flight.altitudeAGL))}M`, altX - 25, cy + 145);

        // 4. Pitch & horizon ladder
        ctx.save();
        ctx.translate(cx, cy);

        // Compute pitch & roll angle from forward & up vectors
        const forward = flight.forward;
        const up = flight.up;
        const pitchAngle = Math.asin(clamp(forward[1], -1, 1));
        const rollAngle = Math.atan2(up[0], up[1]);

        ctx.rotate(-rollAngle);

        const pitchStep = 180 / Math.PI;
        const pitchPixels = pitchAngle * pitchStep * 6.0;

        for (let p = -40; p <= 40; p += 10) {
            if (p === 0) {
                // Horizon line
                ctx.lineWidth = 2.0;
                ctx.beginPath();
                ctx.moveTo(-100, pitchPixels);
                ctx.lineTo(-25, pitchPixels);
                ctx.moveTo(25, pitchPixels);
                ctx.lineTo(100, pitchPixels);
                ctx.stroke();
            } else {
                ctx.lineWidth = 1.0;
                let py = pitchPixels - p * 6.0;
                let barW = Math.abs(p) % 20 === 0 ? 45 : 25;
                ctx.beginPath();
                ctx.moveTo(-barW, py);
                ctx.lineTo(-15, py);
                ctx.moveTo(15, py);
                ctx.lineTo(barW, py);
                ctx.stroke();
                ctx.font = '10px "Courier New", monospace';
                ctx.fillText(`${p}`, barW + 5, py + 3);
                ctx.fillText(`${p}`, -barW - 20, py + 3);
            }
        }
        ctx.restore();

        // 5. Compass heading tape
        const compY = 50;
        ctx.fillStyle = 'rgba(2, 8, 18, 0.85)';
        ctx.fillRect(cx - 150, compY - 20, 300, 34);
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(cx - 150, compY - 20, 300, 34);

        let heading = (Math.atan2(forward[0], -forward[2]) * (180 / Math.PI) + 360) % 360;

        ctx.fillStyle = primaryColor;
        ctx.font = 'bold 11px "Courier New", monospace';
        for (let d = -60; d <= 60; d += 15) {
            let deg = (Math.round(heading + d) + 360) % 360;
            let hx = cx + d * 2.2;
            if (hx > cx - 140 && hx < cx + 140) {
                ctx.beginPath();
                ctx.moveTo(hx, compY + 2);
                ctx.lineTo(hx, compY + 11);
                ctx.stroke();

                let label = `${deg}°`;
                if (deg === 0 || deg === 360) label = 'N';
                else if (deg === 90) label = 'E';
                else if (deg === 180) label = 'S';
                else if (deg === 270) label = 'W';

                let lw = ctx.measureText(label).width;
                ctx.fillText(label, hx - lw / 2, compY - 4);
            }
        }

        // Compass pointer mark
        ctx.beginPath();
        ctx.moveTo(cx, compY + 14);
        ctx.lineTo(cx - 6, compY + 22);
        ctx.lineTo(cx + 6, compY + 22);
        ctx.closePath();
        ctx.fillStyle = primaryColor;
        ctx.fill();

        // 6. Throttle & flight state indicators (bottom Left)
        const thrY = h - 60;
        
        // Semi-transparent background plate for readability
        ctx.fillStyle = 'rgba(2, 8, 18, 0.85)';
        ctx.fillRect(25, thrY - 20, 160, 68);
        ctx.strokeStyle = primaryColor;
        ctx.lineWidth = 1.0;
        ctx.strokeRect(25, thrY - 20, 160, 68);

        ctx.fillStyle = primaryColor;
        ctx.font = 'bold 12px "Courier New", monospace';
        ctx.fillText(`THRUST: ${Math.round(flight.throttle * 100)}%`, 35, thrY);
        
        ctx.strokeStyle = primaryColor;
        ctx.strokeRect(35, thrY + 6, 140, 10);
        ctx.fillRect(35, thrY + 6, 140 * flight.throttle, 10);

        // 7. Ground proximity alert
        if (flight.proximityWarning) {
            ctx.fillStyle = '#ff3344';
            ctx.font = 'bold 22px "Courier New", monospace';
            let warnText = '⚠ TERRAIN WARNING - PULL UP ⚠';
            let tw = ctx.measureText(warnText).width;
            ctx.fillText(warnText, cx - tw / 2, cy + 180);
        }

        // 8. Crash overlay
        if (flight.hasCrashed) {
            ctx.fillStyle = 'rgba(255, 0, 30, 0.4)';
            ctx.fillRect(0, 0, w, h);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 36px "Courier New", monospace';
            let crashText = 'IMPACT! RESTARTING...';
            let ctw = ctx.measureText(crashText).width;
            ctx.fillText(crashText, cx - ctw / 2, cy);
        }

        // Controls Instruction overlay when not pointer locked
        if (!controls.isPointerLocked) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
            ctx.fillRect(cx - 210, h - 140, 420, 80);
            ctx.strokeStyle = '#00e5ff';
            ctx.strokeRect(cx - 210, h - 140, 420, 80);

            ctx.fillStyle = '#00e5ff';
            ctx.font = 'bold 13px "Courier New", monospace';
            ctx.fillText('CLICK TO ENGAGE FLIGHT CONTROLS (MOUSE + KEYS)', cx - 190, h - 115);
            ctx.font = '11px "Courier New", monospace';
            ctx.fillStyle = '#b0e0ff';
            ctx.fillText('• Mouse : Pan Left / Right / Up / Down', cx - 180, h - 90);
            ctx.fillText('• A / D : Roll | W / S : Speed | Shift : Boost', cx - 180, h - 72);
        }
    }
}

function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
}
