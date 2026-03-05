import { Capacitor } from '@capacitor/core';
import { TcpSocket } from 'capacitor-tcp-socket';

/**
 * Handles printing ESC/POS data directly from an Android/iOS device
 * over the local network using a raw TCP socket.
 */
export const printNativeTCP = async (ip, port, base64Data) => {
    if (!Capacitor.isNativePlatform()) {
        console.warn('Native TCP printing is only available on iOS/Android.');
        return false;
    }

    if (!ip) {
        console.warn('Yazıcı IP adresi tanımlı değil. Standart fallback (192.168.0.209) kullanılıyor.');
        ip = '192.168.0.209';
    }

    const parsedPort = port ? parseInt(port) : 9100;

    try {
        console.log(`[NativePrinter] Connecting to ${ip}:${parsedPort}...`);

        // Initialize and connect socket
        const connectResult = await TcpSocket.connect({
            ipAddress: ip,
            port: parsedPort
        });

        const clientId = connectResult.client;
        console.log(`[NativePrinter] Connected! Client ID: ${clientId}`);

        // Send data
        await TcpSocket.send({
            client: clientId,
            data: base64Data,
            encoding: 'base64'
        });

        console.log('[NativePrinter] Data written successfully');

        // Close connection immediately to free up printer
        await TcpSocket.disconnect({ client: clientId });
        console.log('[NativePrinter] Disconnected');

        return true;
    } catch (error) {
        console.error('[NativePrinter] Error:', error);
        throw new Error(error.message || 'Yazıcıya bağlanılamadı. Cihazınızı ve yazıcının açık olduğunu kontrol edin.');
    }
};
