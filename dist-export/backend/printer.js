const net = require('net');
const fs = require('fs');
const path = require('path');

const CONFIG_PATH = path.resolve(__dirname, 'printer-config.json');

const getConfig = () => {
    try {
        const data = fs.readFileSync(CONFIG_PATH, 'utf8');
        return JSON.parse(data);
    } catch (error) {
        return { ip: '192.168.0.209', port: 9100 };
    }
};

// ESC/POS Komutları
const ESC = '\x1B';
const GS = '\x1D';
const INIT = ESC + '@';
const CUT = GS + 'V' + '\x41' + '\x00';
const ALIGN_CENTER = ESC + 'a' + '\x01';
const ALIGN_LEFT = ESC + 'a' + '\x00';
const ALIGN_RIGHT = ESC + 'a' + '\x02';
const BOLD_ON = ESC + 'E' + '\x01';
const BOLD_OFF = ESC + 'E' + '\x00';
const TEXT_DOUBLE_SIZE = GS + '!' + '\x11';
const TEXT_NORMAL_SIZE = GS + '!' + '\x00';

function trToAscii(text) {
    if (!text) return "";
    return text
        .replace(/Ğ/g, 'G').replace(/ğ/g, 'g')
        .replace(/Ü/g, 'U').replace(/ü/g, 'u')
        .replace(/Ş/g, 'S').replace(/ş/g, 's')
        .replace(/İ/g, 'I').replace(/ı/g, 'i')
        .replace(/Ö/g, 'O').replace(/ö/g, 'o')
        .replace(/Ç/g, 'C').replace(/ç/g, 'c');
}

const generateReceiptBuffer = (order, table, items) => {
    const isEnglish = order.is_english;
    const dateOptions = isEnglish
        ? { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' }
        : { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' };

    // We use Intl.DateTimeFormat for better control or just localestring with locale
    const date = new Date().toLocaleString(isEnglish ? 'en-GB' : 'tr-TR', dateOptions);
    let buffer = '';

    // --- BAŞLIK ---
    buffer += INIT + ALIGN_CENTER;
    buffer += BOLD_ON + TEXT_DOUBLE_SIZE + 'BenimMenum' + '\n' + TEXT_NORMAL_SIZE + BOLD_OFF;
    buffer += 'Restoran Otomasyonu\n--------------------------------\n' + ALIGN_LEFT;

    // --- MÜŞTERİ BİLGİSİ ---
    if (table && table.customerName) {
        buffer += TEXT_DOUBLE_SIZE + BOLD_ON + trToAscii(table.customerName).toUpperCase() + BOLD_OFF + TEXT_NORMAL_SIZE + '\n';
    } else if (order.customer_name) {
        buffer += TEXT_DOUBLE_SIZE + BOLD_ON + trToAscii(order.customer_name).toUpperCase() + BOLD_OFF + TEXT_NORMAL_SIZE + '\n';
    }
    const dateLabel = isEnglish ? 'Date' : 'Tarih';
    buffer += `${dateLabel}: ${date}\n--------------------------------\n`;

    // --- ÜRÜNLER (Headers Translated) ---
    const headers = isEnglish
        ? { prod: 'PRODUCT', qty: 'QTY', price: 'PRICE' }
        : { prod: 'URUN', qty: 'ADET', price: 'FIYAT' };

    buffer += BOLD_ON + `${headers.prod.padEnd(20)}  ${headers.qty.padStart(4)}  ${headers.price.padStart(5)}` + BOLD_OFF + '\n';

    items.forEach(item => {
        let name = trToAscii(item.name).substring(0, 20);
        let spaces = ' '.repeat(24 - name.length);
        buffer += `${name}${spaces}${item.quantity}   ${(item.price * item.quantity).toFixed(2)}\n`;

        if (item.note) {
            buffer += trToAscii(`  * ${item.note}`) + '\n';
        }
    });

    buffer += '--------------------------------\n' + ALIGN_RIGHT;

    // --- TOPLAM ---
    const totalLabel = isEnglish ? 'TOTAL' : 'TOPLAM';
    buffer += TEXT_DOUBLE_SIZE + `${totalLabel}: ${order.total_amount} TL\n` + TEXT_NORMAL_SIZE;

    // YENI: GBP Çevrimi (Eğer varsa)
    if (order.gbp_total) {
        buffer += BOLD_ON + `POUND: ${order.gbp_total} GBP` + BOLD_OFF + '\n';
    }

    const greeting = isEnglish ? 'Afiyet Olsun!\nEnjoy your meal!' : 'Afiyet Olsun!';
    buffer += ALIGN_CENTER + `\n${greeting}\n\n\n` + CUT;

    return buffer;
};

// Global rate cache (simple in-memory)
let cachedRate = null;
let lastUpdate = 0;

const getGBPToTRYRate = async () => {
    const now = Date.now();
    if (cachedRate && (now - lastUpdate < 1000 * 60 * 60 * 4)) { // 4 hours cache
        return cachedRate;
    }

    try {
        const axios = require('axios');
        // Fetch TRY base and get GBP rate
        const response = await axios.get('https://api.exchangerate-api.com/v4/latest/TRY');
        const rate = response.data.rates.GBP; // This is 1 TRY = X GBP
        if (rate) {
            cachedRate = rate;
            lastUpdate = now;
            return rate;
        }
    } catch (error) {
        console.error('Error fetching exchange rate:', error.message);
    }

    // Fallback: This is a rough estimate but better than failing
    // Current TR: ~44-45 TRY for 1 GBP -> so 1 TRY is ~0.022 GBP
    return 0.022;
};

const printOrder = (order, table, items, ioInstance, restaurantId) => {
    const buffer = generateReceiptBuffer(order, table, items);
    const config = getConfig();
    const isCloudEnv = process.env.NODE_ENV === 'production' && !config.ip.startsWith('192.168');

    // 1. LOCAL MODE: Priority in local/dev environments or if specifically configured with a local IP
    if (!isCloudEnv) {
        const client = new net.Socket();
        client.setTimeout(3000);

        console.log(`[Local Print] Connecting to ${config.ip}:${config.port}`);

        client.on('timeout', () => {
            console.error('Printer timeout');
            client.destroy();
        });

        client.on('error', (err) => {
            console.error('Printer error:', err.message);
            // Fallback to Cloud Mode if local fails and we have IO
            if (ioInstance && restaurantId) {
                emitCloudPrint(ioInstance, restaurantId, buffer);
            }
        });

        client.connect(config.port, config.ip, () => {
            client.write(buffer);
            client.end();
            console.log('[Local Print] Job sent successfully');
        });
        return;
    }

    // 2. CLOUD MODE: Default for production cloud environments
    if (ioInstance && restaurantId) {
        emitCloudPrint(ioInstance, restaurantId, buffer);
    }
};


const emitCloudPrint = (ioInstance, restaurantId, buffer) => {
    console.log(`[Cloud Print] Emitting job to restaurant_${restaurantId}`);
    // Convert string buffer to Base64 to ensure safe transport
    const base64Buffer = Buffer.from(buffer, 'binary').toString('base64');

    ioInstance.to(`restaurant_${restaurantId}`).emit('print_job', {
        type: 'order_receipt',
        data: base64Buffer
    });
};

const testPrint = (reqIp, reqPort) => {
    return new Promise((resolve, reject) => {
        const client = new net.Socket();
        client.setTimeout(3000);
        const ip = reqIp || getConfig().ip;
        const port = reqPort || getConfig().port;

        client.on('timeout', () => {
            client.destroy();
            reject(new Error('Timeout'));
        });
        client.on('error', (err) => reject(new Error(err.message)));

        client.connect(port, ip, () => {
            const buffer = INIT + ALIGN_CENTER + 'TEST PRINT OK\n\n\n' + CUT;
            client.write(buffer);
            client.end();
            resolve('Test OK');
        });
    });
};

module.exports = { printOrder, testPrint, getConfig, CONFIG_PATH, getGBPToTRYRate };
