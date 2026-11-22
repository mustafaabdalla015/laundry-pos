const QRCode = require('qrcode');

/**
 * Generate a QR code as a Data URL (base64 PNG) or SVG string
 */
async function generateQRCodeDataUrl(text, options = {}) {
    try {
        const qr = await QRCode.toDataURL(text, {
            errorCorrectionLevel: 'M',
            margin: 1,
            width: options.width || 140,
            color: {
                dark: '#000000',
                light: '#ffffff'
            }
        });
        return qr;
    } catch (err) {
        console.error('Error generating QR code:', err);
        return null;
    }
}

/**
 * Generate an SVG barcode for Code 39 (Standard barcode supported by all 1D laser & CCD scanners).
 * Encodes alphanumeric characters (e.g. 'ORD-20261122-0001').
 */
function generateCode39Svg(text, options = {}) {
    const width = options.width || 240;
    const height = options.height || 45;
    
    // Code 39 character patterns (wide=1, narrow=0)
    const CODE39_MAP = {
        '0': '000110100', '1': '100100001', '2': '001100001', '3': '101100000',
        '4': '000110001', '5': '100110000', '6': '001110000', '7': '000100101',
        '8': '100100100', '9': '001100100', 'A': '100001001', 'B': '001001001',
        'C': '101001000', 'D': '000011001', 'E': '100011000', 'F': '001011000',
        'G': '000001101', 'H': '100001100', 'I': '001001100', 'J': '000011100',
        'K': '100000011', 'L': '001000011', 'M': '101000010', 'N': '000010011',
        'O': '100010010', 'P': '001010010', 'Q': '000000111', 'R': '100000110',
        'S': '001000110', 'T': '000010110', 'U': '110000001', 'V': '011000001',
        'W': '111000000', 'X': '010010001', 'Y': '110010000', 'Z': '011010000',
        '-': '010000101', '.': '110000100', ' ': '011000100', '$': '010101000',
        '/': '010100010', '+': '010001010', '%': '000101010', '*': '010010100'
    };

    const cleanText = `*${text.toUpperCase()}*`;
    let bars = '';

    for (let i = 0; i < cleanText.length; i++) {
        const char = cleanText[i];
        const pattern = CODE39_MAP[char] || CODE39_MAP['-'];
        // Pattern has 9 elements: 5 bars, 4 spaces alternating
        for (let j = 0; j < 9; j++) {
            const isBar = j % 2 === 0;
            const isWide = pattern[j] === '1';
            bars += isBar ? (isWide ? 'BBB' : 'B') : (isWide ? 'SSS' : 'S');
        }
        // Inter-character space
        bars += 'S';
    }

    // Convert string of B and S to SVG rects
    const unitWidth = width / bars.length;
    let rects = '';
    let currentX = 0;

    for (let i = 0; i < bars.length; i++) {
        if (bars[i] === 'B') {
            rects += `<rect x="${(currentX).toFixed(2)}" y="0" width="${(unitWidth + 0.1).toFixed(2)}" height="${height}" fill="#000000" />`;
        }
        currentX += unitWidth;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" style="display:block;margin:0 auto;">${rects}</svg>`;
}

module.exports = {
    generateQRCodeDataUrl,
    generateCode39Svg,
};
