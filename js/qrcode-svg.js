/**
 * Lightweight, zero-dependency ISO/IEC 18004 QR Code SVG generator (Byte mode, EC Level M, Versions 1-10).
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function rsComputeEc(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Uint8Array(data.length + ecCount);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
            for (let j = 0; j < gen.length; j++) {
                res[i + j] ^= gfMul(gen[j], coef);
            }
        }
    }
    return res.slice(data.length);
}

// Version 1-10 parameters for Error Correction Level M:
// [totalCodewords, ecPerBlock, [[count, dataPerBlock], ...]]
const VERSION_M_SPECS = [
    null,
    [26, 10, [[1, 16]]],
    [44, 16, [[1, 28]]],
    [70, 26, [[1, 44]]],
    [100, 18, [[2, 32]]],
    [134, 24, [[2, 43]]],
    [172, 16, [[4, 27]]],
    [196, 18, [[4, 31]]],
    [242, 22, [[2, 38], [2, 39]]],
    [292, 22, [[3, 36], [2, 37]]],
    [346, 26, [[4, 43], [1, 44]]]
];

const ALIGNMENT_COORDS = [
    null,
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50]
];

function computeFormatBits(ecBits, maskPattern) {
    const data = (ecBits << 3) | maskPattern;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
        if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
}

function computeVersionBits(version) {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
        if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | rem;
}

function encodeData(bytes) {
    let version = -1;
    for (let v = 1; v < VERSION_M_SPECS.length; v++) {
        const [, , groups] = VERSION_M_SPECS[v];
        const dataCap = groups.reduce((sum, [cnt, d]) => sum + cnt * d, 0);
        const ccBits = v >= 10 ? 16 : 8;
        const neededBits = 4 + ccBits + bytes.length * 8;
        if (neededBits <= dataCap * 8) {
            version = v;
            break;
        }
    }
    if (version === -1) {
        throw new Error('Text too long for QR Versions 1-10');
    }

    const [, ecPerBlock, groups] = VERSION_M_SPECS[version];
    const dataCap = groups.reduce((sum, [cnt, d]) => sum + cnt * d, 0);
    const ccBits = version >= 10 ? 16 : 8;

    const bits = [];
    const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ccBits);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = dataCap * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < maxBits) {
        pushBits(padBytes[padIdx % 2], 8);
        padIdx++;
    }

    const rawData = new Uint8Array(dataCap);
    for (let i = 0; i < dataCap; i++) {
        let val = 0;
        for (let b = 0; b < 8; b++) val = (val << 1) | bits[i * 8 + b];
        rawData[i] = val;
    }

    // Split into RS blocks and interleave
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const [cnt, blockDataLen] of groups) {
        for (let i = 0; i < cnt; i++) {
            const slice = rawData.slice(offset, offset + blockDataLen);
            offset += blockDataLen;
            dataBlocks.push(slice);
            ecBlocks.push(rsComputeEc(slice, ecPerBlock));
        }
    }

    const finalBytes = [];
    const maxDataLen = Math.max(...dataBlocks.map(b => b.length));
    for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) {
            if (i < blk.length) finalBytes.push(blk[i]);
        }
    }
    for (let i = 0; i < ecPerBlock; i++) {
        for (const blk of ecBlocks) {
            finalBytes.push(blk[i]);
        }
    }

    return { version, codewords: finalBytes };
}

function buildMatrix(version, codewords) {
    const size = version * 4 + 17;
    const modules = Array.from({ length: size }, () => new Int8Array(size)); // 0/1
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));  // 1 if reserved

    const setFunc = (r, c, val) => {
        if (r < 0 || r >= size || c < 0 || c >= size) return;
        modules[r][c] = val ? 1 : 0;
        isFunc[r][c] = 1;
    };

    const drawFinder = (top, left) => {
        for (let dr = -1; dr <= 7; dr++) {
            for (let dc = -1; dc <= 7; dc++) {
                const r = top + dr;
                const c = left + dc;
                if (r < 0 || r >= size || c < 0 || c >= size) continue;
                const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
                const dark = inOuter && dist !== 2;
                setFunc(r, c, dark);
            }
        }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const coords = ALIGNMENT_COORDS[version];
    for (const r of coords) {
        for (const c of coords) {
            if (isFunc[r][c]) continue;
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    const dist = Math.max(Math.abs(dr), Math.abs(dc));
                    setFunc(r + dr, c + dc, dist !== 1);
                }
            }
        }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
        if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
        if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
    }

    // Dark module
    setFunc(size - 8, 8, 1);

    // Reserve format info cells
    for (let i = 0; i <= 8; i++) {
        if (i !== 6) {
            isFunc[8][i] = 1;
            isFunc[i][8] = 1;
        }
    }
    for (let i = 0; i < 8; i++) {
        isFunc[8][size - 1 - i] = 1;
        if (i < 7) isFunc[size - 1 - i][8] = 1;
    }

    // Version info (>= 7)
    if (version >= 7) {
        const vBits = computeVersionBits(version);
        for (let i = 0; i < 18; i++) {
            const bit = (vBits >> i) & 1;
            const a = Math.floor(i / 3);
            const b = (i % 3) + size - 11;
            setFunc(a, b, bit);
            setFunc(b, a, bit);
        }
    }

    // Place data bits in zig-zag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let step = 0; step < size; step++) {
            const r = upward ? size - 1 - step : step;
            for (let j = 0; j < 2; j++) {
                const c = right - j;
                if (!isFunc[r][c]) {
                    let dark = 0;
                    if (bitIdx < totalBits) {
                        dark = (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1;
                        bitIdx++;
                    }
                    modules[r][c] = dark;
                }
            }
        }
        upward = !upward;
    }

    return { size, modules, isFunc };
}

const MASK_FNS = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (_, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
];

function applyFormatAndMask(base, maskId) {
    const { size, modules, isFunc } = base;
    const grid = modules.map(row => new Int8Array(row));
    const maskFn = MASK_FNS[maskId];

    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (!isFunc[r][c] && maskFn(r, c)) {
                grid[r][c] ^= 1;
            }
        }
    }

    // EC Level M = 0b00
    const fmt = computeFormatBits(0b00, maskId);
    for (let i = 0; i < 6; i++) grid[8][i] = (fmt >> i) & 1;
    grid[8][7] = (fmt >> 6) & 1;
    grid[8][8] = (fmt >> 7) & 1;
    grid[7][8] = (fmt >> 8) & 1;
    for (let i = 9; i < 15; i++) grid[14 - i][8] = (fmt >> i) & 1;

    for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = (fmt >> i) & 1;
    for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = (fmt >> i) & 1;

    return grid;
}

function penaltyScore(grid) {
    const size = grid.length;
    let score = 0;

    // Rule 1: 5+ consecutive same color in row/col
    for (let r = 0; r < size; r++) {
        let runColor = grid[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
            if (grid[r][c] === runColor) {
                runLen++;
            } else {
                if (runLen >= 5) score += 3 + (runLen - 5);
                runColor = grid[r][c];
                runLen = 1;
            }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
    }
    for (let c = 0; c < size; c++) {
        let runColor = grid[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
            if (grid[r][c] === runColor) {
                runLen++;
            } else {
                if (runLen >= 5) score += 3 + (runLen - 5);
                runColor = grid[r][c];
                runLen = 1;
            }
        }
        if (runLen >= 5) score += 3 + (runLen - 5);
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            const v = grid[r][c];
            if (grid[r][c + 1] === v && grid[r + 1][c] === v && grid[r + 1][c + 1] === v) {
                score += 3;
            }
        }
    }

    // Rule 3: Finder-like 1:1:3:1:1 patterns
    const checkLine = (arr) => {
        for (let i = 0; i <= arr.length - 11; i++) {
            const p1 = arr[i] === 1 && arr[i+1] === 0 && arr[i+2] === 1 && arr[i+3] === 1 && arr[i+4] === 1 && arr[i+5] === 0 && arr[i+6] === 1 && arr[i+7] === 0 && arr[i+8] === 0 && arr[i+9] === 0 && arr[i+10] === 0;
            const p2 = arr[i] === 0 && arr[i+1] === 0 && arr[i+2] === 0 && arr[i+3] === 0 && arr[i+4] === 1 && arr[i+5] === 0 && arr[i+6] === 1 && arr[i+7] === 1 && arr[i+8] === 1 && arr[i+9] === 0 && arr[i+10] === 1;
            if (p1 || p2) score += 40;
        }
    };
    for (let r = 0; r < size; r++) checkLine(grid[r]);
    for (let c = 0; c < size; c++) {
        const col = new Int8Array(size);
        for (let r = 0; r < size; r++) col[r] = grid[r][c];
        checkLine(col);
    }

    // Rule 4: Dark ratio
    let dark = 0;
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) dark += grid[r][c];
    }
    const pct = (dark * 100) / (size * size);
    const k = Math.floor(Math.abs(pct - 50) / 5);
    score += k * 10;

    return score;
}

export function generateQrMatrix(text) {
    const bytes = new TextEncoder().encode(text);
    const { version, codewords } = encodeData(bytes);
    const base = buildMatrix(version, codewords);

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
        const g = applyFormatAndMask(base, m);
        const s = penaltyScore(g);
        if (s < bestScore) {
            bestScore = s;
            bestGrid = g;
        }
    }
    return bestGrid;
}

export function createQrSvgString(text, quietZone = 2) {
    const grid = generateQrMatrix(text);
    const size = grid.length;
    const total = size + quietZone * 2;
    let path = '';
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (grid[r][c]) {
                path += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
            }
        }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR code for ${text.replace(/"/g, '&quot;')}"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${path}" fill="#0f172a"/></svg>`;
}

