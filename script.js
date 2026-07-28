const fileInput = document.getElementById('file-input');
const fileInputAlt = document.getElementById('file-input-alt');
const uploadContainer = document.getElementById('upload-container');
const canvasContainer = document.getElementById('canvas-container');
const editorFooter = document.getElementById('editor-footer');
const actionButtons = document.getElementById('action-buttons');
const canvas = document.getElementById('imageCanvas');
const ctx = canvas.getContext('2d');
const resetViewBtn = document.getElementById('reset-view-btn');

let img = new Image();
let originalImageWidth = 0;
let originalImageHeight = 0;

let rotation = 0;
let flipH = 1;
let flipV = 1;
let currentCrop = null;

let brightness = 100;
let contrast = 100;
let saturation = 100;
let currentFilter = 'none';

let texts = [];
let doodles = [];
let redoStack = []; 
let isDrawing = false;
let currentDoodlePath = null;

// Text Interaction States
let selectedTextIndex = null;
let currentTextSize = 40;
let isDragging = false;
let isRotating = false;
let isScaling = false;
let startX = 0;
let startY = 0;

// Text Pinch Zoom Variables
let isPinching = false;
let initialPinchDist = 0;
let initialPinchAngle = 0;
let initialTextScale = 1;
let initialTextAngle = 0;

// Canvas Global Zoom & Pan Variables
let canvasZoom = 1;
let canvasPanX = 0;
let canvasPanY = 0;
let isCanvasPinching = false;
let lastPinchDist = 0;
let lastPanX = 0;
let lastPanY = 0;

function resetCanvasView() {
    canvasZoom = 1;
    canvasPanX = 0;
    canvasPanY = 0;
    canvas.style.transform = `translate(0px, 0px) scale(1)`;
    resetViewBtn.classList.add('hidden');
}

resetViewBtn.addEventListener('click', resetCanvasView);

function handleImageUpload(e) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
}

fileInput.addEventListener('change', handleImageUpload);
fileInputAlt.addEventListener('change', handleImageUpload);

img.onload = function() {
    originalImageWidth = img.width;
    originalImageHeight = img.height;
    
    canvas.width = img.width;
    canvas.height = img.height;

    uploadContainer.classList.add('hidden');
    canvasContainer.classList.remove('hidden');
    editorFooter.classList.remove('hidden');
    actionButtons.classList.remove('hidden');

    currentCrop = null;
    resetCanvasView();
    applyAllTransformations();
};

function applyAllTransformations() {
    if (!img.src) return;

    let sourceX = 0, sourceY = 0, sourceWidth = originalImageWidth, sourceHeight = originalImageHeight;

    if (currentCrop) {
        let targetRatio = 1;
        switch (currentCrop) {
            case '1:1': targetRatio = 1 / 1; break;
            case '16:9': targetRatio = 16 / 9; break;
            case '9:16': targetRatio = 9 / 16; break;
            case '3:4': targetRatio = 3 / 4; break;
            case '4:3': targetRatio = 4 / 3; break;
            case '3:2': targetRatio = 3 / 2; break;
            case '2:3': targetRatio = 2 / 3; break;
            case '7:5': targetRatio = 7 / 5; break;
            case '5:7': targetRatio = 5 / 7; break;
        }

        const imgRatio = originalImageWidth / originalImageHeight;
        if (imgRatio > targetRatio) {
            sourceHeight = originalImageHeight;
            sourceWidth = originalImageHeight * targetRatio;
            sourceX = (originalImageWidth - sourceWidth) / 2;
        } else {
            sourceWidth = originalImageWidth;
            sourceHeight = originalImageWidth / targetRatio;
            sourceY = (originalImageHeight - sourceHeight) / 2;
        }
    }

    if (rotation === 90 || rotation === 270) {
        canvas.width = sourceHeight; canvas.height = sourceWidth;
    } else {
        canvas.width = sourceWidth; canvas.height = sourceHeight;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(flipH, flipV);
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) ${getFilterString(currentFilter)}`;
    ctx.drawImage(img, sourceX, sourceY, sourceWidth, sourceHeight, -sourceWidth / 2, -sourceHeight / 2, sourceWidth, sourceHeight);
    ctx.restore();

    // Doodles Drawing Logic (Offscreen Canvas)
    const dCanvas = document.createElement('canvas');
    dCanvas.width = canvas.width; dCanvas.height = canvas.height;
    const dCtx = dCanvas.getContext('2d');

    // Naye draw function ka use (Jo 9 tarah ke brushes support karta hai)
    doodles.forEach(path => drawDoodlePath(dCtx, path));

    if (isDrawing && currentDoodlePath) {
        drawDoodlePath(dCtx, currentDoodlePath);
    }

    ctx.drawImage(dCanvas, 0, 0);


    // Draw Texts
    texts.forEach((t, index) => {
        ctx.save();
        ctx.translate(t.x, t.y); ctx.rotate(t.angle); ctx.scale(t.scale, t.scale);
        ctx.font = `${t.size}px system-ui, sans-serif`; ctx.fillStyle = t.color; ctx.fillText(t.text, 0, 0);

        if (index === selectedTextIndex) {
            const metrics = ctx.measureText(t.text);
            ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 2 / t.scale; ctx.setLineDash([4 / t.scale, 4 / t.scale]);
            ctx.strokeRect(-4, -t.size, metrics.width + 8, t.size + 8);

            ctx.setLineDash([]); ctx.fillStyle = '#2563eb'; ctx.beginPath(); ctx.arc(metrics.width / 2, -t.size - 25, 10, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(metrics.width / 2, -t.size - 25, 5, 0, Math.PI * 1.5); ctx.stroke();
            ctx.fillStyle = '#2563eb'; ctx.fillRect(metrics.width + 4, 4, 12, 12);
        }
        ctx.restore();
    });
}

function getFilterString(filterName) {
    switch (filterName) {
        case 'grayscale': return 'grayscale(100%)';
        case 'sepia': return 'sepia(100%)';
        case 'invert': return 'invert(100%)';
        case 'blur': return 'blur(5px)';
        default: return '';
    }
}

function rotateImage() { rotation = (rotation + 90) % 360; applyAllTransformations(); }
function flipImage(direction) { if (direction === 'h') flipH *= -1; if (direction === 'v') flipV *= -1; applyAllTransformations(); }
function cropImageAspect(aspect) { currentCrop = (aspect === 'reset') ? null : aspect; applyAllTransformations(); }

document.getElementById('brightness').addEventListener('input', (e) => { brightness = e.target.value; document.getElementById('val-brightness').innerText = brightness; applyAllTransformations(); });
document.getElementById('contrast').addEventListener('input', (e) => { contrast = e.target.value; document.getElementById('val-contrast').innerText = contrast; applyAllTransformations(); });
document.getElementById('saturation').addEventListener('input', (e) => { saturation = e.target.value; document.getElementById('val-saturation').innerText = saturation; applyAllTransformations(); });

document.getElementById('reset-adjust').addEventListener('click', () => {
    brightness = 100; contrast = 100; saturation = 100;
    document.getElementById('brightness').value = 100; document.getElementById('contrast').value = 100; document.getElementById('saturation').value = 100;
    document.getElementById('val-brightness').innerText = '100'; document.getElementById('val-contrast').innerText = '100'; document.getElementById('val-saturation').innerText = '100';
    applyAllTransformations();
});

function applyFilter(filterName) {
    currentFilter = filterName;
    document.querySelectorAll('.filter-btn').forEach(btn => btn.classList.remove('active-filter'));
    event.target.classList.add('active-filter');
    applyAllTransformations();
}

const textSizeInput = document.getElementById('text-size-input');
textSizeInput.addEventListener('input', (e) => {
    let val = parseInt(e.target.value);
    if (isNaN(val)) return;
    currentTextSize = Math.max(8, Math.min(500, val));
    if (selectedTextIndex !== null && texts[selectedTextIndex]) { texts[selectedTextIndex].size = currentTextSize; applyAllTransformations(); }
});

document.getElementById('text-size-plus').addEventListener('click', () => {
    if (currentTextSize < 500) { currentTextSize += 4; textSizeInput.value = currentTextSize; if (selectedTextIndex !== null && texts[selectedTextIndex]) { texts[selectedTextIndex].size = currentTextSize; applyAllTransformations(); } }
});
document.getElementById('text-size-minus').addEventListener('click', () => {
    if (currentTextSize > 8) { currentTextSize -= 4; textSizeInput.value = currentTextSize; if (selectedTextIndex !== null && texts[selectedTextIndex]) { texts[selectedTextIndex].size = currentTextSize; applyAllTransformations(); } }
});

document.getElementById('add-text-btn').addEventListener('click', () => {
    const textInput = document.getElementById('text-input'); const textColor = document.getElementById('text-color').value;
    if (!textInput.value.trim()) return;
    texts.push({ text: textInput.value, color: textColor, size: currentTextSize, x: canvas.width / 2, y: canvas.height / 2, angle: 0, scale: 1 });
    selectedTextIndex = texts.length - 1; textInput.value = ''; applyAllTransformations();
});

document.getElementById('update-text-btn').addEventListener('click', () => {
    if (selectedTextIndex === null || texts[selectedTextIndex] === undefined) { alert("Pehle text select karein!"); return; }
    const textInput = document.getElementById('text-input');
    if (textInput.value.trim() !== '') texts[selectedTextIndex].text = textInput.value;
    texts[selectedTextIndex].color = document.getElementById('text-color').value; texts[selectedTextIndex].size = currentTextSize; textInput.value = ''; applyAllTransformations();
});
document.getElementById('delete-text-btn').addEventListener('click', () => {
    if (selectedTextIndex === null || texts[selectedTextIndex] === undefined) return;
    texts.splice(selectedTextIndex, 1); selectedTextIndex = null; applyAllTransformations();
});

function getPinchDistance(touches) { return Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY); }
function getPinchAngle(touches) { return Math.atan2(touches[1].clientY - touches[0].clientY, touches[1].clientX - touches[0].clientX); }

function getEventPos(e) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const clientX = (e.touches && e.touches.length > 0) ? e.touches[0].clientX : e.clientX;
    const clientY = (e.touches && e.touches.length > 0) ? e.touches[0].clientY : e.clientY;
    
    return {
        x: (clientX - rect.left) * scaleX,
        y: (clientY - rect.top) * scaleY
    };
}

const doodleToggle = document.getElementById('doodle-toggle');
const eraserToggle = document.getElementById('eraser-toggle');

document.getElementById('undo-btn').addEventListener('click', () => {
    if (doodles.length > 0) { redoStack.push(doodles.pop()); applyAllTransformations(); }
});
document.getElementById('redo-btn').addEventListener('click', () => {
    if (redoStack.length > 0) { doodles.push(redoStack.pop()); applyAllTransformations(); }
});

canvas.addEventListener('mousedown', startAction);
canvas.addEventListener('touchstart', (e) => { startAction(e); e.preventDefault(); }, { passive: false });
canvas.addEventListener('mousemove', moveAction);
canvas.addEventListener('touchmove', (e) => { moveAction(e); e.preventDefault(); }, { passive: false });
canvas.addEventListener('mouseup', endAction);
canvas.addEventListener('touchend', endAction);
canvas.addEventListener('touchcancel', endAction);

function startAction(e) {
    // 2 Fingers Touch Logic (Canvas vs Text)
    if (e.touches && e.touches.length === 2) {
        isDrawing = false; // Cancel accidental drawing from first touch
        currentDoodlePath = null;
           if (doodleToggle.checked || eraserToggle.checked) {
        isDrawing = true;
        redoStack = []; 
        currentDoodlePath = {
            isEraser: eraserToggle.checked,
            brushType: document.getElementById('brush-type-select').value, // YAHAN CHANGE HUA HAI
            color: eraserToggle.checked ? '#000000' : document.getElementById('doodle-color').value, 
            size: Number(document.getElementById('doodle-size').value),
            points: [pos]
        };
        return;
    }
 
        
        if (selectedTextIndex !== null) {
            // Text Pinch
            isPinching = true;
            initialPinchDist = getPinchDistance(e.touches);
            initialPinchAngle = getPinchAngle(e.touches);
            initialTextScale = texts[selectedTextIndex].scale;
            initialTextAngle = texts[selectedTextIndex].angle;
        } else {
            // Image/Canvas Pinch & Pan
            isCanvasPinching = true;
            lastPinchDist = getPinchDistance(e.touches);
            lastPanX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
            lastPanY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
            resetViewBtn.classList.remove('hidden');
        }
        isDragging = isRotating = isScaling = false;
        applyAllTransformations(); 
        return; 
    }

    const pos = getEventPos(e);

    if (doodleToggle.checked || eraserToggle.checked) {
        isDrawing = true;
        redoStack = []; 
        currentDoodlePath = {
            isEraser: eraserToggle.checked,
            color: eraserToggle.checked ? '#000000' : document.getElementById('doodle-color').value, 
            size: Number(document.getElementById('doodle-size').value),
            points: [pos]
        };
        return;
    }

    if (selectedTextIndex !== null) {
        let t = texts[selectedTextIndex]; ctx.font = `${t.size}px system-ui, sans-serif`; const metrics = ctx.measureText(t.text);
        let rotHandleX = t.x + Math.cos(t.angle - Math.PI/2) * (t.size + 25) * t.scale; let rotHandleY = t.y + Math.sin(t.angle - Math.PI/2) * (t.size + 25) * t.scale;
        if (Math.hypot(pos.x - rotHandleX, pos.y - rotHandleY) < 35) { isRotating = true; startX = pos.x; startY = pos.y; return; }

        let resizeHandleX = t.x + (metrics.width * t.scale * Math.cos(t.angle)) + (15 * Math.sin(t.angle)); let resizeHandleY = t.y + (metrics.width * t.scale * Math.sin(t.angle)) + (15 * Math.cos(t.angle));
        if (Math.hypot(pos.x - resizeHandleX, pos.y - resizeHandleY) < 35) { isScaling = true; startX = pos.x; startY = pos.y; return; }
    }

    selectedTextIndex = null;
    for (let i = texts.length - 1; i >= 0; i--) {
        let t = texts[i]; ctx.font = `${t.size}px system-ui, sans-serif`; const metrics = ctx.measureText(t.text);
        let dx = pos.x - t.x; let dy = pos.y - t.y; let localX = dx * Math.cos(-t.angle) - dy * Math.sin(-t.angle); let localY = dy * Math.cos(-t.angle) + dx * Math.sin(-t.angle);
        if (localX >= -10 && localX <= metrics.width * t.scale + 10 && localY >= -t.size * t.scale - 10 && localY <= 10) {
            selectedTextIndex = i; isDragging = true; startX = pos.x - t.x; startY = pos.y - t.y;
            currentTextSize = t.size; textSizeInput.value = currentTextSize; document.getElementById('text-color').value = t.color; document.getElementById('text-input').value = t.text;
            break;
        }
    }
    applyAllTransformations();
}

function moveAction(e) {
    if (isPinching && e.touches && e.touches.length === 2 && selectedTextIndex !== null) {
        const currentDist = getPinchDistance(e.touches); const currentAngle = getPinchAngle(e.touches);
        let t = texts[selectedTextIndex];
        t.scale = Math.max(0.1, initialTextScale * (currentDist / initialPinchDist));
        t.angle = initialTextAngle + (currentAngle - initialPinchAngle);
        applyAllTransformations();
        return; 
    }

    if (isCanvasPinching && e.touches && e.touches.length === 2) {
        const currentDist = getPinchDistance(e.touches);
        const currentPanX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const currentPanY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        
        const zoomDelta = currentDist / lastPinchDist;
        canvasZoom = Math.max(0.5, Math.min(10, canvasZoom * zoomDelta));
        
        canvasPanX += (currentPanX - lastPanX);
        canvasPanY += (currentPanY - lastPanY);
        
        canvas.style.transform = `translate(${canvasPanX}px, ${canvasPanY}px) scale(${canvasZoom})`;
        
        lastPinchDist = currentDist; lastPanX = currentPanX; lastPanY = currentPanY;
        return;
    }

    const pos = getEventPos(e);

    if (isDrawing && (doodleToggle.checked || eraserToggle.checked) && currentDoodlePath) {
        currentDoodlePath.points.push(pos); applyAllTransformations();
    } else if (isDragging && selectedTextIndex !== null) {
        texts[selectedTextIndex].x = pos.x - startX; texts[selectedTextIndex].y = pos.y - startY; applyAllTransformations();
    } else if (isRotating && selectedTextIndex !== null) {
        let t = texts[selectedTextIndex]; t.angle = Math.atan2(pos.y - t.y, pos.x - t.x) + Math.PI / 2; applyAllTransformations();
    } else if (isScaling && selectedTextIndex !== null) {
        let t = texts[selectedTextIndex]; let dist = Math.hypot(pos.x - t.x, pos.y - t.y); t.scale = Math.max(0.3, dist / 80); applyAllTransformations();
    }
}

function endAction(e) {
    if (e.type.startsWith('touch') && (!e.touches || e.touches.length < 2)) {
        isPinching = false;
        
        if (isCanvasPinching) {
            isCanvasPinching = false;
            isDrawing = false; // Ensure it doesn't draw a random dot when lifting fingers
            return; 
        }
    }

    if (isDrawing && (doodleToggle.checked || eraserToggle.checked) && currentDoodlePath) {
        isDrawing = false; doodles.push(currentDoodlePath); currentDoodlePath = null; applyAllTransformations();
    }
    isDragging = isRotating = isScaling = false;
}

function switchPanel(panelName, event) {
    document.querySelectorAll('.tools-content').forEach(panel => panel.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('active'));
    document.getElementById('panel-' + panelName).classList.add('active'); event.currentTarget.classList.add('active');
}

document.getElementById('save-btn').addEventListener('click', () => {
    resetCanvasView(); // Reset zoom before saving to avoid transform glitches
    const oldSelection = selectedTextIndex; selectedTextIndex = null;
    let wasDoodleChecked = doodleToggle.checked; let wasEraserChecked = eraserToggle.checked;
    doodleToggle.checked = false; eraserToggle.checked = false;
    applyAllTransformations();

    const link = document.createElement('a'); link.download = 'edited-photo.png'; link.href = canvas.toDataURL(); link.click();

    selectedTextIndex = oldSelection; doodleToggle.checked = wasDoodleChecked; eraserToggle.checked = wasEraserChecked; applyAllTransformations();
});
// --- NEW FEATURES ---

// 1. Brush Size Number Display Logic
document.getElementById('doodle-size').addEventListener('input', (e) => {
    document.getElementById('val-doodle-size').innerText = e.target.value;
});

// 2. Eyedropper (Color Picker) Logic
document.getElementById('color-picker-btn').addEventListener('click', async () => {
    // Check if the browser supports the EyeDropper API (Supported in modern Chrome/Edge)
    if (!window.EyeDropper) {
        alert("Aapka browser Eyedropper tool support nahi karta. Kripya naya Chrome ya Edge browser use karein.");
        return;
    }
    
    try {
        const eyeDropper = new EyeDropper();
        const result = await eyeDropper.open();
        
        // Jo color pick hua hai, use color input mein set kar do
        document.getElementById('doodle-color').value = result.sRGBHex;
        
  
