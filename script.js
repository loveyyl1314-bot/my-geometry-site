const canvas = document.getElementById('geoCanvas');
const ctx = canvas.getContext('2d');
const toggleBtn = document.getElementById('toggleBtn');
const speedRange = document.getElementById('speedRange');
const speedValue = document.getElementById('speedValue');
const angleDisplay = document.getElementById('angleDisplay');
const directionRadios = document.getElementsByName('direction');

// State
let isAnimating = false;
let rotationAngle = 0; // Degrees
let speed = 2; // Degrees per frame
let direction = 1; // 1 for CW, -1 for CCW

// Geometry Configuration
const centerX = canvas.width / 2;
const centerY = canvas.height / 2 + 100; // Shift down a bit to give space
const scale = 1.5; // Scale factor for drawing

// Triangle Dimensions
// Left Triangle (ABC): Isosceles Right, C=90.
// Let's say leg length is 150.
const legABC = 150;

// Right Triangle (CDE): Right triangle, C=90, D=30.
// Leg CD is adjacent to 30 deg. Let's make it match the scale.
// If we want them to look like standard set squares, maybe hypotenuse is similar?
// Let's set CD length.
const legCD = 200;
const legCE = legCD * Math.tan(30 * Math.PI / 180); // ~115.47

// Initial Vertices (Relative to C at 0,0)
// Coordinate system: x right, y UP (we will invert y when drawing)

// Triangle ABC (Left)
// Initially: C=(0,0), B=(-legABC, 0), A=(0, legABC)
// This matches the "back to back" setup.
const initialA = { x: 0, y: legABC };
const initialB = { x: -legABC, y: 0 };
const initialC = { x: 0, y: 0 };

// Triangle CDE (Right)
// Fixed: C=(0,0), D=(legCD, 0), E=(0, legCE)
const fixedC = { x: 0, y: 0 };
const fixedD = { x: legCD, y: 0 };
const fixedE = { x: 0, y: legCE };

// Helper: Rotate point (x,y) around (0,0) by angle (degrees)
// Note: Standard math rotation is CCW.
// If we want "Clockwise" to be positive in our UI, we need to handle signs.
// Let's stick to: angle is in degrees.
// x' = x cos(theta) - y sin(theta)
// y' = x sin(theta) + y cos(theta)
// This is CCW rotation.
function rotatePoint(p, angleDeg) {
    const rad = angleDeg * Math.PI / 180;
    return {
        x: p.x * Math.cos(rad) - p.y * Math.sin(rad),
        y: p.x * Math.sin(rad) + p.y * Math.cos(rad)
    };
}

// Helper: Convert math coordinates to canvas coordinates
function toCanvas(p) {
    return {
        x: centerX + p.x * scale,
        y: centerY - p.y * scale // Invert Y
    };
}

// Helper: Get line intersection
// Returns intersection point or null if parallel
function getLineIntersection(p1, p2, p3, p4) {
    const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;
    const x3 = p3.x, y3 = p3.y, x4 = p4.x, y4 = p4.y;

    const denom = (y4 - y3) * (x2 - x1) - (x4 - x3) * (y2 - y1);
    if (denom === 0) return null;

    const ua = ((x4 - x3) * (y1 - y3) - (y4 - y3) * (x1 - x3)) / denom;

    return {
        x: x1 + ua * (x2 - x1),
        y: y1 + ua * (y2 - y1)
    };
}

// Helper: Calculate angle between two lines defined by (p1, p2) and (p3, p4)
// Returns angle in degrees (0-180)
function getAngleBetweenLines(p1, p2, p3, p4) {
    const dx1 = p2.x - p1.x;
    const dy1 = p2.y - p1.y;
    const dx2 = p4.x - p3.x;
    const dy2 = p4.y - p3.y;

    // Dot product
    const dot = dx1 * dx2 + dy1 * dy2;
    // Magnitudes
    const mag1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
    const mag2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);

    if (mag1 === 0 || mag2 === 0) return 0;

    const cosTheta = dot / (mag1 * mag2);
    // Clamp for safety
    const clampedCos = Math.max(-1, Math.min(1, cosTheta));
    let angle = Math.acos(clampedCos) * 180 / Math.PI;

    // We usually want the acute angle or the specific geometric angle.
    // The problem asks for "Angle between AB and ED".
    // Usually this implies the acute angle, or just the angle 0-180.
    // Let's return the value in 0-90 range if it's just "intersection angle",
    // but for geometry problems, sometimes obtuse is valid.
    // Let's return 0-180.
    return angle;
}

function drawTriangle(ctx, p1, p2, p3, color, label1, label2, label3) {
    const c1 = toCanvas(p1);
    const c2 = toCanvas(p2);
    const c3 = toCanvas(p3);

    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.lineTo(c3.x, c3.y);
    ctx.closePath();

    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Labels
    ctx.fillStyle = '#000';
    ctx.font = 'bold 16px Arial';
    ctx.fillText(label1, c1.x + 10, c1.y - 10);
    ctx.fillText(label2, c2.x - 20, c2.y - 10);
    ctx.fillText(label3, c3.x + 10, c3.y + 20);
}

function drawLine(ctx, p1, p2, style = '#000', dashed = false) {
    const c1 = toCanvas(p1);
    const c2 = toCanvas(p2);

    ctx.beginPath();
    ctx.moveTo(c1.x, c1.y);
    ctx.lineTo(c2.x, c2.y);
    ctx.strokeStyle = style;
    ctx.lineWidth = 1.5;
    if (dashed) {
        ctx.setLineDash([5, 5]);
    } else {
        ctx.setLineDash([]);
    }
    ctx.stroke();
    ctx.setLineDash([]);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Calculate current positions
    // Note: Rotation direction.
    // If UI says "Clockwise", we subtract angle?
    // Math rotation is CCW.
    // Let's use `rotationAngle` as the math angle (CCW).
    // If user wants CW, we decrement `rotationAngle`.

    // Current vertices for ABC
    // Note: We rotate A and B. C is fixed at 0,0.
    // But wait, the user says "Left triangle rotates around C".
    // So we rotate A and B around C.

    // Let's interpret `rotationAngle` as the deviation from initial state.
    // Initial state: A on y-axis, B on -x-axis.

    const curA = rotatePoint(initialA, rotationAngle);
    const curB = rotatePoint(initialB, rotationAngle);
    const curC = initialC; // (0,0)

    // Vertices for CDE (Fixed)
    const curD = fixedD;
    const curE = fixedE;

    // Draw Triangles
    // Right Triangle (Fixed) - Light Blue
    drawTriangle(ctx, curC, curD, curE, 'rgba(100, 149, 237, 0.3)', 'C', 'D', 'E');

    // Left Triangle (Rotating) - Light Red
    // Note: C is shared.
    drawTriangle(ctx, curA, curB, curC, 'rgba(255, 99, 71, 0.3)', 'A', 'B', '');

    // Draw Lines AB and ED
    drawLine(ctx, curA, curB, '#d63031', false); // AB Red
    drawLine(ctx, curE, curD, '#0984e3', false); // ED Blue

    // Calculate Intersection of Line AB and Line ED
    const intersection = getLineIntersection(curA, curB, curE, curD);

    if (intersection) {
        // Draw extension lines
        drawLine(ctx, curA, intersection, '#d63031', true);
        drawLine(ctx, curB, intersection, '#d63031', true);
        drawLine(ctx, curE, intersection, '#0984e3', true);
        drawLine(ctx, curD, intersection, '#0984e3', true);

        // Draw Intersection Point
        const cInt = toCanvas(intersection);
        ctx.beginPath();
        ctx.arc(cInt.x, cInt.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#000';
        ctx.fill();

        // Calculate Angle
        let angle = getAngleBetweenLines(curA, curB, curE, curD);

        // Display Angle
        angleDisplay.textContent = angle.toFixed(1) + '°';

        // Draw Angle Arc
        ctx.beginPath();
        ctx.arc(cInt.x, cInt.y, 30, 0, Math.PI * 2); // Just a circle for now?
        // To draw the correct arc is complex (start angle, end angle).
        // Let's just draw a small circle or text near it.
        ctx.fillStyle = 'rgba(0,0,0,0.1)';
        ctx.fill();

        ctx.fillStyle = '#000';
        ctx.font = '14px Arial';
        ctx.fillText(angle.toFixed(1) + '°', cInt.x + 10, cInt.y - 10);
    }
}

function update() {
    if (isAnimating) {
        // Get direction
        let dir = 1;
        for (const radio of directionRadios) {
            if (radio.checked) {
                dir = radio.value === 'cw' ? -1 : 1;
                break;
            }
        }

        // Update angle
        rotationAngle += speed * dir;

        // Keep angle within reasonable bounds if needed, or just let it spin
        // rotationAngle = rotationAngle % 360;
    }

    draw();
    requestAnimationFrame(update);
}

// Event Listeners
toggleBtn.addEventListener('click', () => {
    isAnimating = !isAnimating;
    toggleBtn.textContent = isAnimating ? '停止旋转' : '开始旋转';
    toggleBtn.classList.toggle('stop', isAnimating);
});

speedRange.addEventListener('input', (e) => {
    speed = parseFloat(e.target.value);
    speedValue.textContent = speed;
});

document.getElementById('setAngleBtn').addEventListener('click', () => {
    const target = parseFloat(document.getElementById('targetAngle').value);
    if (isNaN(target)) {
        alert('请输入有效的角度数值');
        return;
    }

    // Stop animation if running
    if (isAnimating) {
        isAnimating = false;
        toggleBtn.textContent = '开始旋转';
        toggleBtn.classList.remove('stop');
    }

    // Calculate required rotation
    // Initial Vector AB: (-150, -150). Angle = 225 deg (or -135)
    // Fixed Vector ED: (200, -115.47). Angle = -30 deg (330)
    // Current Angle AB = 225 + rotationAngle
    // Angle Between = |(225 + rotationAngle) - 330| % 180
    // We want Angle Between = target

    // Let theta_AB_initial = 225
    // Let theta_ED = 330
    // diff = (theta_AB_initial + rotation) - theta_ED
    // |diff| % 180 = target
    // diff = +/- target + 180k
    // rotation = theta_ED - theta_AB_initial +/- target + 180k
    // rotation = 330 - 225 +/- target + 180k
    // rotation = 105 +/- target + 180k

    // We prefer the solution closest to current rotationAngle? 
    // Or just the simplest one (k=0).
    // Let's pick the one that results in the triangle being in a "nice" position.
    // Try 105 + target first.

    rotationAngle = 105 + target;

    // Update immediately
    draw();
});

// Initial Draw
draw();
// Start Loop
requestAnimationFrame(update);
